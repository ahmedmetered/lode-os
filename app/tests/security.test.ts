// What keeps other web pages, odd file names and oversized files out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";

const data = mkdtempSync(path.join(os.tmpdir(), "lode-test-"));
process.env.LODE_DATA = data;
const files = await import("../src/lib/files.ts");
const { knownHost, sameOrigin } = await import("../src/lib/same-origin.ts");
const { everyRow } = await import("../src/lib/paging.ts");
const { sectionProblem } = await import("../src/lib/notes.ts");

test.after(() => rmSync(data, { recursive: true, force: true }));

const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222", U = "33333333-3333-3333-3333-333333333333";

test("a file key can't climb out of its owner's folder", async () => {
  for (const x of [A, B]) {
    mkdirSync(path.join(files.FILES_DIR, x, U), { recursive: true });
    writeFileSync(path.join(files.FILES_DIR, x, U, "l.mp3"), "x");
  }
  for (const bad of [`${A}/${U}/..`, `${A}/${U}/.`, `${A}/../${B}`, `${A}/${U}/../../${B}/${U}/l.mp3`, `${A}/${U}/a\\..\\b`]) {
    assert.equal(files.validKey(bad), false, bad);
    assert.equal(await files.ownsKey(A, bad), false, bad);
    await files.deleteFile(bad);
  }
  assert.ok(existsSync(path.join(files.FILES_DIR, B, U, "l.mp3")));
  assert.equal(await files.ownsKey(A, `${B}/${U}/l.mp3`), false);
  assert.equal(await files.ownsKey(A, `${A}/${U}/l.mp3`), true);
  assert.equal(files.safeName(".."), "_");
});

test("a PDF over the limit is refused while it streams, and nothing is left behind", async () => {
  const chunk = Buffer.alloc(1024 * 1024);
  const big = Readable.from((function* () { for (let i = 0; i < 26; i++) yield chunk; })());
  await assert.rejects(files.saveStream(U, "slides.pdf", big), files.TooBig);
  const left: string[] = [];
  for await (const f of files.storedFiles(U)) left.push(f.key);
  assert.deepEqual(left, []);
});

test("writes from another site are refused", () => {
  const h = (origin?: string) => new Headers({ host: "lode.app", ...(origin ? { origin } : {}) });
  assert.equal(sameOrigin(h("https://lode.app")), true);
  for (const o of [undefined, "null", "https://evil.example", "https://lode.app.evil.example"]) assert.equal(sameOrigin(h(o)), false);
});

test("Lode answers only under its own address", () => {
  for (const h of ["localhost:3400", "127.0.0.1:3400", "[::1]:3400", "localhost"]) assert.equal(knownHost(h), true, h);
  for (const h of [null, "", "evil.example", "localhost.evil.example:3400", "127.0.0.1.evil.example", "192.168.1.5:3400"]) assert.equal(knownHost(h), false, String(h));
  process.env.SITE_URL = "https://lode.home.example";
  assert.equal(knownHost("lode.home.example"), true);
  assert.equal(knownHost("home.example"), false);
  delete process.env.SITE_URL;
});

test("reads that must be complete go past the database's 1,000-row limit", async () => {
  const all = Array.from({ length: 2500 }, (_, i) => i);
  const rows = await everyRow(async (a, b) => ({ data: all.slice(a, Math.min(b + 1, a + 1000)), error: null }));
  assert.equal(rows.length, 2500);
  await assert.rejects(everyRow(async () => ({ data: null, error: { message: "down" } })), /down/);
});

test("an edited section can't start another lecture in the course guide", () => {
  assert.equal(sectionProblem("text\n# === week#1,1 14/09/2026 ===\nmore"), "heading");
  assert.equal(sectionProblem("plain text, week#1 mentioned"), null);
});

test("a request's JSON is only read up to its limit, without trusting content-length", async () => {
  const { readJson } = await import("../src/lib/read-json.ts");
  const post = (body: string) => new Request("http://x/", { method: "POST", duplex: "half", body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(body)); c.close(); } }) } as RequestInit);
  assert.deepEqual(await readJson(post('{"a":"è"}'), 100), { a: "è" });
  assert.equal(await readJson(post(JSON.stringify("x".repeat(200))), 100), "too_big");
  for (const bad of ["", "{", "5"]) assert.equal(await readJson(post(bad), 100), null);
});

test("an open section notices when it was changed somewhere else", async () => {
  const { sectionVersion } = await import("../src/lib/section-version.ts");
  const s = { heading: "A", body: "text", notes: "" };
  assert.equal(sectionVersion(s), sectionVersion({ ...s }));
  for (const o of [{ ...s, body: "texT" }, { ...s, notes: "n" }, { heading: "At", body: "ext", notes: "" }]) assert.notEqual(sectionVersion(o), sectionVersion(s));
});
