"use server";
// Server actions for the study features (deadlines, what you missed, flashcards, libretto, …).
import { TIMEZONE } from "./dates";
import { revalidatePath } from "next/cache";
import { database, STUDENT } from "./db.ts";
import { randomBytes } from "node:crypto";
import { parseIcs, weeklyLessons, guessCourse, type WeeklyLesson } from "./ics.ts";
import { removeCourseFile, removePastPaper } from "./cleanup.ts";
import { ownsKey } from "./files.ts";
import { getT } from "./i18n.ts";
import { redirect } from "next/navigation";
import { course as getCourse } from "./data.ts";
import { courseProgress } from "./progress.ts";
import { SESSION_MINUTES, orderCards, orderQuestions, planSession } from "./session.ts";
import type { Json } from "./database.types.ts";
import type { FormState } from "./form-state.ts";

const id = (f: FormData, k = "id") => Number(f.get(k));

/** A change that didn't reach the database shows the error page instead of looking done. */
function saved({ error }: { error: { message: string } | null }) {
  if (error) throw new Error(error.message);
}

/** Accept or dismiss a date found in the notes. Accepted ones go to the calendar and its feed. */
export async function setDeadline(f: FormData) {
  const status = f.get("status") === "accepted" ? "accepted" : "dismissed";
  saved(await database().from("deadlines").update({ status }).eq("id", id(f)));
  revalidatePath("/", "layout");
}

/** Marks a lecture's first study pass done (what you missed). */
export async function markStudied(f: FormData) {
  saved(await database().from("study_tasks").update({ done: true }).eq("lecture_id", id(f)).eq("kind", "first_pass"));
  revalidatePath("/", "layout");
}

/** Deletes one PDF of the course's material. */
export async function deleteCourseFile(f: FormData) {
  const userId = STUDENT;
  await removeCourseFile(database(), userId, id(f));
  revalidatePath("/courses", "layout");
}

/** Deletes one past paper. */
export async function deletePastPaper(f: FormData) {
  const userId = STUDENT;
  await removePastPaper(database(), userId, id(f));
  revalidatePath("/courses", "layout");
}

// ------------------------------------------------------------------ calendar sync

export type IcsState = { lessons?: (WeeklyLesson & { courseId: number | null })[]; error?: string; imported?: number };

/** Reads an uploaded timetable and proposes weekly slots, each with a guessed course. */
export async function readIcs(_prev: IcsState, f: FormData): Promise<IcsState> {
  const { t } = await getT();
  const file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: t.ics.bad };
  if (file.size > 5_000_000) return { error: t.ics.bad };
  let lessons: WeeklyLesson[];
  try {
    lessons = weeklyLessons(parseIcs(await file.text(), TIMEZONE));
  } catch {
    return { error: t.ics.bad };
  }
  if (!lessons.length) return { error: t.ics.empty };
  const { data: cs } = await database().from("courses").select("id, code, title");
  return { lessons: lessons.slice(0, 60).map((l) => ({ ...l, courseId: guessCourse(l.summary, cs ?? [])?.id ?? null })) };
}

/** Adds the chosen lessons as slots (skipping ones already in the timetable). */
export async function importSlots(_prev: IcsState, f: FormData): Promise<IcsState> {
  const sb = database();
  const { data: existing } = await sb.from("slots").select("course_id, weekday, start");
  const have = new Set((existing ?? []).map((s) => `${s.course_id}|${s.weekday}|${s.start}`));
  const rows = [];
  for (let i = 0; i < 60; i++) {
    const course = Number(f.get(`course_${i}`));
    if (!course) continue;
    const weekday = Number(f.get(`weekday_${i}`)), start = String(f.get(`start_${i}`)), end = String(f.get(`end_${i}`));
    if (!(weekday >= 1 && weekday <= 7) || !/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end) || end <= start) continue;
    const key = `${course}|${weekday}|${start}`;
    if (have.has(key)) continue;
    have.add(key);
    rows.push({ course_id: course, weekday, start, end, room: String(f.get(`room_${i}`) ?? "").slice(0, 80) });
  }
  if (rows.length) {
    const { error } = await sb.from("slots").insert(rows);
    if (error) return { error: error.message };
  }
  revalidatePath("/", "layout");
  return { imported: rows.length };
}

/** Replaces the calendar feed address; the old one stops working at once. */
export async function newCalendarToken() {
  const userId = STUDENT;
  await database().from("profiles").update({ calendar_token: randomBytes(18).toString("hex") }).eq("id", userId);
  revalidatePath("/settings");
}

// ------------------------------------------------------------------ flashcards

export async function reviewCard(f: FormData) {
  const { review, GRADES } = await import("./srs.ts");
  const grade = Number(f.get("grade"));
  if (!GRADES.includes(grade as never)) return;
  const sb = database();
  const { data: c, error } = await sb.from("flashcards").select("id, fsrs").eq("id", id(f)).single();
  if (error) throw new Error(error.message);
  const saved = await sb.from("flashcards").update(await review(c.fsrs, grade as (typeof GRADES)[number])).eq("id", c.id);
  if (saved.error) throw new Error(saved.error.message);
  revalidatePath("/flashcards");
  revalidatePath("/study/[id]", "page");
}

export async function suspendCard(f: FormData) {
  saved(await database().from("flashcards").update({ suspended: true }).eq("id", id(f)));
  revalidatePath("/flashcards");
  revalidatePath("/study/[id]", "page");
}

// ------------------------------------------------------------------ study now

/** Picks what fits in the time from what the student already has, and starts the session. Free. */
export async function startSession(f: FormData) {
  const minutes = SESSION_MINUTES.find((m) => m === Number(f.get("minutes"))) ?? 25;
  const c = await getCourse(id(f, "course"));
  if (!c) redirect("/study");
  const p = await courseProgress(c);
  // The first topic with a lecture to read; topics come with the ones that need work first.
  const topic = p.topics.find((x) => x.lectures.length), focus = new Set(topic?.lectures ?? []);
  const plan = planSession(minutes, {
    cards: orderCards(p.cards, focus),
    read: topic?.lectures[0] ?? null,
    questions: orderQuestions(p.questions, focus),
  }).map((s) => (s.k === "read" && topic ? { ...s, why: topic.level } : s));
  if (!plan.length) redirect(`/study?course=${c.id}&empty=1`);
  const { data, error } = await database().from("study_sessions").insert({ course_id: c.id, minutes, steps: plan as unknown as NonNullable<Json> }).select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/study/${data.id}`);
}

/** Moves on from step `at`. Pressing twice doesn't skip a step. */
export async function nextStep(f: FormData) {
  const sb = database(), at = id(f, "at");
  const { data: s } = await sb.from("study_sessions").select("id, steps").eq("id", id(f)).maybeSingle();
  if (!s || !Number.isSafeInteger(at) || at < 0) return;
  const done = at + 1 >= (Array.isArray(s.steps) ? s.steps.length : 0);
  const { error } = await sb.from("study_sessions").update({ current: at + 1, ...(done ? { finished_at: new Date().toISOString() } : {}) }).eq("id", s.id).eq("current", at);
  if (error) throw new Error(error.message);
  revalidatePath("/study/[id]", "page");
}

// ------------------------------------------------------------------ libretto

export async function addLibretto(_prev: FormState, f: FormData): Promise<FormState> {
  const name = String(f.get("name") ?? "").trim().slice(0, 120);
  const cfu = Number(String(f.get("cfu")).replace(",", "."));
  const passFail = f.get("pass_fail") === "on";
  const grade = passFail ? null : Number(f.get("grade"));
  if (!name || !(cfu > 0 && cfu <= 60) || (grade !== null && !(Number.isInteger(grade) && grade >= 18 && grade <= 30))) return { error: (await getT()).t.libretto.errFields };
  const date = String(f.get("passed_on") ?? "");
  const { error } = await database().from("libretto").insert({
    name, cfu, grade, lode: grade === 30 && f.get("lode") === "on",
    passed_on: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    course_id: Number(f.get("course")) || null,
  });
  if (error) {
    console.error("libretto not saved:", error.message);
    return { error: (await getT()).t.error.notSaved };
  }
  revalidatePath("/libretto");
  return { ok: true };
}

export async function removeLibretto(f: FormData) {
  saved(await database().from("libretto").delete().eq("id", id(f)));
  revalidatePath("/libretto");
}

// ------------------------------------------------------------------ browser extension

/** A new connection code for the extension; only its hash is stored, so it is shown once. */
export async function newExtensionCode(): Promise<{ code: string }> {
  const userId = STUDENT;
  const { newCode, hashCode } = await import("./extension-auth.ts");
  const code = newCode();
  const { error } = await database().from("profiles").update({ extension_token_hash: hashCode(code) }).eq("id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/settings");
  return { code };
}

/** Saves an uploaded past paper (a PDF already in the file store) for a course. */
export async function addPastPaper(f: FormData): Promise<FormState> {
  const userId = STUDENT;
  const key = String(f.get("key")), name = String(f.get("name")).slice(0, 120);
  const { t } = await getT();
  if (!/\.pdf$/i.test(key) || !(await ownsKey(userId, key))) return { error: t.upload.errType };
  const { error } = await database().from("past_papers").insert({ course_id: Number(f.get("course")), name, file_path: key });
  if (error) {
    console.error("past paper not saved:", error.message);
    return { error: t.error.notSaved };
  }
  revalidatePath(`/courses/${Number(f.get("course"))}/practice`);
  revalidatePath(`/courses/${Number(f.get("course"))}/exam`);
  return { ok: true };
}
