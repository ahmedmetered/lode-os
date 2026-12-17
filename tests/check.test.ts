import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLecture } from "../src/pipeline/check.ts";
import { lecture } from "./helpers.ts";

const T = { week: 13, order: 1, date: "10/12/2026" };

test("a well-formed lecture passes", () => {
  const r = checkLecture(lecture(T), T);
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
});

test("Windows line endings are fine", () => {
  assert.equal(checkLecture(lecture(T).replace(/\n/g, "\r\n"), T).ok, true);
});

test("an em-dash or extra text on line 1 fails", () => {
  const bad = lecture(T).replace("# === week#13,1 10/12/2026 ===", "# === week#13,1 — 10/12/2026 ===");
  assert.equal(checkLecture(bad, T).ok, false);
  assert.equal(checkLecture(lecture(T).replace(/^/, "Here are the notes:\n"), T).ok, false);
});

test("the wrong lecture tag fails", () => {
  assert.equal(checkLecture(lecture({ ...T, order: 2 }), T).ok, false);
});

test("a cut-off file fails", () => {
  const cut = lecture(T).slice(0, lecture(T).indexOf("## 6."));
  const r = checkLecture(cut, T);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.includes("cut off")));
});

test("a missing or repeated section fails", () => {
  assert.equal(checkLecture(lecture(T).replace("## 5. Exam & Project Tips", "## 5. Tips"), T).ok, false);
  const twice = lecture(T).replace("## 6. Actual", "## 3. Nature of Lecture / Session\n- again\n\n## 6. Actual");
  assert.equal(checkLecture(twice, T).ok, false);
});

test("an empty section fails", () => {
  const empty = lecture(T).replace("- Know the OCV curve.", "");
  assert.ok(checkLecture(empty, T).errors.some((e) => e.includes("is empty")));
});

test("a short deep-dive is only a warning", () => {
  const r = checkLecture(lecture(T, "Short."), T);
  assert.equal(r.ok, true);
  assert.equal(r.warnings.length, 1);
});
