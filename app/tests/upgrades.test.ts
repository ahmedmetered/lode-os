import { test } from "node:test";
import assert from "node:assert/strict";
import { daysToEnrol, toEnrol } from "../src/lib/enrolment.ts";
import { citedRefs, passages, pickPassages, sourceHref, type Source } from "../src/lib/course-sources.ts";
import { tallyTopics } from "../src/lib/exam-topics.ts";
import { withoutRepeats } from "../src/lib/extension-import.ts";

const exam = (x = {}) => ({ date: "2027-01-08", enrolled: false as boolean | null, registration_opens: null, registration_closes: null, ...x });

test("enrolment: only an exam known as not enrolled is warned about, and only while enrolling is possible", () => {
  assert.equal(daysToEnrol(exam(), "2026-12-25"), 14);
  assert.equal(daysToEnrol(exam({ enrolled: null }), "2026-12-25"), null);
  assert.equal(daysToEnrol(exam({ enrolled: true }), "2026-12-25"), null);
  assert.equal(daysToEnrol(exam(), "2027-01-08"), null);
  assert.equal(daysToEnrol(exam({ registration_opens: "2026-12-28" }), "2026-12-25"), null);
  assert.equal(daysToEnrol(exam({ registration_closes: "2027-01-03" }), "2027-01-03"), 0);
  assert.equal(daysToEnrol(exam({ registration_closes: "2027-01-03" }), "2027-01-04"), null);
});

test("enrolment: a course enrolled in another sitting is settled", () => {
  const list = [exam({ course_id: 1 }), exam({ course_id: 1, date: "2027-01-29", enrolled: true }), exam({ course_id: 2 }), exam({ course_id: null }), exam({ course_id: 2, date: "2026-12-01", enrolled: true })].map((e) => e as ReturnType<typeof exam> & { course_id: number | null });
  assert.deepEqual(toEnrol(list, "2026-12-25").map((e) => e.course_id), [2, null]);
});

test("notes are cut into passages without losing text, and the matching ones are kept within the limit", () => {
  const md = `# head\n\n## 1. Topics\n${"intro text. ".repeat(100)}\n\n## 3. Notes\n${"filler words here. ".repeat(300)}\n\n### Clutch\nThe planetary gear splits torque.\n\n${"more filler. ".repeat(300)}`;
  assert.equal(passages(md).join("").replace(/\s/g, ""), md.replace(/\s/g, ""));
  const [a, b] = pickPassages([md, "## 1. Other\nnothing relevant"], ["planetary", "torque"], 6000);
  assert.match(a, /planetary gear splits/);
  assert.ok(a.length + b.length <= 6400, String(a.length + b.length));
  assert.equal(pickPassages(["", "x"], [], 0).length, 2);
});

test("answers link to the lecture, the slide page or the announcement they used", () => {
  const sources: Source[] = [
    { id: "L1", text: "", ref: { type: "lecture", lecture_id: 7, ref: "SIG W1 L1" } },
    { id: "S1", text: "", ref: { type: "page", file_id: 3, page: 12, ref: "Deck, p. 12" } },
    { id: "A1", text: "", ref: { type: "announcement", id: 9, ref: "Room" } },
  ];
  const refs = citedRefs(sources, ["A1", "S1", "S1", "Z9"]);
  assert.deepEqual(refs.map((r) => sourceHref(5, r)), ["/api/pdf/3#page=12", "/courses/5/changes#a9"]);
  assert.equal(sourceHref(5, { lecture_id: 7, ref: "old answer" }), "/courses/5/lectures/7");
  assert.equal(sourceHref(5, { type: "page", file_id: "../x" as unknown as number, page: 1, ref: "" }), "/api/pdf/NaN#page=1");
});

test("exam topics are counted from papers that exist, most asked first", () => {
  const papers = new Map([["P1", "a"], ["P2", "b"]]), lectures = new Map([["L1", 1]]);
  const raw = (name: string, p: string[]) => ({ name, about: "", papers: p, lectures: ["L1", "L1", "L9"], search: "" });
  const out = tallyTopics([raw("once", ["P1", "P1"]), raw("invented", ["P7"]), raw("twice", ["P2", "P1"])], papers, lectures);
  assert.deepEqual(out.map((t) => [t.name, t.papers.length, t.lectures.length]), [["twice", 2, 1], ["once", 1, 1]]);
});

test("exam dates posted twice are suggested once, other due dates all stay", () => {
  const d = (title: string, date: string, time = "08:15") => ({ title, date, time });
  const a = d("CMS-Examination Dates and Oral Test Registration", "2027-01-11"), b = d("Control of Mechanical Systems-Exam dates", "2027-01-11");
  assert.deepEqual(withoutRepeats([a, b, d("Exam dates", "2027-01-18")]).map((x) => x.date), ["2027-01-11", "2027-01-18"]);
  assert.deepEqual(withoutRepeats([a, b])[0], a);
  assert.deepEqual(withoutRepeats([b], [a]), []);
  assert.equal(withoutRepeats([d("Exam A", "2027-01-11", ""), d("Exam B", "2027-01-11", "")]).length, 2);
  assert.equal(withoutRepeats([d("Report", "2027-01-11", "23:59"), d("Exercise 3", "2027-01-11", "23:59")]).length, 2);
});
