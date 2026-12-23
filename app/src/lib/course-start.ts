// Weeks count from a course's first lecture, so moving that date renumbers every lecture. The database
// does it in one go (move_course_start): the lectures, the first and last line of their notes, and the
// "SIG W3 L1" places in flashcards, questions and practice.
import { rmSync } from "node:fs";
import { courseWorkDir } from "./cleanup.ts";
import type { Client } from "./plan.ts";

/** False when a lecture is earlier than the new date: nothing changes then. */
export async function moveCourseStart(db: Client, userId: string, course: { id: number; code: string }, start: string): Promise<boolean> {
  const { data: moved, error } = await db.rpc("move_course_start", { p_user: userId, p_course: course.id, p_start: start });
  if (error?.message.includes("lecture_before_start")) return false;
  if (error) throw new Error(error.message);
  // Working copies are named after the week. They are made again from the database when needed.
  const dir = moved ? courseWorkDir(userId, course.code) : null;
  if (dir) rmSync(dir, { recursive: true, force: true });
  return true;
}

/** The first day that has a lecture. */
export async function firstLectureDay(db: Client, courseId: number): Promise<string | null> {
  const { data } = await db.from("lectures").select("date").eq("course_id", courseId).order("date").limit(1).maybeSingle();
  return data?.date ?? null;
}
