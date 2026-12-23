import { test } from "node:test";
import assert from "node:assert/strict";
import { arithmeticAverage, baseMark, isLode, scoreToGrade, weightedAverage } from "../src/lib/grading.ts";
import { datesIn, deadlinesInText, findDeadlines } from "../src/lib/deadlines.ts";
import { buildIcs, guessCourse, parseIcs, weeklyLessons } from "../src/lib/ics.ts";
import { GRADES, nextDue, review } from "../src/lib/srs.ts";

test("grades follow Interrogami's rule: below 60 fails, 60 → 18, 100 → 30, lode from 95", () => {
  assert.equal(scoreToGrade(59), null);
  assert.equal(scoreToGrade(60), 18);
  assert.equal(scoreToGrade(80), 24);
  assert.equal(scoreToGrade(100), 30);
  assert.equal(scoreToGrade(140), 30);
  assert.ok(isLode(95) && !isLode(94));
});

test("libretto averages weight by CFU and leave out pass/fail exams", () => {
  const exams = [{ cfu: 10, grade: 28 }, { cfu: 12, grade: 30 }, { cfu: 7, grade: 24 }, { cfu: 3, grade: null }];
  assert.equal(weightedAverage(exams)!.toFixed(2), "27.86");
  assert.equal(arithmeticAverage(exams)!.toFixed(2), "27.33");
  assert.equal(baseMark(27.86).toFixed(1), "102.2");
  assert.equal(weightedAverage([{ cfu: 3, grade: null }]), null);
});

test("dates in notes: day/month with the lecture's year, but not room codes or decimals", () => {
  assert.deepEqual(datesIn("Deadline for the report: 18/12", "2026-12-10"), ["2026-12-18"]);
  assert.deepEqual(datesIn("Exam on 20.01.2027 at 9:00", "2026-12-10"), ["2027-01-20"]);
  assert.deepEqual(datesIn("Room BL.28.2.2, efficiency 0.95, ratio 3.5", "2026-12-10"), []);
  const found = findDeadlines("# SIG\n\n## 4. Announcements\n- **Lab report:** submit by 18/12 at 23:59\n", "2026-12-10");
  assert.deepEqual(found.map((f) => [f.title, f.date, f.time]), [["Lab report", "2026-12-18", "23:59"]]);
});

test("timetable import: a repeating lesson becomes one weekly slot, a one-off seminar doesn't", () => {
  const ev = (d: string, s: string) => `BEGIN:VEVENT\r\nSUMMARY:${s}\r\nLOCATION:BL.28.2.2\r\nDTSTART:${d}T073000Z\r\nDTEND:${d}T093000Z\r\nEND:VEVENT`;
  const ics = ["BEGIN:VCALENDAR", ev("20261001", "Signals and Systems"), ev("20261008", "Signals and Systems"),
    ev("20261015", "Signals and Systems"), ev("20261009", "Seminar on batteries"), "END:VCALENDAR"].join("\r\n");
  const lessons = weeklyLessons(parseIcs(ics));
  assert.equal(lessons.length, 1);
  assert.equal(lessons[0].weekday, 4);
  assert.equal(lessons[0].start, "09:30"); // 07:30 UTC is 09:30 in Rome in October
  const courses = [{ id: 1, code: "SIG", title: "Signals and Systems" }, { id: 2, code: "EM", title: "Electric Machines" }];
  assert.equal(guessCourse(lessons[0].summary, courses)?.id, 1);
});

test("calendar feed: valid lines, folded at 75 octets, with the reminder alarm", () => {
  const out = buildIcs("Lode", [{
    uid: "d1", title: "Lab report: " + "x".repeat(120), date: "2026-12-18", time: "09:00",
    alarm: { minutesBefore: 900, text: "Tomorrow" },
  }], "Europe/Rome", new Date("2026-12-17T10:00:00Z"));
  assert.ok(out.startsWith("BEGIN:VCALENDAR\r\n") && out.trimEnd().endsWith("END:VCALENDAR"));
  assert.ok(out.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
  assert.match(out, /DTSTART;TZID=Europe\/Rome:20261218T090000/);
  assert.match(out, /BEGIN:VALARM[\s\S]*TRIGGER:-PT900M/);
});

test("flashcards: a new card answered Good comes back later than Again, and Easy later still", async () => {
  const now = new Date("2026-12-17T10:00:00Z");
  const due = await nextDue(null, now);
  const [again, , good, easy] = GRADES.map((g) => due[g].getTime());
  assert.ok(again < good && good < easy);
  const r = await review(null, GRADES[2], now);
  assert.equal(r.reps, 1);
  const again2 = await review(r.fsrs, GRADES[0], new Date(r.due));
  assert.ok(new Date(again2.due).getTime() - new Date(r.due).getTime() < 24 * 3600e3, "a lapse comes back within a day");
});

test("oral exam: a follow-up replaces the weak score, and lode needs no follow-ups", async () => {
  const { oralOutcome, shouldFollowup } = await import("../src/lib/grading.ts");
  assert.ok(shouldFollowup(80, "too short", false));
  assert.ok(!shouldFollowup(80, "a full answer with enough words in it", false));
  assert.ok(shouldFollowup(50, "a full answer with enough words in it", false));
  assert.deepEqual(oralOutcome([100, 96, 98], false), { average: 98, grade: 30, passed: true, lode: true });
  assert.equal(oralOutcome([100, 96, 98], true).lode, false);
  assert.equal(oralOutcome([40, 50, 70], false).grade, null);
  assert.deepEqual(oralOutcome([95, 95, 95], false), { average: 95, grade: 30, passed: true, lode: true }, "never 29 e lode");
});

test("research briefs keep only citations to sources that were retrieved", async () => {
  const { cleanCites } = await import("../src/lib/research.ts");
  const b = cleanCites({
    summary: "Cold batteries recover less energy [1, 7] and [9].", themes: [{ title: "T", text: "See [2]", cites: [2, 12] }],
    debates: [], gaps: [], questions: ["Why [3]?"], outline: [{ heading: "Intro", points: ["Context [4]"] }], reading: [{ n: 5, why: "x" }, { n: 40, why: "y" }],
  }, 5);
  assert.equal(b.summary, "Cold batteries recover less energy [1] and.");
  assert.deepEqual(b.themes[0].cites, [2]);
  assert.deepEqual(b.reading.map((r) => r.n), [5]);
});

test("writing builder: section status and the AI-use note", async () => {
  const { sectionStatus, aiUseNote } = await import("../src/lib/writing.ts");
  assert.equal(sectionStatus({ body: "", ai_body: "" }), "empty");
  assert.equal(sectionStatus({ body: "Draft text.", ai_body: "Draft  text. " }), "ai", "whitespace changes don't count as edits");
  assert.equal(sectionStatus({ body: "My own words.", ai_body: "Draft text." }), "edited");
  assert.equal(sectionStatus({ body: "Mine.", ai_body: "" }), "yours");
  const s = (body: string, ai_body: string) => ({ id: "x", heading: "H", goal: "", points: [], body, ai_body, notes: "" });
  const note = aiUseNote([s("a", "a"), s("b2", "b"), s("c", "")], "en", "report");
  assert.match(note, /first drafts of 2 of 3 sections/);
  assert.match(note, /1 section was not changed/);
  assert.match(aiUseNote([s("c", "")], "it", "report"), /il testo è dell'autore/);
});

test("writing builder: exports carry the text, citations and the AI note", async () => {
  const { toMarkdown, toLatex, toDocx, toPptx, texEscape } = await import("../src/lib/export-doc.ts");
  const { blocks } = await import("../src/lib/writing.ts");
  assert.deepEqual(blocks("- **Bold** and *it*\n  - nested").map((b) => b.type + (b.type === "li" ? b.depth : "")), ["li0", "li1"]);
  assert.equal(texEscape("50% of $x_1 & #2"), "50\\% of \\$x\\_1 \\& \\#2");
  const doc = {
    id: 1, kind: "report" as const, title: "Cold batteries", brief: "", language: "en" as const, course_id: null, research_id: null, updated_at: "2026-12-17",
    sections: [{ id: "a", heading: "Introduction", goal: "", points: [], body: "Cold cells accept less current [1]. See [9].\n\n- one\n- two", ai_body: "", notes: "" }],
    sources: [{ n: 1, title: "Aging", authors: "Keil", year: 2015, venue: "WEVJ", doi: "https://doi.org/10.1/x", url: null, cited_by: 1, open_access: true, abstract: "" }],
  };
  assert.match(toMarkdown(doc), /## Introduction[\s\S]*1\. Keil \(2015\)[\s\S]*AI use:/);
  const tex = toLatex(doc);
  assert.match(tex, /\\cite\{s1\}/);
  assert.match(tex, /See \[9\]/, "a citation to a missing source stays as text");
  assert.match(tex, /\\begin\{itemize\}[\s\S]*\\end\{itemize\}/);
  const docx = await toDocx(doc);
  assert.equal(docx.subarray(0, 2).toString(), "PK");
  const pptx = await toPptx({ ...doc, kind: "presentation" as const, sections: [{ ...doc.sections[0], notes: "Say this." }] }, "#D52B1E");
  assert.equal(pptx.subarray(0, 2).toString(), "PK");
});

import { parseNotes, replaceSection, sectionProblem } from "../src/lib/notes.ts";

const NOTE = [
  "# === week#1,2 18/09/2026 ===", "", "**Course:** SIG", "",
  "## 1. Title of Topic(s) Discussed", "", "- Batteries: cells and packs", "", "---", "",
  "## 4. Administrative News & Discussions", "", "- Lab on 3 Oct", "",
  "## 6. Actual Lecture (Technical & Scientific Deep-Dive)", "", "Text with a rule", "", "---", "", "more text", "",
  "---", "> **[CONTEXTUALIZATION COMPLETE]** done.", "",
].join("\n");

test("saving a section unchanged gives back the same notes, byte for byte", () => {
  const n = parseNotes(NOTE);
  for (const k of [1, 4, 6] as const) assert.equal(replaceSection(NOTE, k, n.sections[k]), NOTE);
});

test("editing one section changes only that section", () => {
  const out = replaceSection(NOTE, 4, "- Lab moved to 10 Oct\r\n- Room B2")!;
  const before = parseNotes(NOTE), after = parseNotes(out);
  assert.equal(after.sections[4], "- Lab moved to 10 Oct\n- Room B2");
  assert.equal(after.sections[1], before.sections[1]);
  assert.equal(after.sections[6], before.sections[6]);
  assert.match(out, /\[CONTEXTUALIZATION COMPLETE\]/);
  assert.equal(replaceSection(NOTE, 2, "x"), null);
});

test("a section can't smuggle in another section heading", () => {
  assert.equal(sectionProblem("- fine"), null);
  assert.equal(sectionProblem("text\n## 5. Exam & Project Tips\n- x"), "heading");
});

test("announcements: a date with a deadline word is found, a past or idle date isn't", () => {
  const found = deadlinesInText("Semester project", "Dear all,\nThe report is due on 13/01/2027 at 23:59. Slides of 10/12/2026 are online.\nBest", "2026-12-15");
  assert.deepEqual(found.map((f) => [f.title, f.date, f.time]), [["Semester project", "2027-01-13", "23:59"]]);
  assert.deepEqual(deadlinesInText("Slides online", "I uploaded the slides of 20/12/2026.", "2026-12-15"), []);
});

test("exports keep formulas: LaTeX as written, equations in Word, readable text in PowerPoint", async () => {
  const { toLatex, toDocx, toPptx } = await import("../src/lib/export-doc.ts");
  const { formulaText } = await import("../src/lib/formula.ts");
  const { default: JSZip } = await import("jszip");
  assert.equal(formulaText("P = \\frac{V^2}{R}"), "P = V²/R");
  assert.equal(formulaText("20\\,^\\circ\\text{C}"), "20 °C");
  assert.equal(formulaText("\\nope{x"), "\\nope{x");
  const body = "The loss is $P = R\\,I^2$, for $5 and $10.\n\n$$\n\\eta = \\frac{P_{out}}{P_{in}}\n$$\n\n- bad $\\nope{x}$";
  const doc = {
    id: 1, kind: "report" as const, title: "Why $V^2$ matters", brief: "", language: "en" as const, course_id: null, research_id: null, updated_at: "2026-12-17", sources: [],
    sections: [{ id: "a", heading: "The $I^2R$ loss", goal: "", points: [], body, ai_body: "", notes: "Say $V^2$." }],
  };
  const tex = toLatex(doc);
  assert.ok(tex.includes("\\usepackage{amsmath,amssymb}") && tex.includes("$P = R\\,I^2$") && tex.includes("\\section{The $I^2R$ loss}"));
  assert.ok(tex.includes("\\[\n\\eta = \\frac{P_{out}}{P_{in}}\n\\]") && tex.includes("\\$5 and \\$10"));
  assert.ok(tex.includes("\\texttt{\\textbackslash{}nope"), "a formula that isn't valid can't break the file");
  const part = async (file: Buffer, name: string) => (await JSZip.loadAsync(file)).file(name)!.async("string");
  const word = await part(await toDocx(doc), "word/document.xml");
  assert.ok(word.includes("<m:oMath>") && word.includes("<m:f>") && word.includes("<m:sSup>") && !word.includes("\\frac"));
  const slide = await part(await toPptx({ ...doc, kind: "presentation" as const }), "ppt/slides/slide2.xml");
  assert.ok(slide.includes("P = R I²") && slide.includes("η = P_out/P_in") && slide.includes("The I²R loss") && !slide.includes("\\frac"));
});
