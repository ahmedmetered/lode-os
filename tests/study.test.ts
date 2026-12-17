import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { initCourse } from "../src/pipeline/pipeline.ts";
import { headerLine, sentinelLine, type LectureTag } from "../src/pipeline/lecture.ts";
import { setClient, spent } from "../src/study/claude.ts";
import { findLecture, keywords, loadLectures, relevantLectures } from "../src/study/course.ts";
import { askCourse, markAnswer } from "../src/study/practice.ts";
import { cardsFromNotes } from "../src/study/cards.ts";
import { formulasFromNotes } from "../src/study/formulas.ts";
import { datesIn, findDeadlines } from "../src/study/deadlines.ts";
import { isLode, oralOutcome, scoreToGrade } from "../src/study/grading.ts";
import { cleanCites, keepCites } from "../src/study/research.ts";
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

function fakeClient(replies: unknown[]) {
  const requests: any[] = [];
  const client = {
    beta: {
      messages: {
        async create(params: any) {
          requests.push(params);
          return {
            model: params.model, stop_reason: "end_turn",
            content: [{ type: "text", text: JSON.stringify(replies[requests.length - 1]) }],
            usage: { input_tokens: 10_000, output_tokens: 1_000 },
          };
        },
      },
    },
  } as unknown as Anthropic;
  return { client, requests };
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

test("ask sends the notes, labelled, and asks for JSON", async () => {
  const { course: c, lectures } = await loadLectures(await course());
  const { client, requests } = fakeClient([{ answer: "It decomposes a signal into frequencies.", sources: ["SIG W2 L1"], covered: true }]);
  setClient(client);
  const before = spent.usd;
  const a = await askCourse(c, lectures, "What is the Fourier transform?");
  setClient(null);
  assert.equal(a.covered, true);
  const req = requests[0];
  assert.equal(req.output_config.format.type, "json_schema");
  assert.match(req.messages[0].content[0].text, /<lecture ref="SIG W1 L1">/);
  assert.deepEqual(req.messages[0].content.at(-2).cache_control, { type: "ephemeral" });
  assert.ok(spent.usd > before);
});

test("marking turns the score into an Italian grade", async () => {
  const { client } = fakeClient([{ score: 100, feedback: "Complete." }, { score: 40, feedback: "Missing the definition." }]);
  setClient(client);
  const q = { prompt: "Define linearity.", answer: "Superposition holds.", ref: "SIG W1 L1" };
  assert.deepEqual(await markAnswer(q, "Superposition…", "English"), { score: 100, grade: 30, lode: true, feedback: "Complete." });
  assert.equal((await markAnswer(q, "No idea", "English")).grade, null);
  setClient(null);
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
  const b = cleanCites({
    summary: "S [2] [5]", themes: [{ title: "T", text: "x [1]", cites: [1, 4] }], debates: [], gaps: [],
    questions: [], outline: [], reading: [{ n: 3, why: "" }, { n: 8, why: "" }],
  }, 3);
  assert.equal(b.summary, "S [2]");
  assert.deepEqual(b.themes[0].cites, [1]);
  assert.deepEqual(b.reading.map((r) => r.n), [3]);
});
