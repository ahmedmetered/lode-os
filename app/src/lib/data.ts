// Queries the pages share.

import "server-only";
import { cache } from "react";
import { database, STUDENT } from "./db.ts";
import type { Tables } from "./database.types.ts";

export type Course = Tables<"courses">;
export type LectureState =
  | "queued" | "downloading" | "transcribing" | "writing" | "waiting_for_notes" | "ready" | "needs_review" | "failed";
export type Lecture = Omit<Tables<"lectures">, "state" | "search"> & { state: LectureState };
/** A lecture without its notes and transcript, for lists. */
export type LectureRow = Omit<Lecture, "notes_md" | "transcript">;
export type Slot = Tables<"slots">;
export type Exam = Tables<"exams">;
export type Deadline = Tables<"deadlines">;
export type Profile = Tables<"profiles">;
export type Task = Tables<"study_tasks"> & { week: number | null; ord: number | null };

export const LECTURE_LIST =
  "id, user_id, course_id, week, ord, date, state, progress, message, slides, errors, created_at, updated_at, title, source, pages, writer, written_by, rewrite";

function rows<T>(r: { data: unknown; error: { message: string } | null }): T[] {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T[];
}
function row<T>(r: { data: unknown; error: { message: string } | null }): T | undefined {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? undefined) as T | undefined;
}

export const profile = cache(async (): Promise<Profile | undefined> => {
  return row<Profile>(await database().from("profiles").select("*").eq("id", STUDENT).maybeSingle());
});

export const courses = cache(async () => rows<Course>(await database().from("courses").select("*").order("code")));
/** The number in a page's address, or 0 (which no row has) when it isn't one. */
const real = (id: number) => (Number.isSafeInteger(id) ? id : 0);
export const course = async (id: number) =>
  row<Course>(await database().from("courses").select("*").eq("id", real(id)).maybeSingle());

export const lectures = async (courseId: number) =>
  rows<LectureRow>(await database().from("lectures").select(LECTURE_LIST).eq("course_id", courseId).order("week").order("ord"));
/** Every lecture of a course with its notes (the course page shows each lecture's topics). */
export const lecturesFull = async (courseId: number) =>
  rows<Lecture>(await database().from("lectures").select("*").eq("course_id", courseId).order("week").order("ord"));
/** All ready lectures of a course with their notes, for pages that read every lecture. */
export const lecturesWithNotes = async (courseId: number) =>
  rows<Lecture>(await database().from("lectures").select("*").eq("course_id", courseId).eq("state", "ready").order("week").order("ord"));
export const allLectures = cache(async () =>
  rows<LectureRow>(await database().from("lectures").select(LECTURE_LIST).order("week").order("ord")));
export const lecture = async (id: number) =>
  row<Lecture>(await database().from("lectures").select("*").eq("id", real(id)).maybeSingle());

type WithCourse = LectureRow & { code: string; color: string };
const withCourse = (r: (LectureRow & { courses: { code: string; color: string } | null })[]): WithCourse[] =>
  r.map(({ courses: c, ...l }) => ({ ...l, code: c?.code ?? "", color: c?.color ?? "#888" }));

export const activeLectures = async () =>
  withCourse(rows(await database().from("lectures").select(`${LECTURE_LIST}, courses(code, color)`).neq("state", "ready").order("updated_at", { ascending: false })));


export const slots = async (courseId?: number) => {
  let q = database().from("slots").select("*");
  if (courseId) q = q.eq("course_id", courseId);
  return rows<Slot>(await q.order("weekday").order("start"));
};

export const exams = cache(async () => rows<Exam>(await database().from("exams").select("*").order("date").order("time")));
export const upcomingExams = async (from: string) => (await exams()).filter((e) => e.date >= from);

const TASK = "*, lectures(week, ord)";
const flat = (r: (Tables<"study_tasks"> & { lectures: { week: number; ord: number } | null })[]): Task[] =>
  r.map(({ lectures: l, ...t }) => ({ ...t, week: l?.week ?? null, ord: l?.ord ?? null }));

export const tasksOn = async (date: string) =>
  flat(rows(await database().from("study_tasks").select(TASK).eq("date", date).order("done").order("course_id").order("id")));
export const tasksBetween = async (from: string, to: string) =>
  flat(rows(await database().from("study_tasks").select(TASK).gte("date", from).lte("date", to).order("date").order("done").order("id")));
export const overdueTasks = async (before: string) =>
  flat(rows(await database().from("study_tasks").select(TASK).lt("date", before).eq("done", false).order("date").order("id")));

export const courseMap = async () => new Map((await courses()).map((c) => [c.id, c]));

/** Lectures whose first study pass is ticked: drawn as filled segments. */
export const studiedLectures = cache(async () =>
  new Set(rows<{ lecture_id: number }>(await database().from("study_tasks").select("lecture_id").eq("kind", "first_pass").eq("done", true).not("lecture_id", "is", null)).map((r) => r.lecture_id)));

/** The next exam per course, from a date on. */
export const nextExamByCourse = async (from: string) => {
  const m = new Map<number, Exam>();
  for (const e of await upcomingExams(from)) if (e.course_id && !m.has(e.course_id)) m.set(e.course_id, e);
  return m;
};

export const deadlines = cache(async () => rows<Deadline>(await database().from("deadlines").select("*").neq("status", "dismissed").order("date")));

/** PDFs brought from the course's own page, by folder. */
export const courseFiles = async (courseId: number) =>
  rows<Pick<Tables<"course_files">, "id" | "name" | "folder" | "file_path" | "created_at">>(await database().from("course_files").select("id, name, folder, file_path, created_at").eq("course_id", courseId).order("folder").order("name"));

/** The professor's announcements, newest first. */
export const announcements = async (courseId: number) =>
  rows<Tables<"announcements">>(await database().from("announcements").select("*").eq("course_id", courseId).order("posted_at", { ascending: false }).limit(200));
