import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLecture, deliverNotes, initCourse } from "../src/pipeline/pipeline.ts";
import { buildUserText, cleanOutput } from "../src/pipeline/notes.ts";
import { lecture } from "./helpers.ts";

async function course() {
  const dir = mkdtempSync(join(tmpdir(), "course-"));
  await initCourse(dir, { code: "SIG", title: "Signals and Systems", language: "English", start: "17/09/2026" });
  const tr = join(dir, "t.txt");
  writeFileSync(tr, "[00:00:01] Speaker A: Today we talk about sampling.");
  return { dir, tr };
}

test("add writes a request for the agent: rules, instructions with the transcript, and the slides", async () => {
  const { dir, tr } = await course();
  const deck = join(dir, "L13 sampling.pdf");
  writeFileSync(deck, "%PDF-1.4 test");
  const run = await addLecture({ courseDir: dir, transcriptFile: tr, slides: [deck], date: "10/12/2026" });
  assert.equal(run.state, "waiting_for_notes");
  assert.deepEqual(run.tag, { week: 13, order: 1, date: "10/12/2026" });
  const req = run.requestDir!;
  assert.match(readFileSync(join(req, "system.md"), "utf8"), /CONTEXT_RULES/);
  const user = readFileSync(join(req, "user.md"), "utf8");
  assert.match(user, /^CONTEXT week#13,1 10\/12\/2026/);
  assert.match(user, /slides\/ folder[^\n]*L13 sampling\.pdf/);
  assert.match(user, /Today we talk about sampling/);
  assert.ok(existsSync(join(req, "slides", "L13 sampling.pdf")));
  assert.equal(JSON.parse(readFileSync(join(dir, "work", "w13_1", "status.json"), "utf8")).state, "waiting_for_notes");
});

test("delivered notes are checked: bad ones wait for a fix, good ones are saved and merged", async () => {
  const { dir, tr } = await course();
  const T = { week: 13, order: 1, date: "10/12/2026" };
  await addLecture({ courseDir: dir, transcriptFile: tr, slides: [], date: T.date });
  const bad = await deliverNotes(dir, T, lecture(T).split("## 6.")[0]);
  assert.equal(bad.state, "needs_review");
  assert.ok(bad.errors.length > 0);
  assert.equal(existsSync(join(dir, "lectures", "SIG_w13_1.md")), false);
  const good = await deliverNotes(dir, T, "```markdown\n" + lecture(T) + "```");
  assert.equal(good.state, "ready");
  assert.equal(good.attempts, 2);
  assert.ok(existsSync(join(dir, "lectures", "SIG_w13_1.md")));
  assert.match(readFileSync(join(dir, "SIG_context.md"), "utf8"), /^# === week#13,1 10\/12\/2026 ===/);
  assert.match(readFileSync(join(dir, "SIG_non_scientific_context.md"), "utf8"), /across \*\*1 lecture\(s\)\*\*/);
});

test("the next lecture's request carries the light log of the earlier ones, and its order in the week", async () => {
  const { dir, tr } = await course();
  const A = { week: 13, order: 1, date: "10/12/2026" };
  await addLecture({ courseDir: dir, transcriptFile: tr, slides: [], date: A.date });
  await deliverNotes(dir, A, lecture(A));
  const run = await addLecture({ courseDir: dir, transcriptFile: tr, slides: [], date: "11/12/2026" });
  assert.deepEqual(run.tag, { week: 13, order: 2, date: "11/12/2026" });
  const user = readFileSync(join(run.requestDir!, "user.md"), "utf8");
  assert.match(user, /<prior_context>[\s\S]*week#13,1 10\/12\/2026/);
  assert.doesNotMatch(user, /SECRET-DEEP-DIVE/);
});

test("the instructions name the lecture, the notes language and the first-lecture case", () => {
  const text = buildUserText({
    rules: "", courseCode: "SIG", courseTitle: "SIG", language: "Italian",
    tag: { week: 1, order: 1, date: "17/09/2026" }, transcript: "x", slides: ["L1.pdf"], priorLog: null,
  });
  assert.match(text, /^CONTEXT week#1,1 17\/09\/2026/);
  assert.match(text, /first lecture of the course/);
  assert.match(text, /Write the notes in Italian/);
});

test("a fence or a preamble around the file is removed", () => {
  const body = "# === week#1,1 17/09/2026 ===\n\nx";
  assert.equal(cleanOutput("```markdown\n" + body + "\n```").markdown, body + "\n");
  assert.equal(cleanOutput("Sure!\n\n" + body).markdown, body + "\n");
  assert.equal(cleanOutput(body).trimmed, false);
});
