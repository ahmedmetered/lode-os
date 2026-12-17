// One lecture, start to finish: recording (or transcript) + slides in,
// checked notes and a rebuilt course guide out.
//
// `addLecture` transcribes the recording and writes a request for the notes to
// work/<lecture>/request/. Your own AI agent writes the notes from it, and
// `deliverNotes` (lode deliver) checks them, saves them and rebuilds the course.
// Each step saves its result in the lecture's work folder, so a rerun never pays
// for a finished transcript twice.

import { appendFile, copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { durationSeconds, extractSpeechAudio } from "./audio.ts";
import { checkLecture } from "./check.ts";
import { speechCostUsd } from "./cost.ts";
import {
  type LectureTag, dayOf, formatDate, lectureFileName, parseDate, tagString, weekOf, workKey, compareTags,
} from "./lecture.ts";
import { logFor, mergeCourse, mergeTexts, readLectureDir } from "./merge.ts";
import { type NotesInput, buildUserText, cleanOutput } from "./notes.ts";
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
export type State = "transcribing" | "waiting_for_notes" | "ready" | "needs_review";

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
  transcriber?: Transcriber;
  /** Stop before any paid call and report what would happen. */
  dryRun?: boolean;
  log?: (line: string) => void;
}

export interface LectureRun {
  tag: LectureTag;
  state: State;
  file?: string;
  errors: string[];
  warnings: string[];
  /** Notes handed back so far. */
  attempts: number;
  audioSeconds: number | null;
  speechUsd: number;
  /** Where the request for the notes was written. */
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
  if (!o.recording === !o.transcriptFile) throw new Error("Give either a recording or a transcript, not both.");

  const course = await loadCourse(o.courseDir);
  const tag = await resolveTag(course, join(o.courseDir, "lectures"), o);
  const work = workDir(o.courseDir, tag);
  await mkdir(work, { recursive: true });
  const transcriber = o.transcriber ?? "assemblyai";
  const run: LectureRun = { tag, state: "transcribing", errors: [], warnings: [], attempts: 0, audioSeconds: null, speechUsd: 0 };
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
    log("Transcript already done, reusing it.");
  } else {
    const seconds = await durationSeconds(o.recording!);
    run.audioSeconds = seconds;
    log(`Recording: ${(seconds / 60).toFixed(0)} min.`);
    if (o.dryRun) {
      log(transcriber === "local"
        ? "Dry run: would transcribe it on this computer (free)."
        : `Dry run: would transcribe it with AssemblyAI for about $${speechCostUsd(seconds).toFixed(2)}. Nothing was paid for.`);
      return run;
    }
    await saveStatus(o.courseDir, run);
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
          if (pct !== lastPct && pct % 10 === 0) log(`  ${pct}%`);
          lastPct = pct;
        },
      });
    } else {
      const key = process.env.ASSEMBLYAI_API_KEY;
      if (!key) throw new Error("ASSEMBLYAI_API_KEY is not set (put it in .env, or use --transcriber local).");
      t = await transcribe(mp3, {
        apiKey: key,
        baseUrl: process.env.ASSEMBLYAI_BASE_URL,
        languageCode: course.spokenLanguage,
        onStatus: (s) => log(`  ${s}`),
      });
      run.speechUsd = speechCostUsd(t.audio_duration ?? seconds);
    }
    await writeFile(transcriptJson, JSON.stringify(t, null, 2), "utf8");
    transcriptText = transcriptForNotes(t);
    log(`Transcribed: ${transcriptText.length.toLocaleString()} characters, language ${t.language_code ?? "?"}.`);
  }

  // 3. The request for the notes, for your agent
  const prior = await priorLogFor(course, o.courseDir, tag);
  const input: NotesInput = {
    rules: await rulesText(), courseCode: course.code, courseTitle: course.title, language: course.language,
    tag, transcript: transcriptText, slides: o.slides.map((p) => basename(p)), priorLog: prior.text,
  };
  if (o.dryRun) {
    log(`Dry run: would write a notes request with ${o.slides.length} slide deck(s), a transcript of ${transcriptText.length.toLocaleString()} characters and the log of ${prior.count} earlier lecture(s).`);
    return run;
  }
  await writeFile(join(work, "transcript.txt"), transcriptText + "\n", "utf8");
  const req = join(work, "request");
  await mkdir(join(req, "slides"), { recursive: true });
  await writeFile(join(req, "system.md"), input.rules, "utf8");
  await writeFile(join(req, "user.md"), buildUserText(input), "utf8");
  for (const p of o.slides) await copyFile(p, join(req, "slides", basename(p)));
  run.requestDir = req;
  run.state = "waiting_for_notes";
  await saveStatus(o.courseDir, run);
  await ledger(o.courseDir, run);
  log(`Notes request written to ${req}.`);
  return run;
}

/**
 * Takes back the notes your agent wrote: the check, then either save and rebuild the
 * course, or keep the lecture aside with the problems listed so the agent can fix them.
 */
export async function deliverNotes(courseDir: string, tag: LectureTag, text: string, opts: { log?: (s: string) => void } = {}): Promise<LectureRun> {
  const log = opts.log ?? (() => {});
  const course = await loadCourse(courseDir);
  const work = workDir(courseDir, tag);
  const statusFile = join(work, "status.json");
  const prev = existsSync(statusFile) ? JSON.parse(await readFile(statusFile, "utf8")) : {};
  const { markdown, trimmed } = cleanOutput(text);
  const run: LectureRun = {
    tag, state: "needs_review", errors: [], warnings: [], attempts: (prev.attempts ?? 0) + 1,
    audioSeconds: prev.audioSeconds ?? null, speechUsd: prev.speechUsd ?? 0, requestDir: prev.requestDir,
  };
  await mkdir(work, { recursive: true });
  await writeFile(join(work, `notes.attempt${run.attempts}.md`), markdown, "utf8");
  const check = checkLecture(markdown, tag);
  run.errors = check.errors;
  run.warnings = check.warnings;
  if (trimmed) run.warnings.push("Removed text around the file.");

  if (run.errors.length) {
    await saveStatus(courseDir, run);
    log("The notes failed the check. Fix the problems below and deliver again.");
    return run;
  }
  const lecturesDir = join(courseDir, "lectures");
  const file = join(lecturesDir, lectureFileName(course.code, tag));
  await mkdir(lecturesDir, { recursive: true });
  await writeFile(file, markdown, "utf8");
  run.file = file;
  const merged = await mergeCourse(course.code, lecturesDir, courseDir);
  run.state = "ready";
  await saveStatus(courseDir, run);
  await ledger(courseDir, run);
  log(`Ready: ${file}\nCourse rebuilt: ${merged.lectures.length} lecture(s), ${merged.lectures.length - merged.incomplete.length}/${merged.lectures.length} complete.`);
  return run;
}

/** One line per step in costs.jsonl: the only cost lode-os has is AssemblyAI's. */
async function ledger(courseDir: string, run: LectureRun) {
  const line = {
    at: new Date().toISOString(),
    lecture: tagString(run.tag),
    state: run.state,
    audioMinutes: run.audioSeconds ? +(run.audioSeconds / 60).toFixed(1) : null,
    speechUsd: +run.speechUsd.toFixed(4),
  };
  await appendFile(join(courseDir, "costs.jsonl"), JSON.stringify(line) + "\n", "utf8");
}
