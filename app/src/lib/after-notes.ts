// What happens once a lecture's notes are in: save them, suggest deadlines, make flashcards, re-plan.
// Plain module: the connector and the import script call it.

import type { Db } from "./db.ts";
import { lectureTitle, parseNotes } from "./notes.ts";
import { findDeadlines } from "./deadlines.ts";
import { cardsFromNotes } from "./cards.ts";
import { rebuildPlan } from "./plan.ts";

type Row = { id: number; user_id: string; course_id: number; week: number; ord: number; date: string; notes_md?: string | null };

/** Lectures waiting for the student's Claude, together with writer = 'own'. */
export const WAITING = "state.eq.waiting_for_notes,and(state.eq.ready,rewrite.is.true)";

export const lectureRef = (code: string, week: number, ord: number) => `${code} W${week} L${ord}`;

/** Written by the student's Claude (the model it says it is), and only while the lecture still waits for it; null when it doesn't. */
export async function notesReady(db: Db, l: Row, code: string, markdown: string, writtenBy: string) {
  const title = lectureTitle(parseNotes(markdown));
  const { data: saved, error } = await db.from("lectures").update({
    state: "ready", notes_md: markdown, notes_original: null, rewrite: false, writer: "own", written_by: writtenBy, title, progress: null, message: "", errors: [], updated_at: new Date().toISOString(),
  }).eq("id", l.id).eq("user_id", l.user_id).eq("writer", "own").or(WAITING).select("id");
  if (error) throw new Error(error.message);
  if (!saved.length) return null;

  const found = findDeadlines(markdown, l.date);
  if (found.length) {
    await db.from("deadlines").upsert(
      found.map((d) => ({ user_id: l.user_id, course_id: l.course_id, lecture_id: l.id, title: d.title, date: d.date, time: d.time, source_text: d.source })),
      { onConflict: "user_id,lecture_id,date,title", ignoreDuplicates: true },
    );
  }
  const ref = lectureRef(code, l.week, l.ord);
  const cards = cardsFromNotes(markdown, ref);
  // New notes for the same lecture: cards from the old ones go, unless they were already studied.
  if (l.notes_md) await db.from("flashcards").delete().eq("lecture_id", l.id).eq("source", "notes").eq("reps", 0);
  if (cards.length) {
    await db.from("flashcards").upsert(
      cards.map((c) => ({ user_id: l.user_id, course_id: l.course_id, lecture_id: l.id, front: c.front, back: c.back, ref: c.ref, source: "notes" })),
      { onConflict: "lecture_id,front", ignoreDuplicates: true },
    );
  }
  await rebuildPlan(db, l.user_id);
  return { deadlines: found.length, cards: cards.length };
}
