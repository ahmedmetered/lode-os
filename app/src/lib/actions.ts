"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { database, STUDENT } from "./db.ts";
import { course as getCourse, lecture as getLecture } from "./data.ts";
import { rebuildPlan } from "./plan.ts";
import { LINE_COLORS } from "./lines.ts";
import { getT } from "./i18n.ts";
import { isLocale } from "./messages.ts";
import type { Profile } from "./data.ts";
import type { FormState } from "./form-state.ts";
import { firstLectureDay, moveCourseStart } from "./course-start.ts";
import { lectureTitle, parseNotes, replaceSection, sectionProblem } from "./notes.ts";
import { removeCourse, removeLecture } from "./cleanup.ts";
import { queueFor, type QueueInput, type QueueResult } from "./queue.ts";
import { isTheme } from "./theme.ts";
import { longDate, todayISO } from "./dates.ts";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const dateOrNull = (f: FormData, k: string) => (DATE.test(str(f, k)) ? str(f, k) : null);

function ok<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** What the form says when the database refuses, without its own wording. */
async function refused(e: { message: string }): Promise<FormState> {
  console.error("not saved:", e.message);
  return { error: (await getT()).t.error.notSaved };
}

async function replan() {
  const userId = STUDENT;
  await rebuildPlan(database(), userId);
}

export async function createCourse(_prev: FormState, f: FormData): Promise<FormState> {
  const code = str(f, "code").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);
  const title = str(f, "title").slice(0, 200);
  const start = dateOrNull(f, "start_date");
  const { t } = await getT();
  if (!code || !title || !start) return { error: t.courses.errRequired };
  const sb = database();
  const { count } = await sb.from("courses").select("id", { count: "exact", head: true });
  const { data, error } = await sb.from("courses").insert({
    code, title, start_date: start,
    professor: str(f, "professor"),
    language: str(f, "language") || "English",
    spoken_language: str(f, "spoken_language") || null,
    end_date: dateOrNull(f, "end_date"),
    cfu: Number(str(f, "cfu")) || null,
    color: LINE_COLORS[(count ?? 0) % LINE_COLORS.length],
  }).select("id").single();
  if (error) return error.code === "23505" ? { error: t.courses.errCodeTaken } : refused(error);
  revalidatePath("/", "layout");
  redirect(`/courses/${data.id}`);
}

export async function updateCourse(_prev: FormState, f: FormData): Promise<FormState> {
  const id = Number(f.get("id"));
  const c = await getCourse(id);
  const { t } = await getT();
  if (!c) return { error: t.upload.errCourse };
  const start = dateOrNull(f, "start_date") ?? c.start_date, end = dateOrNull(f, "end_date");
  if (end && end < start) return { error: t.courses.errEnd };
  if (start !== c.start_date) {
    const db = database();
    if (!(await moveCourseStart(db, c.user_id, c, start))) return { error: t.courses.errStartLate(longDate((await firstLectureDay(db, c.id)) ?? start, t.intl)) };
  }
  const picked = str(f, "color");
  const { error } = await database().from("courses").update({
    title: str(f, "title").slice(0, 200) || c.title,
    professor: str(f, "professor"),
    language: str(f, "language") || c.language,
    spoken_language: str(f, "spoken_language") || null,
    end_date: end,
    color: picked && (LINE_COLORS as readonly string[]).includes(picked) ? picked : c.color,
  }).eq("id", id);
  if (error) return refused(error);
  if (start !== c.start_date) await replan();
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function addSlot(_prev: FormState, f: FormData): Promise<FormState> {
  const courseId = Number(f.get("course_id"));
  const weekday = Number(f.get("weekday"));
  const start = str(f, "start"), end = str(f, "end");
  if (!courseId || !weekday || !start || !end || end <= start) return { error: (await getT()).t.course.errSlot };
  const { error } = await database().from("slots").insert({ course_id: courseId, weekday, start, end, room: str(f, "room") });
  if (error) return refused(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteSlot(f: FormData) {
  ok(await database().from("slots").delete().eq("id", Number(f.get("id"))));
  revalidatePath("/", "layout");
}

export async function addExam(_prev: FormState, f: FormData): Promise<FormState> {
  const { t } = await getT();
  const date = dateOrNull(f, "date");
  if (!date) return { error: t.exams.errDate };
  const courseId = Number(f.get("course_id")) || null;
  const c = courseId ? await getCourse(courseId) : undefined;
  const kind = ["written", "oral", "project", "other"].includes(str(f, "kind")) ? str(f, "kind") : "written";
  const { error } = await database().from("exams").insert({
    course_id: courseId, title: str(f, "title") || t.exams.defaultTitle(c?.code), date,
    time: str(f, "time"), kind, room: str(f, "room"), notes: str(f, "notes"),
    registration_opens: dateOrNull(f, "registration_opens"),
    registration_closes: dateOrNull(f, "registration_closes"),
  });
  if (error) return refused(error);
  await replan();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** The student says whether they are enrolled in an exam. */
export async function setEnrolled(f: FormData) {
  ok(await database().from("exams").update({ enrolled: f.get("enrolled") === "1", enrolled_checked: todayISO() }).eq("id", Number(f.get("id"))));
  revalidatePath("/", "layout");
}

export async function deleteExam(f: FormData) {
  ok(await database().from("exams").delete().eq("id", Number(f.get("id"))));
  await replan();
  revalidatePath("/", "layout");
}

/** Adds a lecture: its text, and slides already streamed to /api/upload. */
export async function queueLecture(input: QueueInput): Promise<QueueResult> {
  const userId = STUDENT;
  const { t } = await getT();
  const r = await queueFor(userId, input, t);
  if ("id" in r) revalidatePath("/", "layout");
  return r;
}

export async function toggleTask(f: FormData) {
  const sb = database();
  const id = Number(f.get("id"));
  const { data } = await sb.from("study_tasks").select("done").eq("id", id).single();
  if (data) ok(await sb.from("study_tasks").update({ done: !data.done }).eq("id", id));
  revalidatePath("/", "layout");
}

export async function saveSettings(f: FormData) {
  const userId = STUDENT;
  const days = f.getAll("study_days").map(String).filter((d) => /^[1-7]$/.test(d));
  const patch: Partial<Profile> = {};
  const minutes = Number(str(f, "daily_minutes"));
  if (minutes >= 15 && minutes <= 720) patch.daily_minutes = minutes;
  if (days.length) patch.study_days = days.join(",");
  const scale = Number(str(f, "graduation_scale"));
  if ([110, 100].includes(scale)) patch.graduation_scale = scale;
  ok(await database().from("profiles").update(patch).eq("id", userId));
  if ("daily_minutes" in patch || "study_days" in patch) await replan();
  revalidatePath("/", "layout");
}

export async function rebuildPlanAction() {
  await replan();
  revalidatePath("/", "layout");
}

export async function setTheme(f: FormData) {
  const v = String(f.get("theme"));
  if (!isTheme(v)) return;
  (await cookies()).set("theme", v, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function setLocale(f: FormData) {
  const v = String(f.get("locale"));
  if (!isLocale(v)) return;
  (await cookies()).set("lang", v, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  await database().from("profiles").update({ locale: v }).eq("id", STUDENT);
  revalidatePath("/", "layout");
}

/** Saves one section of the notes. The first edit keeps the original version so it can be restored. */
export async function editNotesSection(f: FormData) {
  const l = await getLecture(Number(f.get("lecture")));
  if (!l || l.state !== "ready" || !l.notes_md) return;
  const k = Number(f.get("section"));
  const back = `/courses/${l.course_id}/lectures/${l.id}`;
  if (!(k >= 1 && k <= 6)) redirect(back);
  const body = String(f.get("body") ?? "");
  const problem = sectionProblem(body);
  if (problem) redirect(`${back}?edit=${k}&error=${problem}#s${k}`);
  const notes = replaceSection(l.notes_md, k as 1 | 2 | 3 | 4 | 5 | 6, body);
  if (notes === null) redirect(back);
  if (notes !== l.notes_md.replace(/\r\n?/g, "\n")) {
    ok(await database().from("lectures").update({
      notes_md: notes, title: lectureTitle(parseNotes(notes)), updated_at: new Date().toISOString(),
      ...(l.notes_original ? {} : { notes_original: l.notes_md }),
    }).eq("id", l.id).eq("user_id", l.user_id));
  }
  revalidatePath(back);
  redirect(`${back}#s${k}`);
}

/** Back to the notes the AI wrote, dropping every edit. */
export async function restoreNotes(f: FormData) {
  const l = await getLecture(Number(f.get("lecture")));
  if (!l) return;
  if (l.notes_original) {
    ok(await database().from("lectures").update({
      notes_md: l.notes_original, notes_original: null, title: lectureTitle(parseNotes(l.notes_original)), updated_at: new Date().toISOString(),
    }).eq("id", l.id).eq("user_id", l.user_id));
  }
  revalidatePath(`/courses/${l.course_id}/lectures/${l.id}`);
  redirect(`/courses/${l.course_id}/lectures/${l.id}`);
}


/** A student deletes one lecture and everything made from it, files included. */
export async function deleteLecture(f: FormData) {
  const userId = STUDENT;
  const l = await getLecture(Number(f.get("lecture")));
  if (!l || l.user_id !== userId || f.get("confirm") !== "yes") return;
  const c = await getCourse(l.course_id);
  if (!c) return;
  await removeLecture(database(), l, c.code);
  await rebuildPlan(database(), userId);
  revalidatePath("/", "layout");
  redirect(`/courses/${c.id}`);
}

/** A student deletes a whole course: lectures, files, exams, timetable, past papers. */
export async function deleteCourse(f: FormData) {
  const userId = STUDENT;
  const c = await getCourse(Number(f.get("course")));
  if (!c || f.get("confirm") !== "yes") return;
  await removeCourse(database(), userId, c.id);
  await rebuildPlan(database(), userId);
  revalidatePath("/", "layout");
  redirect("/courses");
}
