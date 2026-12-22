import { test } from "node:test";
import assert from "node:assert/strict";
import { readAuthorize, redirectTarget } from "../src/lib/claude-auth.ts";
import { MESSAGES } from "../src/lib/messages.ts";
import { plainTranscript } from "../src/lib/transcript.ts";

test("any AI app can ask, and the approval page can name where the access goes", () => {
  for (const [uri, where] of [["https://claude.ai/api/mcp/auth_callback", "claude.ai"], ["https://chatgpt.com/connector_platform_oauth_redirect", "chatgpt.com"], ["https://chatgpt.com/connector/oauth/abc_1", "chatgpt.com"], ["https://callback.mistral.ai/v1/x?y=1", "callback.mistral.ai"],
    ["http://127.0.0.1:51234/callback", "computer"], ["http://localhost:8787/oauth/callback", "computer"], ["cursor://anysphere.cursor-mcp/oauth/callback", "computer"]]) assert.equal(redirectTarget(uri), where, uri);
  // The name shown is the site a browser would really open.
  assert.equal(redirectTarget("https://claude.ai.evil.com/callback"), "claude.ai.evil.com");
});
test("addresses that hide where they go, or aren't a site, are refused", () => {
  for (const bad of ["https://claude.ai@evil.com/callback", "https://claude.ai\\@evil.com/", "https://clаude.ai/callback", "https://evil.com:8443/x", "https://10.0.0.1/x", "https://localhost/x", "https:evil.com", "https:///evil.com", "http://evil.com/callback", "http://localhost.evil.com/callback", "http://localhost:80@evil.com/callback", "http://localhost/callback#x", "javascript:alert(1)", "data:text/html,x", "file:///c:/x", "cursor:alert(1)", "http://127.0.0.1/callback\n", "https://a.com/" + "x".repeat(200), null, 5]) assert.equal(redirectTarget(bad), null, String(bad));
});

test("a sign-in request without PKCE, or for another server, is refused", () => {
  const good: Record<string, string> = { response_type: "code", client_id: "lode-00000000-0000-4000-8000-000000000000", redirect_uri: "https://claude.ai/api/mcp/auth_callback", code_challenge: "A".repeat(43), code_challenge_method: "S256", state: "s", resource: "https://lode.test/api/mcp" };
  const ask = (o: Record<string, string | undefined>) => readAuthorize((k) => ({ ...good, ...o })[k], "https://lode.test");
  assert.ok(!("error" in ask({})));
  for (const o of [{ code_challenge: undefined }, { code_challenge_method: "plain" }, { resource: "https://evil.example/api/mcp" }, { client_id: "x" }, { response_type: "token" }, { redirect_uri: "http://evil.example/" }]) assert.ok("error" in ask(o), JSON.stringify(o));
});

test("subtitle files become plain lines with a time; plain text is left alone", () => {
  assert.equal(plainTranscript("\uFEFFWEBVTT\r\n\r\nNOTE made by x\r\n\r\n1\r\n00:00:05.000 --> 00:00:07.000 align:start\r\n<v Prof. Rossi>Good <b>morning</b>\r\neveryone</v>\r\n\r\n01:02:03.500 --> 01:02:05.000\r\nSlip.\r\n"), "00:05 Prof. Rossi: Good morning everyone\n01:02:03 Slip.");
  assert.equal(plainTranscript("1\n00:01:02,000 --> 00:01:04,000\nCiao\n"), "01:02 Ciao");
  assert.equal(plainTranscript(" 10:30 we start\nx "), "10:30 we start\nx");
});

test("the sentences to paste name the course and what to save, in both languages", () => {
  for (const t of [MESSAGES.en, MESSAGES.it]) {
    assert.match(t.ownClaude.say.lecture("SIG W1 L2", 7), /SIG W1 L2.*7/);
    for (const f of [t.ownClaude.say.questions, t.ownClaude.say.pack, t.ownClaude.say.oral, t.ownClaude.say.glossary, t.ownClaude.say.ask]) assert.match(f("SIG", 3), /SIG.*3/);
    assert.match(t.ownClaude.say.read("Deck.pdf", 12), /Deck\.pdf.*12/);
    assert.match(t.ownClaude.say.section("Intro", "s1", "My report", 5), /Intro.*s1.*My report.*5/);
  }
});

const words = (x: unknown): string[] => (typeof x === "string" ? [x] : typeof x === "function" ? [String(x)] : x && typeof x === "object" ? Object.values(x).flatMap(words) : []);

test("nothing in the interface sells, asks for an account, or says Lode writes the notes", () => {
  const { libretto: _en, ...en } = MESSAGES.en, { libretto: _it, ...it } = MESSAGES.it;
  const bad = /€|\bpa(y|id|yment)\b|\bpag(a|are|ato|amento)\b|\bcredits?\b|\bcredit[oi]\b|sign (in|up|out)|\baccedi\b|registrati\b|Lode (writes|transcribes|scrive|trascrive)|pricing|prezz[oi]/i;
  assert.deepEqual(words([en, it]).filter((x) => bad.test(x)), []);
});

test("one name per thing", () => {
  const bad = /pian[oi] di studio|sched[ae] di ricerca|temi passati|\bdocente\b|past papers|Lode's version|Lode wrote|scritti da Lode|corrette da Lode/i;
  assert.deepEqual(words(MESSAGES).filter((x) => bad.test(x)), []);
});

test("English and Italian have the same texts", () => {
  const keys = (x: unknown, p = ""): string[] => (x && typeof x === "object" ? Object.entries(x).flatMap(([k, v]) => keys(v, `${p}.${k}`)) : [p]);
  assert.deepEqual(keys(MESSAGES.en).sort(), keys(MESSAGES.it).sort());
});
