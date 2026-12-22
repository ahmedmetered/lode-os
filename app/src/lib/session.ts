// "Study now": what fits in the minutes a student has. Cards to warm up, then the topic that
// needs it most, then exam questions. Only picks from what is already in Lode, so it is free.
import type { Level } from "./readiness.ts";

export const SESSION_MINUTES = [10, 25, 45] as const;
const CARD_SECONDS = 40, QUESTION_MINUTES = 8;

export type Step =
  | { k: "cards"; ids: number[]; min: number }
  | { k: "read"; lecture: number; min: number; why?: Level }
  | { k: "question"; id: number; min: number };

/** `cards` and `questions` are ids in the order they should be used. */
export function planSession(minutes: number, have: { cards: number[]; read: number | null; questions: number[] }): Step[] {
  const read = have.read !== null && minutes >= 20 ? (minutes >= 40 ? 10 : 5) : 0;
  let asks = minutes >= 40 ? 2 : minutes >= 20 ? 1 : 0;
  // Few cards leave room for more questions.
  const spare = minutes - read - asks * QUESTION_MINUTES - (have.cards.length * CARD_SECONDS) / 60;
  if (spare > 0) asks += Math.floor(spare / QUESTION_MINUTES);
  const questions = have.questions.slice(0, asks);
  const left = minutes - read - questions.length * QUESTION_MINUTES;
  const cards = have.cards.slice(0, Math.max(0, Math.floor((left * 60) / CARD_SECONDS)));
  const out: Step[] = [];
  if (cards.length) out.push({ k: "cards", ids: cards, min: Math.max(1, Math.round((cards.length * CARD_SECONDS) / 60)) });
  if (read) out.push({ k: "read", lecture: have.read!, min: read });
  for (const id of questions) out.push({ k: "question", id, min: QUESTION_MINUTES });
  // Nothing but a lecture to go on: read it, however short the time.
  if (!out.length && have.read !== null) out.push({ k: "read", lecture: have.read, min: minutes });
  return out;
}

/** Steps as they come back from the database (the student's own row, so it could hold anything). */
export function cleanSessionSteps(raw: unknown): Step[] {
  if (!Array.isArray(raw)) return [];
  const n = (v: unknown) => (Number.isSafeInteger(v) ? (v as number) : 0);
  return raw.slice(0, 20).flatMap((x): Step[] => {
    const s = (x ?? {}) as Record<string, unknown>, min = Math.max(1, Math.min(120, n(s.min)));
    if (s.k === "cards" && Array.isArray(s.ids)) return [{ k: "cards", ids: s.ids.map(n).filter(Boolean).slice(0, 200), min }];
    if (s.k === "read" && n(s.lecture)) return [{ k: "read", lecture: n(s.lecture), min, why: (["weak", "none", "fair", "strong"] as Level[]).find((w) => w === s.why) }];
    if (s.k === "question" && n(s.id)) return [{ k: "question", id: n(s.id), min }];
    return [];
  });
}

export interface CardPick { id: number; lecture: number | null; reps: number; due: string }
/** Cards to repeat first (longest overdue first), then new ones: the topic's own, then the rest. */
export function orderCards(cards: CardPick[], focus: Set<number>, now = new Date()): number[] {
  const due = cards.filter((c) => Date.parse(c.due) <= now.getTime());
  const inFocus = (c: CardPick) => (c.lecture !== null && focus.has(c.lecture) ? 0 : 1);
  return [
    ...due.filter((c) => c.reps > 0).sort((a, b) => a.due.localeCompare(b.due)),
    ...due.filter((c) => c.reps === 0).sort((a, b) => inFocus(a) - inFocus(b) || a.id - b.id),
  ].map((c) => c.id);
}

export interface QuestionPick { id: number; lecture: number | null; pack: boolean; last: number | null }
/** New questions on the topic first, then failed ones, then any new one (mock exams before the rest). Passed ones are left out. */
export function orderQuestions(qs: QuestionPick[], focus: Set<number>): number[] {
  const rank = (q: QuestionPick) => (q.last === null ? (q.lecture !== null && focus.has(q.lecture) ? 0 : q.pack ? 2 : 3) : 1);
  return qs.filter((q) => q.last === null || q.last < 60).sort((a, b) => rank(a) - rank(b) || a.id - b.id).map((q) => q.id);
}
