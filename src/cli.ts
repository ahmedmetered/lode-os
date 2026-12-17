// npm run lode -- <command> …   (see README.md)

import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import { createInterface } from "node:readline/promises";
import { checkLecture } from "./pipeline/check.ts";
import { mergeCourse } from "./pipeline/merge.ts";
import { addLecture, deliverNotes, initCourse, loadCourse, type NotesBy, type Transcriber } from "./pipeline/pipeline.ts";
import { parseDate, workKey, type LectureTag } from "./pipeline/lecture.ts";
import { spent } from "./study/claude.ts";
import { findLecture, loadLectures, relevantLectures, type Lecture } from "./study/course.ts";
import { askCourse, markAnswer, markOral, oralLang, oralQuestions, oralResult, practiceQuestions, type Question } from "./study/practice.ts";
import { cardsFromNotes } from "./study/cards.ts";
import { formulasFromNotes } from "./study/formulas.ts";
import { findDeadlines } from "./study/deadlines.ts";
import { planStudy } from "./study/planner.ts";
import { todayISO } from "./study/dates.ts";
import { cardsCsv, deadlinesIcs, formulasMarkdown, planMarkdown } from "./study/export.ts";
import { briefMarkdown, outline, outlineMarkdown, researchBrief, reviewMarkdown, reviewWriting, type WorkKind } from "./study/writing.ts";
import type { Source } from "./study/openalex.ts";

const envFile = new URL("../.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const [command, ...rest] = process.argv.slice(2);
const say = (s: string) => console.log(s);

const usage = `lode-os: lecture recordings and slides into checked study notes, plus study tools.

Notes pipeline
  init     --course <dir> --code SIG --title "Signals and Systems" --start DD/MM/YYYY [--language English] [--spoken it|en] [--exam DD/MM/YYYY]
  add      --course <dir> (--recording <video/audio> | --transcript <file.txt>) [--slides deck.pdf]… [--date DD/MM/YYYY]
           [--week N --order N] [--transcriber assemblyai|local] [--notes-by anthropic|claude-code] [--model …] [--effort …] [--dry-run]
  deliver  --course <dir> --lecture W13L1 --file <notes.md>      (notes written outside the API, e.g. by Claude Code)
  merge    --course <dir>
  check    <lecture.md>
  costs    --course <dir>

Study tools (read the notes in <dir>/lectures; output goes to <dir>/study)
  practice --course <dir> [--lecture W3L1] [--count 5] [--past-paper exam.pdf]… [--quiz]
  ask      --course <dir> "your question"
  oral     --course <dir> [--lecture W3L1] [--count 5]
  cards    --course <dir>                  flashcards for Anki (no AI)
  formulas --course <dir>                  formula sheet (no AI)
  deadlines --course <dir>                 dates from the admin news, as a calendar file (no AI)
  plan     --course <dir>… [--minutes 120] [--days 1,2,3,4,5]   study plan up to each course's exam (no AI)

Research and writing
  research "question" [--kind report|thesis|paper|presentation] [--language English] [--out brief.md]
  review   <draft.md> [--sources brief.sources.json]
  outline  --title "…" [--kind report|presentation] [--size 2500] [--assignment "…"] [--course <dir>] [--sources brief.sources.json] [--out outline.md]`;

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/^(\d{8})/, "$1-");

async function studyDir(courseDir: string) {
  const dir = join(courseDir, "study");
  await mkdir(dir, { recursive: true });
  return dir;
}

async function lecturesFor(courseDir: string, which?: string) {
  const { course, lectures } = await loadLectures(courseDir);
  if (!lectures.length) throw new Error(`No lecture notes in ${join(courseDir, "lectures")} yet. Run "add" first.`);
  return { course, lectures: which ? [findLecture(lectures, which)] : lectures };
}

const rl = () => createInterface({ input: process.stdin, output: process.stdout });

/** Reads lines until an empty line. */
async function readAnswer(r: ReturnType<typeof rl>): Promise<string> {
  const lines: string[] = [];
  for (;;) {
    const line = await r.question(lines.length ? "  " : "> ");
    if (!line.trim()) break;
    lines.push(line);
  }
  return lines.join("\n").trim();
}

const grade = (g: number | null, lode: boolean) => (g === null ? "not passed" : lode ? "30 e lode" : `${g}/30`);
const sourcesFrom = (file?: string): Source[] => (file ? (JSON.parse(readFileSync(file, "utf8")) as Source[]) : []);

function tagFromStatus(courseDir: string, which: string): LectureTag {
  const m = which.match(/(\d+)\D+(\d+)/);
  if (!m) throw new Error(`Give the lecture as week and order, e.g. W13L1.`);
  const key = workKey({ week: Number(m[1]), order: Number(m[2]), date: "" });
  const status = join(courseDir, "work", key, "status.json");
  if (!existsSync(status)) throw new Error(`No lecture waiting in ${join(courseDir, "work", key)}. Run "add" first.`);
  const t = JSON.parse(readFileSync(status, "utf8")).tag as string;
  const p = t.match(/week#(\d+),(\d+) (\d{2}\/\d{2}\/\d{4})/);
  if (!p) throw new Error(`Can't read the lecture tag in ${status}`);
  return { week: Number(p[1]), order: Number(p[2]), date: p[3] };
}

async function main() {
  const opt = (options: ParseArgsOptionsConfig, allowPositionals = false) =>
    parseArgs({ args: rest, options, allowPositionals });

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
        week: { type: "string" }, order: { type: "string" }, model: { type: "string" }, effort: { type: "string" },
        transcriber: { type: "string", default: "assemblyai" }, "notes-by": { type: "string", default: "anthropic" },
        "dry-run": { type: "boolean", default: false },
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
        model: v.model as string | undefined,
        effort: v.effort as "medium" | undefined,
        transcriber: v.transcriber as Transcriber,
        notesBy: v["notes-by"] as NotesBy,
        dryRun: Boolean(v["dry-run"]),
        log: say,
      });
      for (const w of run.warnings) say(`Warning: ${w}`);
      if (run.requestDir) {
        const tag = `W${run.tag.week}L${run.tag.order}`;
        say(`\nAsk your assistant to follow ${join(run.requestDir, "system.md")} with ${join(run.requestDir, "user.md")} and the slides in ${join(run.requestDir, "slides")}, then save the notes and run:\n  npm run lode -- deliver --course ${v.course} --lecture ${tag} --file <notes.md>`);
      }
      if (run.state === "needs_review") process.exitCode = 2;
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
      const ready = rows.filter((r) => r.state === "ready");
      const total = rows.reduce((a, r) => a + r.totalUsd, 0);
      const minutes = rows.reduce((a, r) => a + (r.audioMinutes ?? 0), 0);
      say(`${rows.length} run(s), ${ready.length} ready, ${Math.round(minutes)} min of recording.`);
      say(`Total API cost $${total.toFixed(2)}; per ready lecture $${ready.length ? (total / ready.length).toFixed(2) : "–"}.`);
      return;
    }

    // ---------------------------------------------------------------- study tools
    case "practice": {
      const { values: v } = opt({
        course: { type: "string" }, lecture: { type: "string" }, count: { type: "string", default: "5" },
        "past-paper": { type: "string", multiple: true, default: [] }, quiz: { type: "boolean", default: false },
      });
      if (!v.course) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course), v.lecture as string | undefined);
      const chosen = v.lecture ? lectures : lectures.slice(-10);
      say(`Writing ${v.count} questions from ${chosen.length} lecture(s)…`);
      const qs = await practiceQuestions(course, chosen, { count: Number(v.count), pastPapers: v["past-paper"] as string[] });
      const dir = await studyDir(String(v.course));
      const base = join(dir, `practice-${stamp()}`);
      await writeFile(`${base}.json`, JSON.stringify(qs, null, 2));
      if (!v.quiz) {
        const md = [`# ${course.code} practice`, "", ...qs.flatMap((q, i) => [`## ${i + 1}. ${q.prompt}`, "", `<details><summary>Model answer (${q.ref})</summary>`, "", q.answer, "", "</details>", ""])];
        await writeFile(`${base}.md`, md.join("\n"));
        return say(`Saved ${base}.md`);
      }
      await quiz(qs, course.language);
      return;
    }
    case "ask": {
      const { values: v, positionals } = opt({ course: { type: "string" } }, true);
      const question = positionals.join(" ").trim();
      if (!v.course || question.length < 3) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course));
      const chosen = relevantLectures(lectures, question, 6, 4);
      const a = await askCourse(course, chosen, question);
      say(`\n${a.answer}\n`);
      if (a.covered && a.sources.length) say(`Sources: ${a.sources.join(", ")}`);
      return;
    }
    case "oral": {
      const { values: v } = opt({ course: { type: "string" }, lecture: { type: "string" }, count: { type: "string", default: "5" } });
      if (!v.course) throw new Error(usage);
      const { course, lectures } = await lecturesFor(String(v.course), v.lecture as string | undefined);
      await oral(course, v.lecture ? lectures : lectures.slice(-8), Number(v.count));
      return;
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

    // ---------------------------------------------------------------- research and writing
    case "research": {
      const { values: v, positionals } = opt({ kind: { type: "string", default: "report" }, language: { type: "string", default: "English" }, out: { type: "string" } }, true);
      const question = positionals.join(" ").trim();
      if (question.length < 10) throw new Error(usage);
      const { sources, brief } = await researchBrief(question, { kind: v.kind as WorkKind, language: String(v.language), log: say });
      const out = (v.out as string | undefined) ?? `brief-${stamp()}.md`;
      await writeFile(out, briefMarkdown(question, sources, brief));
      const src = out.replace(/\.md$/, "") + ".sources.json";
      await writeFile(src, JSON.stringify(sources, null, 2));
      return say(`Saved ${out} and ${src}`);
    }
    case "review": {
      const { values: v, positionals } = opt({ sources: { type: "string" }, title: { type: "string" }, out: { type: "string" } }, true);
      const file = positionals[0];
      if (!file) throw new Error(usage);
      const draft = (await readFile(file, "utf8")).trim();
      if (draft.split(/\s+/).length < 40) throw new Error("Give at least 40 words to review.");
      const sources = sourcesFrom(v.sources as string | undefined);
      const r = await reviewWriting(draft, { title: v.title as string | undefined, sources });
      const out = (v.out as string | undefined) ?? file.replace(/(\.\w+)?$/, ".review.md");
      await writeFile(out, reviewMarkdown(r, sources));
      return say(`Saved ${out}`);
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
      const sections = await outline({
        kind, title: String(v.title), assignment: v.assignment as string | undefined, size: v.size ? Number(v.size) : undefined,
        language, lectures, sources: sourcesFrom(v.sources as string | undefined),
      });
      const out = (v.out as string | undefined) ?? `outline-${stamp()}.md`;
      await writeFile(out, outlineMarkdown(String(v.title), kind, sections));
      return say(`Saved ${out}`);
    }
    default:
      say(usage);
      process.exitCode = command ? 1 : 0;
  }
}

async function quiz(qs: Question[], language: string) {
  const r = rl();
  try {
    say("Answer each question; an empty line sends it. Ctrl+C stops.\n");
    for (const [i, q] of qs.entries()) {
      say(`${i + 1}. ${q.prompt}`);
      const answer = await readAnswer(r);
      if (!answer) { say(`Model answer (${q.ref}):\n${q.answer}\n`); continue; }
      const m = await markAnswer(q, answer, language);
      say(`\n${m.score}/100 · ${grade(m.grade, m.lode)}\n${m.feedback}\n`);
    }
  } finally {
    r.close();
  }
}

async function oral(course: { code: string; title: string; language: string }, lectures: Lecture[], count: number) {
  const lang = oralLang(course.language);
  say("The Professor is preparing the questions…");
  const qs = await oralQuestions(course, lectures, count);
  const r = rl();
  const finals: number[] = [];
  let anyFollowup = false;
  try {
    say("Answer each question; an empty line sends it.\n");
    for (const [i, q] of qs.entries()) {
      say(`${i + 1}. ${q.q}`);
      let mark = await markOral(q, q.q, await readAnswer(r), lang, false);
      say(`\n${mark.comment}`);
      if (mark.followup) {
        anyFollowup = true;
        say(`\n${mark.followup}`);
        mark = await markOral(q, mark.followup, await readAnswer(r), lang, true);
        say(`\n${mark.comment}`);
      }
      say(`${mark.score}/100 · Tip: ${mark.tip}${mark.missing.length ? `\nMissing: ${mark.missing.join("; ")}` : ""}\n`);
      finals.push(mark.score);
    }
  } finally {
    r.close();
  }
  const out = oralResult(finals, anyFollowup);
  say(`Average ${out.average.toFixed(0)}/100 → ${grade(out.grade, out.lode)}`);
}

main()
  .then(() => {
    if (spent.usd > 0) say(`(Claude cost: $${spent.usd.toFixed(3)})`);
  })
  .catch((e: Error) => {
    console.error(e.message);
    process.exitCode = 1;
  });
