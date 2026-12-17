// One lecture, start to finish: recording (or transcript) + slides in,
// checked notes and a rebuilt course guide out. Each step saves its result in the
// lecture's work folder, so a rerun after a failure never pays for a finished step twice.
//
// Two ways to get the notes:
// - "anthropic": the Claude API writes them (needs ANTHROPIC_API_KEY).
// - "claude-code": the request is written to work/<lecture>/request/ and the lecture waits;
//   Claude Code (or any assistant) writes the notes and `lode deliver` hands them back (no API key needed).

import Anthropic from "@anthropic-ai/sdk";
import { appendFile, copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { durationSeconds, extractSpeechAudio } from "./audio.ts";
import { checkLecture } from "./check.ts";
import { claudeCostUsd, speechCostUsd, CLAUDE_PRICES } from "./cost.ts";
import {
  type LectureTag, dayOf, formatDate, lectureFileName, parseDate, tagString, weekOf, workKey, compareTags,
} from "./lecture.ts";
import { logFor, mergeCourse, mergeTexts, readLectureDir } from "./merge.ts";
import { DEFAULT_MODEL, type NotesInput, type Slides, buildUserText, cleanOutput, writeNotes } from "./notes.ts";
import { type Transcript, transcribe, transcribeLocal, transcriptForNotes } from "./transcribe.ts";

export interface Course {
  code: string;
  title: string;
  /** Language the notes are written in. */
  language: string;
  /** Date of the first lecture, DD/MM/YYYY: its calendar week is week 1. */
  start: string;
  /** Spoken language code for transcription ("it", "en"); omit to detect. */
  spokenLanguage?: string;
  /** Exam date, DD/MM/YYYY, for the study plan. */
  exam?: string;
}

export const courseFile = (dir: string) => join(dir, "course.json");

export async function loadCourse(dir: string): Promise<Course> {
  return JSON.parse(await readFile(courseFile(dir), "utf8")) as Course;
}

export async function initCourse(dir: string, c: Course): Promise<void> {
  parseDate(c.start);
  await mkdir(join(dir, "lectures"), { recursive: true });
  await mkdir(join(dir, "work"), { recursive: true });
  await writeFile(courseFile(dir), JSON.stringify(c, null, 2) + "\n", "utf8");
}

export type Transcriber = "assemblyai" | "local";
export type NotesBy = "anthropic" | "claude-code";
export type State = "queued" | "transcribing" | "writing" | "waiting_for_notes" | "ready" | "needs_review" | "failed";

export interface Progress {
  state: State;
  /** 0–1 within the current state, when known. */
  fraction?: number;
  message?: string;
}

export interface AddLectureOptions {
  courseDir: string;
  /** Video or audio file. */
  recording?: string;
  /** A ready transcript (.txt), instead of a recording. */
  transcriptFile?: string;
  slides: string[];
  /** DD/MM/YYYY; default: the recording file's date. */
  date?: string;
  week?: number;
  order?: number;
  model?: string;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  transcriber?: Transcriber;
  notesBy?: NotesBy;
  /** Stop before any paid call and report what would be sent. */
  dryRun?: boolean;
  log?: (line: string) => void;
  onProgress?: (p: Progress) => void;
  /** Inject a client (tests); default reads ANTHROPIC_API_KEY. */
  client?: Anthropic;
}

export interface LectureRun {
  tag: LectureTag;
  state: State;
  file?: string;
  errors: string[];
  warnings: string[];
  attempts: number;
  audioSeconds: number | null;
  speechUsd: number;
  claudeUsd: number;
  /** claude-code mode: where the request for the notes was written. */
  requestDir?: string;
}

/** Work out week, order and date for a new lecture. */
export async function resolveTag(course: Course, lecturesDir: string, o: AddLectureOptions): Promise<LectureTag> {
  let date: Date;
  if (o.date) date = parseDate(o.date);
  else {
    const src = o.recording ?? o.transcriptFile;
    if (!src) throw new Error("Give --date, or a recording whose file date is the lecture day.");
    date = dayOf((await stat(src)).mtime);
  }
  const dateStr = formatDate(date);
  const week = o.week ?? weekOf(date, parseDate(course.start));
  if (o.order) return { week, order: o.order, date: dateStr };

  const existing = existsSync(lecturesDir) ? mergeTexts(course.code, await readLectureDir(lecturesDir)).lectures : [];
  const sameDay = existing.find((e) => e.week === week && e.date === dateStr);
  if (sameDay) return { week, order: sameDay.order, date: dateStr }; // rerun of that lecture
  const order = existing.filter((e) => e.week === week).length + 1;
  return { week, order, date: dateStr };
}

const workDir = (courseDir: string, tag: LectureTag) => join(courseDir, "work", workKey(tag));

async function saveStatus(courseDir: string, run: LectureRun) {
  await writeFile(
    join(workDir(courseDir, run.tag), "status.json"),
    JSON.stringify({ ...run, tag: tagString(run.tag), updated: new Date().toISOString() }, null, 2),
  );
}

/** The light log of the lectures before `tag` (a rerun of an old lecture must not see later ones). */
async function priorLogFor(course: Course, courseDir: string, tag: LectureTag) {
  const dir = join(courseDir, "lectures");
  const earlier = existsSync(dir)
    ? mergeTexts(course.code, await readLectureDir(dir)).lectures.filter((e) => compareTags(e, tag) < 0)
    : [];
  return { count: earlier.length, text: earlier.length ? logFor(course.code, earlier) : null };
}

const rulesText = () => readFile(new URL("../../rules/CONTEXT_RULES.md", import.meta.url), "utf8");

export async function addLecture(o: AddLectureOptions): Promise<LectureRun> {
  const log = o.log ?? (() => {});
  const progress = o.onProgress ?? (() => {});
  if (!o.recording === !o.transcriptFile) throw new Error("Give either a recording or a transcript, not both.");

  const course = await loadCourse(o.courseDir);
  const lecturesDir = join(o.courseDir, "lectures");
  const tag = await resolveTag(course, lecturesDir, o);
  const work = workDir(o.courseDir, tag);
  await mkdir(work, { recursive: true });
  const model = o.model ?? DEFAULT_MODEL;
  const transcriber = o.transcriber ?? "assemblyai";
  const notesBy = o.notesBy ?? "anthropic";

  const run: LectureRun = {
    tag, state: "transcribing", errors: [], warnings: [], attempts: 0,
    audioSeconds: null, speechUsd: 0, claudeUsd: 0,
  };
  const enter = async (state: State, extra: Omit<Progress, "state"> = {}) => {
    run.state = state;
    progress({ state, ...extra });
    if (!o.dryRun) await saveStatus(o.courseDir, run);
  };
  log(`Lecture ${tagString(tag)} → ${work}`);

  // 1–2. Transcript (reused if this lecture was already transcribed)
  let transcriptText: string;
  const transcriptJson = join(work, "transcript.json");
  if (o.transcriptFile) {
    transcriptText = (await readFile(o.transcriptFile, "utf8")).trim();
  } else if (existsSync(transcriptJson)) {
    const t = JSON.parse(await readFile(transcriptJson, "utf8")) as Transcript;
    transcriptText = transcriptForNotes(t);
    run.audioSeconds = t.audio_duration;
    log("Transcript already done, reusing it (no new speech cost).");
  } else {
    const seconds = await durationSeconds(o.recording!);
    run.audioSeconds = seconds;
    log(`Recording: ${(seconds / 60).toFixed(0)} min.`);
    if (o.dryRun) {
      transcriptText = "";
    } else {
      await enter("transcribing", { fraction: 0, message: "Extracting the audio" });
      const mp3 = join(work, "audio.mp3");
      await extractSpeechAudio(o.recording!, mp3);
      let t: Transcript;
      if (transcriber === "local") {
        log("Transcribing on this computer (faster-whisper)…");
        let lastPct = -1;
        t = await transcribeLocal(mp3, transcriptJson, {
          languageCode: course.spokenLanguage,
          prompt: `${course.title} lecture.`,
          onProgress: (done, total) => {
            const pct = Math.floor((done / total) * 100);
            if (pct === lastPct) return;
            lastPct = pct;
            progress({ state: "transcribing", fraction: done / total, message: `Transcribing ${pct}%` });
            if (pct % 10 === 0) log(`  ${pct}%`);
          },
        });
      } else {
        const key = process.env.ASSEMBLYAI_API_KEY;
        if (!key) throw new Error("ASSEMBLYAI_API_KEY is not set (put it in .env, or use --transcriber local).");
        t = await transcribe(mp3, {
          apiKey: key,
          baseUrl: process.env.ASSEMBLYAI_BASE_URL,
          languageCode: course.spokenLanguage,
          onStatus: (s) => {
            log(`  ${s}`);
            progress({ state: "transcribing", message: s });
          },
        });
        run.speechUsd = speechCostUsd(t.audio_duration ?? seconds);
      }
      await writeFile(transcriptJson, JSON.stringify(t, null, 2), "utf8");
      transcriptText = transcriptForNotes(t);
      log(`Transcribed: ${transcriptText.length.toLocaleString()} characters, language ${t.language_code ?? "?"}.`);
    }
  }
  if (!o.dryRun) await writeFile(join(work, "transcript.txt"), transcriptText + "\n", "utf8");

  const prior = await priorLogFor(course, o.courseDir, tag);
  const slides: Slides[] = await Promise.all(
    o.slides.map(async (p) => ({ name: basename(p), data: await readFile(p) })),
  );
  const input: NotesInput = {
    rules: await rulesText(), courseCode: course.code, courseTitle: course.title, language: course.language,
    tag, transcript: transcriptText, slides, priorLog: prior.text,
  };

  if (o.dryRun) {
    const slideMb = slides.reduce((a, s) => a + s.data.length, 0) / 1e6;
    log(
      `Dry run: would send ${slides.length} slide PDF(s) (${slideMb.toFixed(1)} MB), ` +
        `a transcript of ${transcriptText.length.toLocaleString()} characters (≈ ${Math.round(transcriptText.length / 4).toLocaleString()} tokens) ` +
        `and a prior log of ${prior.count} lecture(s) to ${model}. Nothing was paid for.`,
    );
    return run;
  }

  // 3a. Claude Code writes the notes: leave the request and wait
  if (notesBy === "claude-code") {
    const req = join(work, "request");
    await mkdir(join(req, "slides"), { recursive: true });
    await writeFile(join(req, "system.md"), input.rules, "utf8");
    await writeFile(join(req, "user.md"), buildUserText(input), "utf8");
    for (const p of o.slides) await copyFile(p, join(req, "slides", basename(p)));
    run.requestDir = req;
    await enter("waiting_for_notes", { message: "Waiting for Claude Code to write the notes" });
    log(`Notes request written to ${req}.`);
    return run;
  }

  // 3b. The Claude API writes the notes; checked, with one retry listing the problems
  await enter("writing", { message: `Writing the notes with ${model}` });
  if (!o.client && !process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set (put it in .env, or use --notes-by claude-code).");
  const client = o.client ?? new Anthropic();
  let markdown = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    run.attempts = attempt;
    log(`Writing notes with ${model} (attempt ${attempt})…`);
    const r = await writeNotes(client, input, { model, effort: o.effort });
    const priced = CLAUDE_PRICES[r.model] ? r.model : model;
    run.claudeUsd += claudeCostUsd(priced, r.usage);
    log(`  ${r.usage.input_tokens.toLocaleString()} tokens in, ${r.usage.output_tokens.toLocaleString()} out`);
    markdown = r.markdown;
    await writeFile(join(work, `notes.attempt${attempt}.md`), markdown, "utf8");
    const check = checkLecture(markdown, tag);
    run.errors = check.errors;
    run.warnings = check.warnings;
    if (r.trimmedPreamble) run.warnings.push("Removed text Claude wrote around the file.");
    if (check.ok) break;
    log(`  Check failed: ${check.errors.join(" | ")}`);
    input.fixProblems = check.errors;
  }
  return finish(o.courseDir, course, run, markdown, model, log, progress);
}

/** Check passed or not: save and rebuild the course, or set the lecture aside for review. */
async function finish(
  courseDir: string, course: Course, run: LectureRun, markdown: string, model: string,
  log: (s: string) => void, progress: (p: Progress) => void,
): Promise<LectureRun> {
  const work = workDir(courseDir, run.tag);
  if (run.errors.length) {
    run.state = "needs_review";
    progress({ state: run.state, message: run.errors.join(" | ") });
    await saveStatus(courseDir, run);
    await ledger(courseDir, run, model);
    log(`Needs a look: the notes failed the check. Last attempt in ${work}.`);
    return run;
  }
  const lecturesDir = join(courseDir, "lectures");
  const file = join(lecturesDir, lectureFileName(course.code, run.tag));
  await mkdir(lecturesDir, { recursive: true });
  await writeFile(file, markdown, "utf8");
  run.file = file;
  const merged = await mergeCourse(course.code, lecturesDir, courseDir);
  run.state = "ready";
  progress({ state: "ready" });
  await saveStatus(courseDir, run);
  await ledger(courseDir, run, model);
  log(
    `Ready: ${file}\nCourse rebuilt: ${merged.lectures.length} lecture(s), ` +
      `${merged.lectures.length - merged.incomplete.length}/${merged.lectures.length} complete.\n` +
      `Cost: speech $${run.speechUsd.toFixed(3)} + Claude $${run.claudeUsd.toFixed(3)} = $${(run.speechUsd + run.claudeUsd).toFixed(3)}`,
  );
  return run;
}

/**
 * Hand back notes written outside the API (claude-code mode), for a lecture that is
 * waiting for them or that needs review. Same check, save and course rebuild as the API path.
 */
export async function deliverNotes(
  courseDir: string, tag: LectureTag, text: string,
  opts: { log?: (s: string) => void; onProgress?: (p: Progress) => void } = {},
): Promise<LectureRun> {
  const course = await loadCourse(courseDir);
  const work = workDir(courseDir, tag);
  const statusFile = join(work, "status.json");
  const prev = existsSync(statusFile) ? JSON.parse(await readFile(statusFile, "utf8")) : {};
  const { markdown, trimmed } = cleanOutput(text);
  const run: LectureRun = {
    tag, state: "writing", errors: [], warnings: [], attempts: (prev.attempts ?? 0) + 1,
    audioSeconds: prev.audioSeconds ?? null, speechUsd: prev.speechUsd ?? 0,
    claudeUsd: 0, requestDir: prev.requestDir,
  };
  await mkdir(work, { recursive: true });
  await writeFile(join(work, `notes.attempt${run.attempts}.md`), markdown, "utf8");
  const check = checkLecture(markdown, tag);
  run.errors = check.errors;
  run.warnings = check.warnings;
  if (trimmed) run.warnings.push("Removed text around the file.");
  return finish(courseDir, course, run, markdown, "claude-code", opts.log ?? (() => {}), opts.onProgress ?? (() => {}));
}

async function ledger(courseDir: string, run: LectureRun, model: string) {
  const line = {
    at: new Date().toISOString(),
    lecture: tagString(run.tag),
    state: run.state,
    model,
    attempts: run.attempts,
    audioMinutes: run.audioSeconds ? +(run.audioSeconds / 60).toFixed(1) : null,
    speechUsd: +run.speechUsd.toFixed(4),
    claudeUsd: +run.claudeUsd.toFixed(4),
    totalUsd: +(run.speechUsd + run.claudeUsd).toFixed(4),
  };
  await appendFile(join(courseDir, "costs.jsonl"), JSON.stringify(line) + "\n", "utf8");
}
