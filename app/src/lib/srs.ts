// Spaced repetition with ts-fsrs (FSRS). The scheduler's card is stored whole in flashcards.fsrs;
// `due` is copied out so the database can find what's due.
import { DefaultScheduler, Rating } from "ts-fsrs";

type Scheduler = Awaited<ReturnType<typeof DefaultScheduler>>;
// The scheduler validates the card at runtime; its static type is a union over FSRS model versions.
type FsrsCard = Parameters<Scheduler["review"]>[0]["card"];
let scheduler: Promise<Scheduler> | null = null;
const get = () => (scheduler ??= DefaultScheduler());

export const GRADES = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const;
export type Grade = (typeof GRADES)[number];

/** The stored JSON back into a scheduler card (dates come back as strings). */
async function revive(json: unknown, now: Date): Promise<FsrsCard> {
  const s = await get();
  if (!json || typeof json !== "object") return s.newCard({ now }) as FsrsCard;
  const c = json as Record<string, unknown>;
  return { ...c, dueAt: new Date(String(c.dueAt)), lastReviewAt: c.lastReviewAt ? new Date(String(c.lastReviewAt)) : null } as FsrsCard;
}

export async function review(json: unknown, grade: Grade, now = new Date()) {
  const s = await get();
  const { card } = s.review({ card: (await revive(json, now)) as never, grade, now });
  return {
    fsrs: JSON.parse(JSON.stringify(card)),
    due: card.dueAt.toISOString(),
    reps: card.reps, lapses: card.lapses, state: card.state,
    last_review: now.toISOString(),
  };
}

/** When each grade would bring the card back, for the buttons ("10 min", "4 d"). */
export async function nextDue(json: unknown, now = new Date()): Promise<Record<number, Date>> {
  const s = await get();
  const out: Record<number, Date> = {};
  for (const x of s.preview({ card: (await revive(json, now)) as never, now })) out[x.grade] = x.card.dueAt;
  return out;
}

export function intervalLabel(from: Date, to: Date, locale: string): string {
  const min = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60000));
  const rtf = (n: number, unit: Intl.RelativeTimeFormatUnit) =>
    new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short" }).format(n);
  if (min < 60) return rtf(min, "minute");
  if (min < 60 * 24) return rtf(Math.round(min / 60), "hour");
  if (min < 60 * 24 * 30) return rtf(Math.round(min / 1440), "day");
  if (min < 60 * 24 * 365) return rtf(Math.round(min / 43200), "month");
  return rtf(Math.round(min / 525600 * 10) / 10, "year");
}
