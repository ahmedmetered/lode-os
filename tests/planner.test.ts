import { test } from "node:test";
import assert from "node:assert/strict";
import { planStudy, taskKey } from "../src/study/planner.ts";
import { teachingWeek, weekday } from "../src/study/dates.ts";
import { parseNotes, adminItems, bullets } from "../src/study/notes.ts";

const lectures = Array.from({ length: 10 }, (_, i) => ({
  id: i + 1, course_id: 1, date: `2026-11-${String(i + 1).padStart(2, "0")}`, label: `Lecture ${i + 1}`,
}));
const base = {
  today: "2026-12-17",
  exams: [{ id: 1, course_id: 1, title: "SIG written", date: "2027-01-20" }],
  lectures, dailyMinutes: 120, studyDays: [1, 2, 3, 4, 5, 6], done: new Set<string>(),
};

test("every lecture gets a first and a second pass, then tips and a mock before the exam", () => {
  const { tasks, overloadedDays } = planStudy(base);
  assert.equal(tasks.length, 10 * 2 + 2);
  assert.ok(tasks.every((t) => t.date >= "2026-12-17" && t.date < "2027-01-20"));
  assert.ok(tasks.every((t) => weekday(t.date) !== 7), "no Sundays");
  for (const l of lectures) {
    const first = tasks.find((t) => t.lecture_id === l.id && t.kind === "first_pass")!;
    const second = tasks.find((t) => t.lecture_id === l.id && t.kind === "second_pass")!;
    assert.ok(first.date <= second.date);
  }
  const mock = tasks.find((t) => t.kind === "mock")!;
  assert.ok(mock.date >= "2027-01-15");
  assert.deepEqual(overloadedDays, []);
});

test("finished tasks are not planned again", () => {
  const done = new Set([taskKey(1, 1, "first_pass"), taskKey(1, null, "mock")]);
  const { tasks } = planStudy({ ...base, done });
  assert.equal(tasks.length, 20);
  assert.ok(!tasks.some((t) => t.lecture_id === 1 && t.kind === "first_pass"));
});

test("too little time shows up as overloaded days, never as dropped tasks", () => {
  const { tasks, overloadedDays } = planStudy({ ...base, exams: [{ ...base.exams[0], date: "2026-12-19" }] });
  assert.equal(tasks.length, 22);
  assert.ok(overloadedDays.length > 0);
});

test("teaching weeks count from the first lecture's week", () => {
  assert.equal(teachingWeek("2026-12-10", "2026-09-17"), 13);
  assert.equal(teachingWeek("2026-09-18", "2026-09-17"), 1);
});

test("lecture notes split into their six sections; 'None discussed' is not admin news", () => {
  const md = "# === week#1,1 17/09/2026 ===\n\n**Course:** X\n\n## 1. Title of Topic(s) Discussed\n- CAN bus\n\n## 2. Slides / Materials Covered\n- a\n\n## 3. Nature of Lecture / Session\n- b\n\n## 4. Administrative News & Discussions\n- None discussed.\n\n## 5. Exam & Project Tips\n- Tip one\n  - detail\n- Tip two\n\n## 6. Actual Lecture (Technical & Scientific Deep-Dive)\nBody\n\n---\n> **[CONTEXTUALIZATION COMPLETE]** done.\n";
  const n = parseNotes(md);
  assert.equal(n.sections[1], "- CAN bus");
  assert.equal(n.sections[6], "Body");
  assert.deepEqual(adminItems(n), []);
  assert.equal(bullets(n.sections[5]).length, 2);
});
