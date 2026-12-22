// "Am I ready?": what the student has shown they know, topic by topic, from flashcards, marked
// answers and oral exams already in Lode. No AI and no predicted grade: only what was practised.
import { PASS_SCORE } from "./grading.ts";

/** An answer that was marked. `key` is the question: its latest mark counts. */
export interface Mark { key: string; lecture: number | null; score: number; at: string }
export interface CardFact { lecture: number | null; reps: number; state: number; due: string; last_review: string | null }
export interface Topic { name: string; papers: number; lectures: number[] }
export type Level = "weak" | "none" | "fair" | "strong";
export interface TopicState extends Topic { level: Level; marks: number; average: number | null; cardsKnown: number; cardsSeen: number; cards: number }

/** A card is known when the scheduler gives it a week or more, and it isn't late by as much. */
export function cardKnown(c: CardFact, now: Date): boolean {
  if (c.state !== 2 || !c.last_review) return false;
  const due = Date.parse(c.due), gap = due - Date.parse(c.last_review);
  return gap >= 7 * 864e5 && now.getTime() - due < gap;
}

/** The latest mark of each question, newest first. */
export function latestMarks(marks: Mark[]): Mark[] {
  const seen = new Set<string>();
  return [...marks].sort((a, b) => b.at.localeCompare(a.at)).filter((m) => !seen.has(m.key) && seen.add(m.key));
}

const STRONG = 80;

export function levelOf(average: number | null, marks: number, seen: number, known: number): Level {
  if (average !== null) return average < PASS_SCORE ? "weak" : average >= STRONG && marks >= 2 ? "strong" : "fair";
  // Cards alone show memory, not whether an exam question can be answered: never "strong".
  if (seen) return known / seen < 0.4 ? "weak" : "fair";
  return "none";
}

const ORDER: Record<Level, number> = { weak: 0, none: 1, fair: 2, strong: 3 };

/** Every topic with its level, the ones that need work first; among equals, the most asked first. */
export function readiness(topics: Topic[], marks: Mark[], cards: CardFact[], now = new Date()): TopicState[] {
  const latest = latestMarks(marks);
  return topics.map((t) => {
    const mine = new Set(t.lectures);
    const m = latest.filter((x) => x.lecture !== null && mine.has(x.lecture)).slice(0, 6);
    const c = cards.filter((x) => x.lecture !== null && mine.has(x.lecture)), seen = c.filter((x) => x.reps > 0);
    const known = seen.filter((x) => cardKnown(x, now)).length;
    const average = m.length ? Math.round(m.reduce((a, x) => a + x.score, 0) / m.length) : null;
    return { ...t, level: levelOf(average, m.length, seen.length, known), marks: m.length, average, cardsKnown: known, cardsSeen: seen.length, cards: c.length };
  }).sort((a, b) => ORDER[a.level] - ORDER[b.level] || b.papers - a.papers);
}

/** Topics of the past exams first; then each lecture none of them covers, as a topic of its own. */
export function topicsOf(pack: { name: string; papers: unknown[]; lectures: { id: number }[] }[], lectures: { id: number; title: string }[]): Topic[] {
  const ids = new Set(lectures.map((l) => l.id)), covered = new Set<number>();
  const asked = pack.map((p) => {
    const mine = p.lectures.map((l) => Number(l.id)).filter((id) => ids.has(id));
    mine.forEach((id) => covered.add(id));
    return { name: p.name, papers: p.papers.length, lectures: mine };
  });
  return [...asked, ...lectures.filter((l) => !covered.has(l.id)).map((l) => ({ name: l.title, papers: 0, lectures: [l.id] }))];
}
