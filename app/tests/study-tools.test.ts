import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTerms, mergeTerms } from "../src/lib/glossary-terms.ts";
import { cleanSteps, firstWrong } from "../src/lib/photo.ts";
import { levelOf, readiness, topicsOf, type CardFact, type Mark } from "../src/lib/readiness.ts";
import { cleanSessionSteps, orderCards, orderQuestions, planSession } from "../src/lib/session.ts";
import { sayNotes, sayTex } from "../src/lib/speech.ts";

const now = new Date("2026-12-22T12:00:00Z"), ago = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
const card = (lecture: number, gap: number | null): CardFact => gap === null ? { lecture, reps: 0, state: 0, due: ago(1), last_review: null } : { lecture, reps: 3, state: 2, last_review: ago(1), due: ago(1 - gap) };
const mark = (key: string, lecture: number | null, score: number, d = 1): Mark => ({ key, lecture, score, at: ago(d) });
const topic = (name: string, lectures: number[], papers = 0) => ({ name, lectures, papers });

test("levels: strong needs two marked answers, cards alone never reach it", () => {
  assert.equal(levelOf(null, 0, 0, 0), "none");
  assert.equal(levelOf(null, 0, 10, 10), "fair");
  assert.equal(levelOf(null, 0, 10, 3), "weak");
  assert.equal(levelOf(95, 1, 0, 0), "fair");
  assert.equal(levelOf(80, 2, 0, 0), "strong");
  assert.equal(levelOf(59, 4, 9, 9), "weak");
});

test("readiness: the latest mark of a question counts, weak topics first, most asked first", () => {
  const got = readiness([topic("A", [1]), topic("B", [2], 1), topic("C", [3], 3), topic("D", [4])],
    [mark("q1", 1, 20, 9), mark("q1", 1, 90, 1), mark("q2", 1, 85), mark("q3", 4, 30), mark("q4", null, 10)], [card(2, null), card(4, 20)], now);
  assert.deepEqual(got.map((t) => [t.name, t.level]), [["D", "weak"], ["C", "none"], ["B", "none"], ["A", "strong"]]);
  assert.equal(got[3].average, 88); // 90 and 85, not the old 20
  assert.deepEqual([got[2].cards, got[2].cardsSeen], [1, 0]);
});

test("topics: past exams first, then lectures none of them covers; unknown lectures dropped", () => {
  const got = topicsOf([{ name: "Slip", papers: [1, 2], lectures: [{ id: 1 }, { id: 99 }] }], [{ id: 1, title: "One" }, { id: 2, title: "Two" }]);
  assert.deepEqual(got, [topic("Slip", [1], 2), topic("Two", [2])]);
});

test("a session never runs over its time and always has something when there is something", () => {
  const many = Array.from({ length: 200 }, (_, i) => i + 1);
  for (const m of [10, 25, 45]) for (const cards of [[], [1, 2], many]) for (const read of [null, 5]) for (const questions of [[], [1], [1, 2, 3, 4, 5, 6]]) {
    const plan = planSession(m, { cards, read, questions });
    assert.ok(plan.reduce((a, s) => a + s.min, 0) <= m + 1, JSON.stringify([m, plan]));
    assert.equal(plan.length > 0, cards.length > 0 || read !== null || questions.length > 0);
  }
  assert.deepEqual(planSession(25, { cards: many, read: 5, questions: [7, 8] }).map((s) => s.k), ["cards", "read", "question"]);
  assert.deepEqual(planSession(10, { cards: many, read: 5, questions: [7] }).map((s) => s.k), ["cards"]);
});

test("cards: overdue first, then new ones on the topic; questions: passed ones left out", () => {
  const c = (id: number, reps: number, d: number, lecture: number) => ({ id, reps, due: ago(d), lecture });
  assert.deepEqual(orderCards([c(1, 0, 1, 8), c(2, 2, 1, 8), c(3, 2, 5, 8), c(4, 0, 1, 9), c(5, 2, -3, 9)], new Set([9]), now), [3, 2, 4, 1]);
  const q = (id: number, lecture: number, last: number | null, pack = false) => ({ id, lecture, last, pack });
  assert.deepEqual(orderQuestions([q(1, 8, null), q(2, 8, 70), q(3, 8, 40), q(4, 9, null), q(5, 8, null, true)], new Set([9])), [4, 3, 5, 1]);
});

test("session steps from the database: odd values dropped", () => {
  assert.deepEqual(cleanSessionSteps([{ k: "cards", ids: [1, "x", 2], min: 5 }, { k: "read", lecture: "1" }, { k: "question", id: 4, min: 9e9 }, null, { k: "z" }]),
    [{ k: "cards", ids: [1, 2], min: 5 }, { k: "question", id: 4, min: 120 }]);
  assert.deepEqual(cleanSessionSteps({}), []);
});

test("solution steps: capped, unknown verdicts become unclear, first mistake found", () => {
  const s = cleanSteps([{ what: "a", verdict: "right", note: "" }, { what: "b", verdict: "wrong", note: "sign" }, { what: "c", verdict: "great" }, { what: "" }, 3]);
  assert.deepEqual(s.map((x) => x.verdict), ["right", "wrong", "unclear"]);
  assert.equal(firstWrong(s), 1);
  assert.equal(cleanSteps("x").length, 0);

});

test("formulas in words", () => {
  assert.equal(sayTex("P = \\frac{V^2}{R}", "en"), "P equals V squared over R");
  assert.equal(sayTex("\\eta \\approx 80\\%", "it"), "eta circa 80 per cento");
  assert.equal(sayTex("x^{10} - 1", "en"), "x to the power of 10 minus 1");
  assert.equal(sayTex("17{,}000\\text{ km}", "en"), "17,000 km");
  assert.equal(sayTex("P_{sw} \\le -3", "en"), "P sw is at most minus 3");
  assert.equal(sayTex("\\sqrt{\\frac{a}{b}}", "en"), "square root of a over b");
  assert.equal(sayTex("\\begin{matrix} a & b \\end{matrix}", "en"), null);
});

test("notes as short sentences without markup", () => {
  const md = "- **Slip:** the relative speed, see [here](http://x.y).\n  - It is $s = 1$.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n$$\\begin{matrix}a\\end{matrix}$$\n\n" + "word ".repeat(120);
  const out = sayNotes(md, "en");
  assert.equal(out[0], "Slip: the relative speed, see here.");
  assert.equal(out[1], "It is s equals 1.");
  assert.match(out[2], /table/);
  assert.match(out[3], /formula/);
  assert.ok(out.every((s) => s.length <= 220 && !/[*|$\\]/.test(s)), JSON.stringify(out));
});

test("glossary: one entry per term, every lecture kept, bad rows dropped", () => {
  const t = (en: string, it: string) => ({ en, it, meaning: "m" });
  const got = mergeTerms([{ lecture: 1, terms: [t("Slip", "Scorrimento"), t("Torque", "Coppia")] }, { lecture: 2, terms: [t("slip", "scorrimento")] }], "it");
  assert.deepEqual(got.map((x) => [x.en, x.lectures]), [["Torque", [1]], ["Slip", [1, 2]]]);
  assert.deepEqual(cleanTerms([{ en: "a" }, null, { en: "a", it: "b", meaning: 5 }]), [{ en: "a", it: "b", meaning: "5" }]);
});
