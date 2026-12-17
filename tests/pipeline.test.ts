import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { addLecture, initCourse } from "../src/pipeline/pipeline.ts";
import { buildUserText, cleanOutput } from "../src/pipeline/notes.ts";
import { lecture } from "./helpers.ts";

/** A stand-in for the Anthropic client: returns the given replies in turn and records requests. */
function fakeClient(replies: string[]) {
  const requests: any[] = [];
  const client = {
    beta: {
      messages: {
        stream(params: any) {
          requests.push(params);
          const text = replies[requests.length - 1];
          return {
            finalMessage: async () => ({
              model: params.model,
              stop_reason: "end_turn",
              content: [{ type: "text", text }],
              usage: { input_tokens: 100_000, output_tokens: 15_000 },
            }),
          };
        },
      },
    },
  } as unknown as Anthropic;
  return { client, requests };
}

async function course() {
  const dir = mkdtempSync(join(tmpdir(), "course-"));
  await initCourse(dir, { code: "SIG", title: "Signals and Systems", language: "English", start: "17/09/2026" });
  const tr = join(dir, "t.txt");
  writeFileSync(tr, "[00:00:01] Speaker A: Today we talk about batteries.");
  return { dir, tr };
}

test("a lecture is written, checked, saved and merged; a bad first attempt is retried", async () => {
  const { dir, tr } = await course();
  const T = { week: 13, order: 1, date: "10/12/2026" };
  const { client, requests } = fakeClient(["Here you go!\n" + lecture(T).split("## 6.")[0], lecture(T)]);
  const deck = join(dir, "L13 batteries.pdf");
  writeFileSync(deck, "%PDF-1.4 test");
  const run = await addLecture({ courseDir: dir, transcriptFile: tr, slides: [deck], date: "10/12/2026", client });

  assert.equal(run.state, "ready");
  assert.equal(run.attempts, 2);
  assert.deepEqual(run.tag, T);
  // the retry tells Claude what failed
  assert.match(requests[1].messages[0].content.at(-1).text, /failed these automatic checks/);
  assert.equal(requests[0].system.includes("CONTEXT_RULES"), true);
  // slides go in as a PDF document before the instructions
  const first = requests[0].messages[0].content;
  assert.equal(first[0].type, "document");
  assert.equal(first[0].title, "L13 batteries.pdf");
  assert.equal(first[0].source.media_type, "application/pdf");
  assert.equal(first.at(-1).type, "text");
  assert.ok(existsSync(join(dir, "lectures", "SIG_w13_1.md")));
  assert.match(readFileSync(join(dir, "SIG_context.md"), "utf8"), /^# === week#13,1 10\/12\/2026 ===/);
  assert.match(readFileSync(join(dir, "SIG_non_scientific_context.md"), "utf8"), /across \*\*1 lecture\(s\)\*\*/);
  // two Opus 5.5 calls at 100k in / 15k out = 2 × (0.40 + 0.30)
  assert.equal(run.claudeUsd.toFixed(2), "1.40");
  const ledger = readFileSync(join(dir, "costs.jsonl"), "utf8").trim().split("\n");
  assert.equal(JSON.parse(ledger[0]).state, "ready");
});

test("the next lecture gets the light log of the earlier ones, and its order in the week", async () => {
  const { dir, tr } = await course();
  const A = { week: 13, order: 1, date: "10/12/2026" };
  const B = { week: 13, order: 2, date: "11/12/2026" };
  await addLecture({ courseDir: dir, transcriptFile: tr, slides: [], date: A.date, client: fakeClient([lecture(A)]).client });
  const second = fakeClient([lecture(B)]);
  const run = await addLecture({ courseDir: dir, transcriptFile: tr, slides: [], date: B.date, client: second.client });
  assert.deepEqual(run.tag, B);
  const prompt = second.requests[0].messages[0].content.at(-1).text as string;
  assert.match(prompt, /<prior_context>[\s\S]*week#13,1 10\/12\/2026/);
  assert.doesNotMatch(prompt, /SECRET-DEEP-DIVE/);
});

test("notes that fail twice are kept aside for review, not added to the course", async () => {
  const { dir, tr } = await course();
  const T = { week: 13, order: 1, date: "10/12/2026" };
  const cut = lecture(T).split("## 6.")[0];
  const run = await addLecture({ courseDir: dir, transcriptFile: tr, slides: [], date: T.date, client: fakeClient([cut, cut]).client });
  assert.equal(run.state, "needs_review");
  assert.equal(existsSync(join(dir, "lectures", "SIG_w13_1.md")), false);
  assert.ok(existsSync(join(dir, "work", "w13_1", "notes.attempt2.md")));
});

test("the instructions name the lecture, the notes language and the first-lecture case", () => {
  const text = buildUserText({
    rules: "", courseCode: "SIG", courseTitle: "SIG", language: "Italian",
    tag: { week: 1, order: 1, date: "17/09/2026" }, transcript: "x", slides: [{ name: "L1.pdf", data: Buffer.from("") }], priorLog: null,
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

import { deliverNotes } from "../src/pipeline/pipeline.ts";

test("claude-code mode leaves a request, waits, and takes the notes back", async () => {
  const { dir, tr } = await course();
  const T = { week: 13, order: 1, date: "10/12/2026" };
  const run = await addLecture({ courseDir: dir, transcriptFile: tr, slides: [], date: T.date, notesBy: "claude-code" });
  assert.equal(run.state, "waiting_for_notes");
  const user = readFileSync(join(run.requestDir!, "user.md"), "utf8");
  assert.match(user, /^CONTEXT week#13,1 10\/12\/2026/);
  assert.match(readFileSync(join(run.requestDir!, "system.md"), "utf8"), /CONTEXT_RULES/);

  const bad = await deliverNotes(dir, T, lecture(T).split("## 6.")[0]);
  assert.equal(bad.state, "needs_review");
  const good = await deliverNotes(dir, T, "```markdown\n" + lecture(T) + "```");
  assert.equal(good.state, "ready");
  assert.equal(good.attempts, 2);
  assert.ok(existsSync(join(dir, "SIG_context.md")));
});
