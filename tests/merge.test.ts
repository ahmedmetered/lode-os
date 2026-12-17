import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { mergeTexts, readLectureDir, splitLectures } from "../src/pipeline/merge.ts";
import { parseDate, weekOf } from "../src/pipeline/lecture.ts";
import { lecture } from "./helpers.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const PY_MERGE = join(here, "..", "reference", "merge_lectures.py");
const lf = (s: string) => s.replace(/\r\n/g, "\n");

test("lectures are ordered by week, then order, whatever the file order", () => {
  const r = mergeTexts("T", [
    { name: "a.md", text: lecture({ week: 10, order: 1, date: "01/12/2026" }) },
    { name: "b.md", text: lecture({ week: 2, order: 2, date: "25/09/2026" }) },
    { name: "c.md", text: lecture({ week: 2, order: 1, date: "24/09/2026" }) },
  ]);
  assert.deepEqual(r.lectures.map((e) => e.tag), [
    "week#2,1 24/09/2026",
    "week#2,2 25/09/2026",
    "week#10,1 01/12/2026",
  ]);
  assert.equal(r.incomplete.length, 0);
});

test("the light log keeps topics, slides and admin news but not the deep-dive", () => {
  const r = mergeTexts("T", [{ name: "a.md", text: lecture({ week: 1, order: 1, date: "17/09/2026" }) }]);
  assert.match(r.logText, /## Administrative News & Discussions\n- Exam moved to 20\/01\/2027/);
  assert.doesNotMatch(r.logText, /SECRET-DEEP-DIVE/);
  assert.match(r.fullText, /SECRET-DEEP-DIVE/);
});

test("a lecture without the completion line is reported as incomplete", () => {
  const cut = lecture({ week: 1, order: 1, date: "17/09/2026" }).split("\n---\n>")[0];
  assert.equal(splitLectures(cut, "x.md")[0].hasSentinel, false);
});

function hasPython() {
  try {
    execFileSync("python", ["--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

test("same output as merge_lectures.py", { skip: !hasPython() && "python not found" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "lectures-"));
  writeFileSync(join(dir, "SIG_w01_1.md"), lecture({ week: 1, order: 1, date: "17/09/2026" }));
  writeFileSync(join(dir, "SIG_w01_2.md"), lecture({ week: 1, order: 2, date: "18/09/2026" }));
  writeFileSync(join(dir, "SIG_w03_1.md"), lecture({ week: 3, order: 1, date: "01/10/2026" }));
  const out = mkdtempSync(join(tmpdir(), "merge-py-"));
  execFileSync("python", ["-I", PY_MERGE, "--dir", dir, "--out-dir", out, "--course", "SIG", "--strict"], { stdio: "pipe" });
  const ts = mergeTexts("SIG", await readLectureDir(dir));
  assert.equal(ts.lectures.length, 3);
  assert.equal(ts.fullText, lf(readFileSync(join(out, "SIG_context.md"), "utf8")));
  assert.equal(ts.logText, lf(readFileSync(join(out, "SIG_non_scientific_context.md"), "utf8")));
});

test("teaching weeks count from the calendar week of the first lecture", () => {
  const start = parseDate("17/09/2026"); // a Thursday
  assert.equal(weekOf(parseDate("14/09/2026"), start), 1);
  assert.equal(weekOf(parseDate("21/09/2026"), start), 2);
  assert.equal(weekOf(parseDate("10/12/2026"), start), 13);
});
