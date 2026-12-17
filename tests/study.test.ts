import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initCourse } from "../src/pipeline/pipeline.ts";
import { headerLine, sentinelLine, type LectureTag } from "../src/pipeline/lecture.ts";
import { findLecture, keywords, loadLectures, relevantLectures } from "../src/study/course.ts";
import { askTask, oralTask, practiceTask, researchTask } from "../src/study/tasks.ts";
import { cardsFromNotes } from "../src/study/cards.ts";
import { formulasFromNotes } from "../src/study/formulas.ts";
import { datesIn, findDeadlines } from "../src/study/deadlines.ts";
import { isLode, oralOutcome, scoreToGrade } from "../src/study/grading.ts";
import { checkBriefCites, keepCites } from "../src/study/research.ts";
import { cardsCsv, deadlinesIcs } from "../src/study/export.ts";

/** A lecture about one topic, with a card-able point, a formula and a dated admin item. */
function notes(t: LectureTag, topic: string, admin = "- None discussed."): string {
  return [
    headerLine(t), "", "**Course:** SIG — Signals and Systems", "",
    "## 1. Title of Topic(s) Discussed", `- ${topic}: what it is and how to use it`, "",
    "## 2. Slides / Materials Covered", "- `L01.pdf`: Slides 1–10", "",
    "## 3. Nature of Lecture / Session", "- Theoretical lecture.", "",
    "## 4. Administrative News & Discussions", admin, "",
    "## 5. Exam & Project Tips", "- **Know the definition:** the exam always asks for it, with one worked example.", "",
    "## 6. Actual Lecture (Technical & Scientific Deep-Dive)",
    `- **${topic} definition:** ${topic} maps a signal to another one and is linear when superposition holds for any inputs.`,
    "$$X(f) = \\int x(t) e^{-j 2 \\pi f t} dt$$", "",
    "---", sentinelLine(t), "",
  ].join("\n");
}

async function course() {
  const dir = mkdtempSync(join(tmpdir(), "study-"));
  await initCourse(dir, { code: "SIG", title: "Signals and Systems", language: "English", start: "17/09/2026", exam: "20/01/2027" });
  writeFileSync(join(dir, "lectures", "SIG_w01_1.md"), notes({ week: 1, order: 1, date: "17/09/2026" }, "Sampling theorem"));
  writeFileSync(join(dir, "lectures", "SIG_w02_1.md"), notes({ week: 2, order: 1, date: "24/09/2026" }, "Fourier transform",
    "- **Homework 1 deadline:** submit by 15/10 at 23:59 on the course page."));
  return dir;
}

test("a course folder loads its lectures with refs, dates and titles", async () => {
  const { course: c, lectures } = await loadLectures(await course());
  assert.equal(c.exam, "20/01/2027");
  assert.deepEqual(lectures.map((l) => [l.ref, l.date, l.title]), [
    ["SIG W1 L1", "2026-09-17", "Sampling theorem"],
    ["SIG W2 L1", "2026-09-24", "Fourier transform"],
  ]);
  assert.equal(findLecture(lectures, "W2L1").ref, "SIG W2 L1");
  assert.throws(() => findLecture(lectures, "W9L1"));
});

test("asking picks the lectures that mention the question's words", async () => {
  const { lectures } = await loadLectures(await course());
  assert.deepEqual(keywords("What is the Fourier transform of a pulse?"), ["fourier", "transform", "pulse"]);
  assert.deepEqual(relevantLectures(lectures, "fourier transform", 1, 1).map((l) => l.ref), ["SIG W2 L1"]);
  // No match: the latest lectures instead
  assert.deepEqual(relevantLectures(lectures, "quantum gravity", 3, 1).map((l) => l.ref), ["SIG W2 L1"]);
});

test("tasks name the files to read, the rules and where to save", async () => {
  const dir = await course();
  const { course: c, lectures } = await loadLectures(dir);
  const ask = askTask(c, "What is the Fourier transform?", relevantLectures(lectures, "fourier transform", 1, 1), lectures);
  assert.match(ask, /> What is the Fourier transform\?/);
  assert.ok(ask.indexOf("SIG_w02_1.md") < ask.indexOf("SIG_w01_1.md"), "the relevant lecture comes first");
  assert.match(ask, /only the lecture notes/);
  const practice = practiceTask(c, lectures, { count: 3, pastPapers: ["exam.pdf"], out: "study/practice.md" });
  assert.match(practice, /Write 3 exam practice questions/);
  assert.match(practice, /`exam\.pdf`/);
  assert.match(practice, /Save the questions to `study\/practice\.md`/);
  assert.match(practice, /60 → 18, 80 → 24, 100 → 30/);
  const oral = oralTask({ ...c, language: "Italian" }, lectures, { count: 5, out: "study/oral.md" });
  assert.match(oral, /il Professore/);
  assert.match(oral, /follow-up never gets a follow-up/);
  const research = researchTask("How does aliasing affect audio sampling?", { kind: "report", language: "English", out: "brief.md" });
  assert.match(research, /lode -- sources "first search"[^\n]*--out brief\.sources\.json/);
  assert.match(research, /lode -- cites brief\.md --sources brief\.sources\.json/);
});

test("grades: below 60 fails, 60 → 18, 100 → 30, lode from 95; a follow-up rules out lode", () => {
  assert.equal(scoreToGrade(59), null);
  assert.equal(scoreToGrade(60), 18);
  assert.equal(scoreToGrade(100), 30);
  assert.equal(isLode(95), true);
  assert.equal(oralOutcome([96, 98], false).lode, true);
  assert.equal(oralOutcome([96, 98], true).lode, false);
});

test("cards, formulas and deadlines come straight from the notes", async () => {
  const { lectures } = await loadLectures(await course());
  const cards = cardsFromNotes(lectures[1].markdown, lectures[1].ref);
  assert.deepEqual(cards.map((c) => c.front), ["Fourier transform definition", "Exam tip · Know the definition"]);
  assert.match(cardsCsv(cards), /^#separator:Comma\n#html:true\n#columns:Front,Back,Tags\n"Fourier transform definition",/);
  assert.equal(formulasFromNotes(lectures[0].markdown)[0].label, "Sampling theorem definition");
  const found = findDeadlines(lectures[1].markdown, lectures[1].date);
  assert.deepEqual(found.map((d) => [d.title, d.date, d.time]), [["Homework 1 deadline", "2026-10-15", "23:59"]]);
  assert.deepEqual(datesIn("room 3.5, due 18.12", "2026-09-24"), ["2026-12-18"]);
  const ics = deadlinesIcs("SIG", found.map((d) => ({ ...d, ref: "SIG W2 L1" })), new Date("2026-12-17T10:00:00Z"));
  assert.match(ics, /DTSTART:20261015T235900\r\n/);
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});

test("research briefs keep only citations to sources that were retrieved", () => {
  assert.equal(keepCites("Known [1, 7]. Unknown [9].", 3), "Known [1]. Unknown.");
  const brief = "# Q\n\nA claim [2, 7] and a made-up one [5].\n\n## Sources\n\n1. One\n2. Two\n3. Three\n";
  const r = checkBriefCites(brief, 3);
  assert.equal(r.removed, 2);
  assert.match(r.text, /A claim \[2\] and a made-up one\./);
  assert.match(r.text, /## Sources\n\n1\. One/);
});
