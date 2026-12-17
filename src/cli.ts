// npm run lode -- <command> …   (see README.md)
// lode-os never calls an AI model. The AI work (writing notes, practice, oral exams,
// research, writing feedback) is written as a task for your own agent to do.

import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import { checkLecture } from "./pipeline/check.ts";
import { mergeCourse } from "./pipeline/merge.ts";
import { addLecture, deliverNotes, initCourse, loadCourse, type Transcriber } from "./pipeline/pipeline.ts";
import { parseDate, workKey, type LectureTag } from "./pipeline/lecture.ts";
import { findLecture, loadLectures, relevantLectures, type Lecture } from "./study/course.ts";
import { askTask, oralTask, outlineTask, practiceTask, researchTask, reviewTask, type WorkKind } from "./study/tasks.ts";
import { cardsFromNotes } from "./study/cards.ts";
import { formulasFromNotes } from "./study/formulas.ts";
import { findDeadlines } from "./study/deadlines.ts";
import { planStudy } from "./study/planner.ts";
import { todayISO } from "./study/dates.ts";
import { isLode, oralOutcome, scoreToGrade } from "./study/grading.ts";
import { searchWorks, type Source } from "./study/openalex.ts";
import { checkBriefCites } from "./study/research.ts";
import { cardsCsv, deadlinesIcs, formulasMarkdown, planMarkdown } from "./study/export.ts";

const envFile = new URL("../.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const [command, ...rest] = process.argv.slice(2);
const say = (s: string) => console.log(s);

const usage = `lode-os: lecture recordings and slides into checked study notes, plus study tools.
The AI work is done by your own agent (Claude Code, Codex, Cursor, Gemini CLI…): commands
marked "task" write a task file, and the agent does it.

Notes pipeline
  init     --course <dir> --code SIG --title "Signals and Systems" --start DD/MM/YYYY [--language English] [--spoken it|en] [--exam DD/MM/YYYY]
  add      --course <dir> (--recording <video/audio> | --transcript <file.txt>) [--slides deck.pdf]… [--date DD/MM/YYYY]
           [--week N --order N] [--transcriber assemblyai|local] [--dry-run]      → a notes request for your agent
  deliver  --course <dir> --lecture W13L1 --file <notes.md>    check the agent's notes, save them, rebuild the course
  merge    --course <dir>
  check    <lecture.md>
  costs    --course <dir>

Study tools (read the notes in <dir>/lectures; output goes to <dir>/study)
  practice --course <dir> [--lecture W3L1] [--count 5] [--past-paper exam.pdf]…   task
  ask      --course <dir> "your question"                                        task
  oral     --course <dir> [--lecture W3L1] [--count 5]                           task
  cards    --course <dir>                  flashcards for Anki
  formulas --course <dir>                  formula sheet
  deadlines --course <dir>                 dates from the admin news, as a calendar file
  plan     --course <dir>… [--minutes 120] [--days 1,2,3,4,5]   study plan up to each course's exam
  grade    <score>… [--followup]           0–100 scores into the Italian 18–30 grade

Research and writing
  research "question" [--kind report|thesis|paper|presentation] [--language English] [--out brief.md]   task
  sources  "search" … --out <file.json> [--from-year 2018]     find papers on OpenAlex
  cites    <brief.md> --sources <file.json>                    remove citations to papers that weren't found
  review   <draft.md> [--sources <file.json>]                                    task
  outline  --title "…" [--kind report|presentation] [--size 2500] [--assignment "…"] [--course <dir>] [--sources <file.json>]   task`;

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/^(\d{8})/, "$1-");

async function studyDir(courseDir: string, sub = "") {
  const dir = join(courseDir, "study", sub);
  await mkdir(dir, { recursive: true });
  return dir;
}

async function lecturesFor(courseDir: string, which?: string) {
  const { course, lectures } = await loadLectures(courseDir);
  if (!lectures.length) throw new Error(`No lecture notes in ${join(courseDir, "lectures")} yet. Run "add" first.`);
  return { course, lectures: which ? [findLecture(lectures, which)] : lectures };
}

/** Saves a task and tells the student what to say to their agent. */
async function writeTask(file: string, text: string) {
  await writeFile(file, text);
  say(`Task written: ${file}\nAsk your agent: "Do the task in ${file}"`);
}

const grade = (g: number | null, lode: boolean) => (g === null ? "not passed" : lode ? "30 e lode" : `${g}/30`);

function tagFromStatus(courseDir: string, which: string): LectureTag {
  const m = which.match(/(\d+)\D+(\d+)/);
  if (!m) throw new Error("Give the lecture as week and order, e.g. W13L1.");
  const key = workKey({ week: Number(m[1]), order: Number(m[2]), date: "" });
  const status = join(courseDir, "work", key, "status.json");
  if (!existsSync(status)) throw new Error(`No lecture waiting in ${join(courseDir, "work", key)}. Run "add" first.`);
  const t = JSON.parse(readFileSync(status, "utf8")).tag as string;
  const p = t.match(/week#(\d+),(\d+) (\d{2}\/\d{2}\/\d{4})/);
  if (!p) throw new Error(`Can't read the lecture tag in ${status}`);
  return { week: Number(p[1]), order: Number(p[2]), date: p[3] };
}

async function main() {
  const opt = (options: ParseArgsOptionsConfig, allowPositionals = false) => parseArgs({ args: rest, options, allowPositionals });

  switch (command) {
    // ---------------------------------------------------------------- notes pipeline
    case "init": {
      const { values: v } = opt({
        course: { type: "string" }, code: { type: "string" }, title: { type: "string" }, start: { type: "string" },
        language: { type: "string", default: "English" }, spoken: { type: "string" }, exam: { type: "string" },
      });
      if (!v.course || !v.code || !v.title || !v.start) throw new Error(usage);
      if (v.exam) parseDate(String(v.exam));
      await initCourse(String(v.course), {
        code: String(v.code), title: String(v.title), start: String(v.start), language: String(v.language),
        ...(v.spoken ? { spokenLanguage: String(v.spoken) } : {}), ...(v.exam ? { exam: String(v.exam) } : {}),
      });
      return say(`Course ${v.code} ready in ${v.course}`);
    }
    case "add": {
      const { values: v } = opt({
        course: { type: "string" }, recording: { type: "string" }, transcript: { type: "string" },
        slides: { type: "string", multiple: true, default: [] }, date: { type: "string" },
        week: { type: "string" }, order: { type: "string" },
        transcriber: { type: "string", default: "assemblyai" }, "dry-run": { type: "boolean", default: false },
      });
      if (!v.course) throw new Error(usage);
      const run = await addLecture({
        courseDir: String(v.course),
        recording: v.recording as string | undefined,
        transcriptFile: v.transcript as string | undefined,
        slides: v.slides as string[],
        date: v.date as string | undefined,
        week: v.week ? Number(v.week) : undefined,
        order: v.order ? Number(v.order) : undefined,
        transcriber: v.transcriber as Transcriber,
        dryRun: Boolean(v["dry-run"]),
        log: say,
      });
      if (run.requestDir) say(`\nAsk your agent: "Write the notes for the waiting lecture" (AGENTS.md tells it how).`);
      return;
    }
    case "deliver": {
      const { values: v } = opt({ course: { type: "string" }, lecture: { type: "string" }, file: { type: "string" } });
      if (!v.course || !v.lecture || !v.file) throw new Error(usage);
      const tag = tagFromStatus(String(v.course), String(v.lecture));
      const run = await deliverNotes(String(v.course), tag, readFileSync(String(v.file), "utf8"), { log: say });
      for (const e of run.errors) say(`Error: ${e}`);
      for (const w of run.warnings) say(`Warning: ${w}`);
      if (run.state !== "ready") process.exitCode = 2;
      return;
    }
    case "merge": {
      const { values: v } = opt({ course: { type: "string" } });
      if (!v.course) throw new Error(usage);
      const c = await loadCourse(String(v.course));
      const r = await mergeCourse(c.code, join(String(v.course), "lectures"), String(v.course));
      say(`Merged ${r.lectures.length} lecture(s); complete ${r.lectures.length - r.incomplete.length}/${r.lectures.length}.`);
      for (const d of r.duplicates) say(`Duplicate: ${d}`);
      if (r.incomplete.length) process.exitCode = 2;
      return;
    }
    case "check": {
      const file = rest[0];
      if (!file) throw new Error(usage);
      const r = checkLecture(readFileSync(file, "utf8"));
      for (const e of r.errors) say(`Error: ${e}`);
      for (const w of r.warnings) say(`Warning: ${w}`);
      say(r.ok ? "OK" : "FAILED");
      if (!r.ok) process.exitCode = 2;
      return;
    }
    case "costs": {
      const { values: v } = opt({ course: { type: "string" } });
      if (!v.course) throw new Error(usage);
      const f = join(String(v.course), "costs.jsonl");
      if (!existsSync(f)) return say("No lectures processed yet.");
      const rows = readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
      const waiting = rows.filter((r) => r.state === "waiting_for_notes");
      const speech = waiting.reduce((a, r) => a + (r.speechUsd ?? 0), 0);
      const minutes = waiting.reduce((a, r) => a + (r.audioMinutes ?? 0), 0);
      say(`${waiting.length} lecture(s) transcribed, ${Math.round(minutes)} min of recording, $${speech.toFixed(2)} for transcription.`);
      say(`${rows.filter((r) => r.state === "ready").length} set(s) of notes delivered (written by your agent, no cost here).`);
      return;
    }

    // ---------------------------------------------------------------- study tools
    case "practice": {
      const { values: v } = opt({
        course: { type: "string" }, lecture: { type: "string" }, count: { type: "string", default: "5" },
        "past-paper": { type: "string", multiple: true, default: [] },
      });
      if (!v.course) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course), v.lecture as string | undefined);
      const s = stamp();
      const out = join(await studyDir(String(v.course)), `practice-${s}.md`);
      const task = practiceTask(course, v.lecture ? lectures : lectures.slice(-10), { count: Number(v.count), pastPapers: v["past-paper"] as string[], out });
      return writeTask(join(await studyDir(String(v.course), "tasks"), `practice-${s}.md`), task);
    }
    case "ask": {
      const { values: v, positionals } = opt({ course: { type: "string" } }, true);
      const question = positionals.join(" ").trim();
      if (!v.course || question.length < 3) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course));
      const task = askTask(course, question, relevantLectures(lectures, question, 6, 4), lectures);
      return writeTask(join(await studyDir(String(v.course), "tasks"), `ask-${stamp()}.md`), task);
    }
    case "oral": {
      const { values: v } = opt({ course: { type: "string" }, lecture: { type: "string" }, count: { type: "string", default: "5" } });
      if (!v.course) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course), v.lecture as string | undefined);
      const s = stamp();
      const out = join(await studyDir(String(v.course)), `oral-${s}.md`);
      const task = oralTask(course, v.lecture ? lectures : lectures.slice(-8), { count: Number(v.count), out });
      return writeTask(join(await studyDir(String(v.course), "tasks"), `oral-${s}.md`), task);
    }
    case "cards": {
      const { values: v } = opt({ course: { type: "string" } });
      if (!v.course) throw new Error(usage);
      const { lectures } = await lecturesFor(String(v.course));
      const cards = lectures.flatMap((l) => cardsFromNotes(l.markdown, l.ref));
      const file = join(await studyDir(String(v.course)), "cards.csv");
      await writeFile(file, cardsCsv(cards));
      return say(`${cards.length} card(s) in ${file}. In Anki: File → Import.`);
    }
    case "formulas": {
      const { values: v } = opt({ course: { type: "string" } });
      if (!v.course) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course));
      const groups = lectures.map((l) => ({ ref: `${l.ref} · ${l.title}`, formulas: formulasFromNotes(l.markdown) }));
      const file = join(await studyDir(String(v.course)), "formulas.md");
      await writeFile(file, formulasMarkdown(`${course.code} — ${course.title}`, groups));
      return say(`${groups.reduce((a, g) => a + g.formulas.length, 0)} formula(s) in ${file}`);
    }
    case "deadlines": {
      const { values: v } = opt({ course: { type: "string" } });
      if (!v.course) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course));
      const items = lectures.flatMap((l) => findDeadlines(l.markdown, l.date).map((d) => ({ ...d, ref: l.ref })));
      for (const d of items) say(`${d.date}${d.time ? ` ${d.time}` : ""}  ${d.title}  (${d.ref})`);
      const file = join(await studyDir(String(v.course)), "deadlines.ics");
      await writeFile(file, deadlinesIcs(course.code, items));
      return say(`\n${items.length} date(s) in ${file}. Check them against the notes before you rely on them.`);
    }
    case "plan": {
      const { values: v } = opt({
        course: { type: "string", multiple: true, default: [] }, minutes: { type: "string", default: "120" },
        days: { type: "string", default: "1,2,3,4,5" }, out: { type: "string" },
      });
      const dirs = v.course as string[];
      if (!dirs.length) throw new Error(usage);
      const exams: { id: number; course_id: number; title: string; date: string }[] = [];
      const lectures: { id: number; course_id: number; date: string; label: string }[] = [];
      const codes: string[] = [];
      for (const [i, dir] of dirs.entries()) {
        const { course, lectures: ls } = await loadLectures(dir);
        codes[i] = course.code;
        if (!course.exam) { say(`${course.code}: no exam date in course.json ("exam": "DD/MM/YYYY"), skipped.`); continue; }
        exams.push({ id: i, course_id: i, title: course.title, date: parseDate(course.exam).toISOString().slice(0, 10) });
        ls.forEach((l, j) => lectures.push({ id: i * 1000 + j, course_id: i, date: l.date, label: `${l.ref} ${l.title}` }));
      }
      const { tasks, overloadedDays } = planStudy({
        today: todayISO(), exams, lectures, dailyMinutes: Number(v.minutes),
        studyDays: String(v.days).split(",").map(Number), done: new Set(),
      });
      const file = (v.out as string | undefined) ?? join(await studyDir(dirs[0]), "plan.md");
      await writeFile(file, planMarkdown(tasks.map((t) => ({ ...t, course: codes[t.course_id ?? 0] })), overloadedDays));
      say(`${tasks.length} task(s) in ${file}`);
      if (overloadedDays.length) say(`${overloadedDays.length} day(s) go over ${v.minutes} min: start earlier or add study days.`);
      return;
    }
    case "grade": {
      const { values: v, positionals } = opt({ followup: { type: "boolean", default: false } }, true);
      const scores = positionals.map(Number);
      if (!scores.length || scores.some((s) => !Number.isFinite(s))) throw new Error("Give one or more scores from 0 to 100.");
      for (const s of scores) say(`${s} → ${grade(scoreToGrade(s), scoreToGrade(s) === 30 && isLode(s))}`);
      if (scores.length > 1) {
        const o = oralOutcome(scores, Boolean(v.followup));
        say(`Oral exam: average ${o.average.toFixed(1)} → ${grade(o.grade, o.lode)}${v.followup ? " (a follow-up was asked, so no lode)" : ""}`);
      }
      return;
    }

    // ---------------------------------------------------------------- research and writing
    case "research": {
      const { values: v, positionals } = opt({ kind: { type: "string", default: "report" }, language: { type: "string", default: "English" }, out: { type: "string" } }, true);
      const question = positionals.join(" ").trim();
      if (question.length < 10) throw new Error(usage);
      const s = stamp();
      const out = (v.out as string | undefined) ?? `brief-${s}.md`;
      return writeTask(`research-task-${s}.md`, researchTask(question, { kind: v.kind as WorkKind, language: String(v.language), out }));
    }
    case "sources": {
      const { values: v, positionals } = opt({ out: { type: "string" }, "from-year": { type: "string" } }, true);
      if (!positionals.length || !v.out) throw new Error(usage);
      const found = (await searchWorks(positionals, 8, v["from-year"] ? Number(v["from-year"]) : undefined)).slice(0, 20);
      const sources: Source[] = found.map((x, i) => ({ ...x, n: i + 1 }));
      await writeFile(String(v.out), JSON.stringify(sources, null, 2));
      for (const x of sources) say(`[${x.n}] ${x.title} (${x.authors}, ${x.year ?? "n.d."})`);
      say(`\n${sources.length} paper(s) with abstracts in ${v.out}`);
      if (sources.length < 3) say("Fewer than 3: try broader searches.");
      return;
    }
    case "cites": {
      const { values: v, positionals } = opt({ sources: { type: "string" } }, true);
      const file = positionals[0];
      if (!file || !v.sources) throw new Error(usage);
      const count = (JSON.parse(readFileSync(String(v.sources), "utf8")) as Source[]).length;
      const r = checkBriefCites(await readFile(file, "utf8"), count);
      await writeFile(file, r.text);
      return say(r.removed ? `Removed ${r.removed} citation(s) to papers that weren't retrieved.` : "Every citation points to a retrieved paper.");
    }
    case "review": {
      const { values: v, positionals } = opt({ sources: { type: "string" }, out: { type: "string" } }, true);
      const file = positionals[0];
      if (!file) throw new Error(usage);
      // Saved in the current folder: next to the draft could be a course's lectures/ folder, which merge reads.
      const name = basename(file).replace(/(\.\w+)?$/, "");
      const out = (v.out as string | undefined) ?? `${name}.review.md`;
      return writeTask(`${name}.review-task.md`, reviewTask(file, { sources: v.sources as string | undefined, out }));
    }
    case "outline": {
      const { values: v } = opt({
        title: { type: "string" }, kind: { type: "string", default: "report" }, size: { type: "string" },
        assignment: { type: "string" }, course: { type: "string" }, sources: { type: "string" },
        language: { type: "string" }, out: { type: "string" },
      });
      if (!v.title) throw new Error(usage);
      const kind = v.kind === "presentation" ? "presentation" : "report";
      let lectures: Lecture[] = [];
      let language = v.language as string | undefined;
      if (v.course) {
        const c = await loadLectures(String(v.course));
        lectures = relevantLectures(c.lectures, `${v.title} ${v.assignment ?? ""}`, 6, 4);
        language ??= c.course.language;
      }
      const s = stamp();
      const out = (v.out as string | undefined) ?? `outline-${s}.md`;
      return writeTask(`outline-task-${s}.md`, outlineTask({
        kind, title: String(v.title), assignment: v.assignment as string | undefined,
        size: v.size ? Number(v.size) : kind === "presentation" ? 10 : 2500, language: language ?? "English",
        lectures, sources: v.sources as string | undefined, out,
      }));
    }
    default:
      say(usage);
      process.exitCode = command ? 1 : 0;
  }
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exitCode = 1;
});
