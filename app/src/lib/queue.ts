// Adds a lecture: checks, and its week and order in the course. The text is already there (transcribed
// on this computer, or the student's own transcript), so it only waits for the student's AI app.
// Shared by the page, the browser extension and the transcript link.
import { removeLecture } from "./cleanup.ts";
import { database } from "./db.ts";
import { longDate, parseISO, teachingWeek, toISO } from "./dates.ts";
import { ownsKey } from "./files.ts";
import { MAX_TRANSCRIPT_CHARS } from "./limits.ts";
import type { Messages } from "./messages.ts";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SLIDES = 10;

export interface QueueInput {
  courseId: number; date: string; slides: string[];
  /** What was said, as text. Without it the notes come from the slides alone. */
  transcript?: string; slidesOnly?: boolean;
  /** Where the text comes from: a recording transcribed on the student's computer, or a transcript they had. */
  source?: "recording" | "transcript";
  /** When the day already has a lecture: add this one next to it, or replace that one (its id). */
  sameDay?: "add" | number;
  /** Only check: before a long transcription starts, everything else must be right. */
  check?: boolean;
}
export type QueueResult = { id: number } | { error: string; taken?: boolean };

/** False for days such as 2026-02-31. */
function realDate(iso: string): boolean {
  const d = parseISO(iso);
  return !Number.isNaN(d.getTime()) && toISO(d) === iso;
}

export async function queueFor(userId: string, input: QueueInput, t: Messages): Promise<QueueResult> {
  const db = database();
  const { data: c } = await db.from("courses").select("id, code, start_date").eq("id", input.courseId).eq("user_id", userId).maybeSingle();
  if (!c) return { error: t.upload.errCourse };
  // The input comes from the browser or the extension: check every part of it.
  if (typeof input.date !== "string" || !DATE.test(input.date) || !realDate(input.date)) return { error: t.upload.errDate };
  if (!Array.isArray(input.slides) || input.slides.length > MAX_SLIDES || !input.slides.every((k) => typeof k === "string" && /\.pdf$/i.test(k))) return { error: t.upload.errSlides };
  const slidesOnly = input.slidesOnly === true;
  const text = typeof input.transcript === "string" ? input.transcript.replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim() : null;
  if (slidesOnly && !input.slides.length && !input.check) return { error: t.slidesOnly.errNone };
  if (!slidesOnly && !input.check && (text === null || text.length < 200 || text.length > MAX_TRANSCRIPT_CHARS)) return { error: t.ownClaude.errTranscript };
  if (!(await Promise.all(input.slides.map((k) => ownsKey(userId, k)))).every(Boolean)) return { error: t.upload.errSlidesAgain };
  if (input.date < c.start_date) return { error: t.upload.errBeforeStart(longDate(c.start_date, t.intl)) };

  const week = teachingWeek(input.date, c.start_date);
  const { data: existing, error: unread } = await db.from("lectures").select("id, user_id, week, ord, date, slides, transcript").eq("course_id", c.id).or(`week.eq.${week},date.eq.${input.date}`);
  if (unread) {
    console.error("lecture not added", unread.message);
    return { error: t.upload.errFailed(500) };
  }
  const sameDay = existing.filter((l) => l.date === input.date);
  // The same lecture sent twice (a lost connection, a second press) is one lecture.
  const again = text && sameDay.find((l) => l.transcript === text);
  if (again) return { id: again.id };
  if (sameDay.length && input.sameDay === undefined) return { error: t.upload.errDayTaken, taken: true };
  const same = typeof input.sameDay === "number" ? sameDay.find((l) => l.id === input.sameDay) : undefined;
  if (typeof input.sameDay === "number" && !same) return { error: t.upload.errDayTaken, taken: true };

  if (input.check) return { id: 0 };

  const ord = same?.week === week ? same.ord : Math.max(0, ...existing.filter((l) => l.week === week).map((l) => l.ord)) + 1;
  // Replacing a lecture deletes it, files included (the new one's own files are kept).
  if (same) await removeLecture(db, same, c.code, new Set(input.slides));
  const { data, error } = await db.from("lectures").insert({
    user_id: userId, course_id: c.id, week, ord, date: input.date, state: "waiting_for_notes", slides: input.slides,
    source: slidesOnly ? "slides" : input.source ?? "transcript", transcript: slidesOnly ? null : text, writer: "own", message: "",
  }).select("id").single();
  if (error) {
    console.error("lecture not added", error.message);
    return { error: t.upload.errFailed(500) };
  }
  return { id: data.id };
}
