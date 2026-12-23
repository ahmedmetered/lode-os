// Running Lode from the student's own AI app: courses, the calendar, the study plan, flashcard reviews,
// the libretto, files, documents and settings. Every query filters by the student's id, and every id
// that comes in is looked up as theirs first. What can't be undone takes two calls: the first shows
// what would go and gives a code; the code only fits exactly that.
import "server-only";
import { createHash } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { lectureRef } from "./after-notes.ts";
import type { Shared } from "./claude-study-tools.ts";
import { removeCourse, removeCourseFile, removeLecture, removePastPaper } from "./cleanup.ts";
import type { Json } from "./database.types.ts";
import { addDays, todayISO } from "./dates.ts";
import { weightedAverage } from "./grading.ts";
import { LINE_COLORS } from "./lines.ts";
import { firstLectureDay, moveCourseStart } from "./course-start.ts";
import { lectureTitle, parseNotes, replaceSection, sectionProblem } from "./notes.ts";
import { rebuildPlan } from "./plan.ts";
import { newId, sectionStatus, type Section } from "./writing.ts";

const clean = (s: string) => s.replace(/\u0000/g, "").trim();
const line = (s: string) => clean(s).replace(/\s+/g, " ");
const realDay = (d: string) => new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

export const id = z.number().int().positive();
export const day = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/).refine(realDay, "Not a real date").describe("YYYY-MM-DD");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("HH:MM");
const str = (max: number, min = 0) => z.string().min(min).max(max);
export const confirm = z.string().max(20).optional().describe("Leave out the first time: you get what would go, and a code. Pass the code only after the student said yes.");
export const read = { readOnlyHint: true, openWorldHint: false };
export const add = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
export const change = { ...add, destructiveHint: true };

/** The first call says what would go; the second, with its code, does it. A code for anything else is refused. */
export async function twoSteps<R>(x: Pick<Shared, "say" | "text" | "wrong" | "material" | "MATERIAL">, state: unknown, given: string | undefined, show: unknown, run: () => Promise<R>) {
  const code = createHash("sha256").update(JSON.stringify(state)).digest("hex").slice(0, 8);
  if (given === code) return run();
  if (given) return x.wrong("That code doesn't fit what is there now. Nothing was deleted. Call again without it and show the student what would go.");
  return x.say(
    x.text(`Nothing is deleted yet. Show the student what would go, and that it can't be undone. Only if they say yes, call again with confirm "${code}".\n${x.MATERIAL}`),
    x.material(`kind="would be deleted"`, JSON.stringify(show)),
  );
}

export function manageTools(s: McpServer, x: Shared) {
  const { db, userId, text, say, json, wrong, material, MATERIAL } = x;
  const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
  const list = (kind: string, v: unknown) => say(text(MATERIAL), material(`kind="${kind}"`, JSON.stringify(v)));
  const count = async (table: "lectures" | "exams" | "slots" | "flashcards" | "questions" | "past_papers", column: "course_id" | "lecture_id", value: number) =>
    (await db.from(table).select("id", { count: "exact", head: true }).eq(column as "course_id", value).eq("user_id", userId)).count ?? 0;
  /** A ceiling far above what a student needs, so an app that loops can't fill Lode. */
  const full = async (table: "courses" | "exams" | "deadlines" | "libretto", max: number) => ((await db.from(table).select("id", { count: "exact", head: true }).eq("user_id", userId)).count ?? 0) >= max;
  const tooMany = () => wrong("Lode already holds more of these than a student needs. Ask the student what to delete.");
  const notEmpty = (o: object) => Object.values(o).some((v) => v !== undefined);
  const nothing = () => wrong("Say what to change.");
  const myCourses = async () => new Map(((await db.from("courses").select("id, code").eq("user_id", userId)).data ?? []).map((c) => [c.id, c.code]));

  // ---------------------------------------------------------------- courses and lectures

  const COURSE = {
    title: str(200, 1), professor: str(120), notes_language: z.enum(["English", "Italian"]), spoken_language: z.enum(["en", "it"]).nullable().describe("What the professor speaks; null if it varies"),
    start_date: day.describe("First day of teaching, YYYY-MM-DD: weeks count from it"), end_date: day.nullable(), cfu: z.number().positive().max(60).nullable(),
  };

  s.registerTool("create_course", {
    title: "Create a course", annotations: add,
    description: "Adds a course. Ask the student for the first day of teaching instead of guessing it: the week numbers count from it.",
    inputSchema: { code: str(16, 1).describe("Short code, such as SIG: letters, numbers and dashes"), ...COURSE, professor: COURSE.professor.default(""), notes_language: COURSE.notes_language.default("English"), spoken_language: COURSE.spoken_language.default(null), end_date: COURSE.end_date.default(null), cfu: COURSE.cfu.default(null) },
  }, async (a) => {
    const code = a.code.toUpperCase().replace(/[^A-Z0-9-]/g, "");
    if (!code || !line(a.title)) return wrong("The code needs at least one letter or number, and the course needs a title.");
    if (a.end_date && a.end_date < a.start_date) return wrong("The course ends before it starts.");
    const n = (await myCourses()).size;
    if (n >= 100) return tooMany();
    const { data, error } = await db.from("courses").insert({ user_id: userId, code, title: line(a.title), professor: line(a.professor), language: a.notes_language, spoken_language: a.spoken_language, start_date: a.start_date, end_date: a.end_date, cfu: a.cfu, color: LINE_COLORS[n % LINE_COLORS.length] }).select("id").single();
    if (error?.code === "23505") return wrong(`There is already a course with the code ${code}.`);
    fail(error);
    return json({ course_id: data!.id, code, address: `${x.site}/courses/${data!.id}` });
  });

  s.registerTool("update_course", {
    title: "Change a course", annotations: change,
    description: "Changes a course's details. Fields you leave out stay as they are. The code can't be changed. A new start_date renumbers the weeks of its lectures.",
    inputSchema: { course_id: id, title: COURSE.title.optional(), professor: COURSE.professor.optional(), notes_language: COURSE.notes_language.optional(), spoken_language: COURSE.spoken_language.optional(), start_date: COURSE.start_date.optional(), end_date: COURSE.end_date.optional(), cfu: COURSE.cfu.optional() },
  }, async ({ course_id, notes_language, title, professor, ...rest }) => {
    if (!notEmpty({ notes_language, title, professor, ...rest })) return nothing();
    const { data: c } = await db.from("courses").select("*").eq("id", course_id).eq("user_id", userId).maybeSingle();
    if (!c) return x.noCourse();
    const next = { title: title === undefined ? c.title : line(title), professor: professor === undefined ? c.professor : line(professor), language: notes_language ?? c.language, spoken_language: rest.spoken_language === undefined ? c.spoken_language : rest.spoken_language, start_date: rest.start_date ?? c.start_date, end_date: rest.end_date === undefined ? c.end_date : rest.end_date, cfu: rest.cfu === undefined ? c.cfu : rest.cfu };
    if (!next.title) return wrong("The title can't be empty.");
    if (next.end_date && next.end_date < next.start_date) return wrong("The course would end before it starts.");
    const moved = next.start_date !== c.start_date;
    if (moved && !(await moveCourseStart(db, userId, c, next.start_date))) return wrong(`The course has a lecture on ${await firstLectureDay(db, c.id)}: it can't start after that.`);
    fail((await db.from("courses").update(next).eq("id", c.id).eq("user_id", userId)).error);
    if (moved) await rebuildPlan(db, userId);
    return list("course", { course_id: c.id, code: c.code, ...next });
  });

  s.registerTool("delete_course", {
    title: "Delete a course", annotations: change,
    description: "Deletes a course with its lectures, notes, files, exams, timetable, flashcards and practice. Reports stay. Two calls: the first only shows what would go.",
    inputSchema: { course_id: id, confirm },
  }, async ({ course_id, confirm }) => {
    const c = await x.courseOf(course_id);
    if (!c) return x.noCourse();
    const { data: busy } = await db.from("lectures").select("id").eq("course_id", c.id).eq("user_id", userId).in("state", ["downloading", "transcribing", "writing"]).limit(1);
    if (busy?.length) return wrong("A lecture in this course is being processed. Wait until it finishes.");
    const [lectures, exams, lessons, cards, questions, papers] = await Promise.all([count("lectures", "course_id", c.id), count("exams", "course_id", c.id), count("slots", "course_id", c.id), count("flashcards", "course_id", c.id), count("questions", "course_id", c.id), count("past_papers", "course_id", c.id)]);
    const n = { lectures, exams, weekly_lessons: lessons, flashcards: cards, practice_questions: questions, past_exams: papers };
    return twoSteps(x, ["course", userId, c.id, n], confirm, { course: `${c.code}, ${c.title}`, ...n }, async () => {
      await removeCourse(db, userId, c.id);
      await rebuildPlan(db, userId);
      return say(text("Deleted the course and everything in it."));
    });
  });

  s.registerTool("delete_lecture", {
    title: "Delete a lecture", annotations: change,
    description: "Deletes a lecture with its transcript, notes, slides, flashcards, glossary and suggested dates. Two calls: the first only shows what would go.",
    inputSchema: { lecture_id: id, confirm },
  }, async ({ lecture_id, confirm }) => {
    const { data: l } = await db.from("lectures").select("*").eq("id", lecture_id).eq("user_id", userId).maybeSingle(), c = l && (await x.courseOf(l.course_id));
    if (!l || !c) return x.noLecture();
    if (["downloading", "transcribing", "writing"].includes(l.state)) return wrong("This lecture is being processed. Wait until it finishes.");
    const cards = await count("flashcards", "lecture_id", l.id);
    return twoSteps(x, ["lecture", l.id, l.updated_at, cards], confirm, { lecture: lectureRef(c.code, l.week, l.ord), date: l.date, title: l.title, notes: Boolean(l.notes_md), edited_by_the_student: Boolean(l.notes_original), flashcards: cards }, async () => {
      await removeLecture(db, l, c.code);
      await rebuildPlan(db, userId);
      return say(text("Deleted the lecture and everything made from it."));
    });
  });

  s.registerTool("rewrite_notes", {
    title: "Ask for new notes", annotations: add,
    description: "Puts a lecture that already has notes back on the waiting list, when the student asks for them to be written again. Then write them as usual: list_waiting, get_lecture, save_notes. The old notes stay until new ones pass the check; then they and the student's edits are replaced. undo takes the request back.",
    inputSchema: { lecture_id: id, undo: z.boolean().default(false) },
  }, async ({ lecture_id, undo }) => {
    const { data: l } = await db.from("lectures").select("id, state, notes_md, notes_original").eq("id", lecture_id).eq("user_id", userId).maybeSingle();
    if (!l) return x.noLecture();
    if (!l.notes_md || l.state !== "ready") return wrong("This lecture has no finished notes yet.");
    fail((await db.from("lectures").update({ writer: "own", rewrite: !undo, message: "", updated_at: new Date().toISOString() }).eq("id", l.id).eq("user_id", userId).eq("state", "ready")).error);
    return say(text(undo ? "The notes stay as they are." : `It is waiting for new notes. Call get_lecture.${l.notes_original ? " The student has edited these notes: tell them their edits will be replaced." : ""}`));
  });

  s.registerTool("edit_notes", {
    title: "Change a section of the notes", annotations: change,
    description: "Replaces one of the six sections of finished notes, when the student asks for a correction. Call get_notes first and send the whole section back, changed only where they asked. The original version is kept and can be restored.",
    inputSchema: { lecture_id: id, section: z.number().int().min(1).max(6), text: str(50_000, 1).describe("The section's full text, without its heading") },
  }, async ({ lecture_id, section, text: body }) => {
    const { data: l } = await db.from("lectures").select("id, state, notes_md, notes_original, updated_at").eq("id", lecture_id).eq("user_id", userId).maybeSingle();
    if (!l) return x.noLecture();
    if (l.state !== "ready" || !l.notes_md) return wrong("This lecture has no finished notes yet.");
    if (!clean(body)) return wrong("The section can't be empty. Write `None.` if there is nothing.");
    if (sectionProblem(body)) return wrong("Send only the section's text: no section heading, no first line of the file and no completion line.");
    const notes = replaceSection(l.notes_md, section as 1 | 2 | 3 | 4 | 5 | 6, body.replace(/\u0000/g, ""));
    if (notes === null) return wrong("These notes don't have that section.");
    const { data, error } = await db.from("lectures").update({ notes_md: notes, title: lectureTitle(parseNotes(notes)), updated_at: new Date().toISOString(), ...(l.notes_original ? {} : { notes_original: l.notes_md }) }).eq("id", l.id).eq("user_id", userId).eq("updated_at", l.updated_at).select("id");
    fail(error);
    return data?.length ? say(text(`Saved section ${section}. The original can be restored.`)) : wrong("These notes were changed just now. Call get_notes again.");
  });

  s.registerTool("restore_notes", {
    title: "Restore the original notes", annotations: change,
    description: "Goes back to the notes as they were first written, dropping every edit. Two calls: the first only shows what would go.",
    inputSchema: { lecture_id: id, confirm },
  }, async ({ lecture_id, confirm }) => {
    const { data: l } = await db.from("lectures").select("id, title, notes_md, notes_original, updated_at").eq("id", lecture_id).eq("user_id", userId).maybeSingle();
    if (!l) return x.noLecture();
    if (!l.notes_original) return wrong("These notes were never edited.");
    const now = parseNotes(l.notes_md ?? ""), was = parseNotes(l.notes_original), original = l.notes_original;
    return twoSteps(x, ["restore", l.id, l.updated_at], confirm, { lecture: l.title, edits_dropped: "every change made since the notes were written", characters_now: (l.notes_md ?? "").length, characters_original: original.length, title_after: lectureTitle(was) || lectureTitle(now) }, async () => {
      fail((await db.from("lectures").update({ notes_md: original, notes_original: null, title: lectureTitle(was), updated_at: new Date().toISOString() }).eq("id", l.id).eq("user_id", userId)).error);
      return say(text("The original notes are back."));
    });
  });

  // ---------------------------------------------------------------- calendar and study plan

  s.registerTool("get_calendar", {
    title: "Read the calendar", annotations: read,
    description: "The weekly timetable, exams, deadlines and study tasks, with their ids. Tasks from earlier days that aren't done come as overdue.",
    inputSchema: { from: day.optional().describe("Default today"), days: z.number().int().min(1).max(200).default(14) },
  }, async ({ from, days }) => {
    const today = todayISO(), start = from ?? today, end = addDays(start, days - 1), codes = await myCourses(), code = (c: number | null) => (c ? codes.get(c) ?? null : null);
    const [slots, exams, dates, tasks, late] = await Promise.all([
      db.from("slots").select("*").eq("user_id", userId).order("weekday").order("start").limit(200),
      db.from("exams").select("*").eq("user_id", userId).gte("date", start).order("date").limit(100),
      db.from("deadlines").select("*").eq("user_id", userId).neq("status", "dismissed").gte("date", start).order("date").limit(200),
      db.from("study_tasks").select("*").eq("user_id", userId).gte("date", start).lte("date", end).order("date").order("id").limit(300),
      db.from("study_tasks").select("*").eq("user_id", userId).eq("done", false).lt("date", today).order("date").limit(100),
    ]);
    for (const r of [slots, exams, dates, tasks, late]) fail(r.error);
    const task = (t: NonNullable<typeof tasks.data>[number]) => ({ task_id: t.id, date: t.date, course: code(t.course_id), title: t.title, minutes: t.minutes, done: t.done });
    return list("calendar", {
      today, tasks_from: start, tasks_to: end,
      timetable: (slots.data ?? []).map((q) => ({ lesson_id: q.id, course: code(q.course_id), weekday: q.weekday, start: q.start, end: q.end, room: q.room })), weekday_1_is: "Monday",
      exams: (exams.data ?? []).map((e) => ({ exam_id: e.id, course: code(e.course_id), title: e.title, date: e.date, time: e.time, kind: e.kind, room: e.room, notes: e.notes, registration_opens: e.registration_opens, registration_closes: e.registration_closes, enrolled: e.enrolled })),
      deadlines: (dates.data ?? []).map((d) => ({ deadline_id: d.id, course: code(d.course_id), title: d.title, date: d.date, time: d.time, status: d.status === "suggested" ? "found in the notes, not confirmed" : "confirmed" })),
      tasks: (tasks.data ?? []).filter((t) => t.done || t.date >= today).map(task), overdue: (late.data ?? []).map(task),
    });
  });

  s.registerTool("save_exam", {
    title: "Add or change an exam", annotations: change,
    description: "Adds an exam, or changes one when you give its exam_id; fields you leave out stay as they are. The study plan follows the dates by itself. Only dates the student gave you or that are in the course's material.",
    inputSchema: {
      exam_id: id.optional(), course_id: id.nullable().optional(), title: str(200, 1).optional(), date: day.optional(), time: time.or(z.literal("")).optional(), kind: z.enum(["written", "oral", "project", "other"]).optional(), room: str(80).optional(), notes: str(2000).optional(),
      registration_opens: day.nullable().optional(), registration_closes: day.nullable().optional(), enrolled: z.boolean().optional().describe("Whether the student says they are enrolled"),
    },
  }, async ({ exam_id, course_id, enrolled, ...a }) => {
    const c = course_id ? await x.courseOf(course_id) : null;
    if (course_id && !c) return x.noCourse();
    const { data: old } = exam_id ? await db.from("exams").select("*").eq("id", exam_id).eq("user_id", userId).maybeSingle() : { data: null };
    if (exam_id && !old) return wrong("There is no exam with that id. Call get_calendar.");
    if (!old && !a.date) return wrong("Give the exam's date.");
    if (!old && (await full("exams", 300))) return tooMany();
    if (old && !notEmpty({ course_id, enrolled, ...a })) return nothing();
    if (old && a.title !== undefined && !line(a.title)) return wrong("The title can't be empty.");
    const opens = a.registration_opens === undefined ? old?.registration_opens : a.registration_opens, closes = a.registration_closes === undefined ? old?.registration_closes : a.registration_closes;
    if (opens && closes && closes < opens) return wrong("Registration would close before it opens.");
    const given = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined)) as typeof a;
    const row = { ...given, ...(a.title ? { title: line(a.title) } : {}), ...(course_id === undefined ? {} : { course_id }), ...(enrolled === undefined ? {} : { enrolled, enrolled_checked: todayISO() }) };
    const { data, error } = old
      ? await db.from("exams").update(row).eq("id", old.id).eq("user_id", userId).select("id, title, date").single()
      : await db.from("exams").insert({ ...row, date: a.date!, title: row.title || (c ? `${c.code} exam` : "Exam"), user_id: userId }).select("id, title, date").single();
    fail(error);
    await rebuildPlan(db, userId);
    return list("exam", { exam_id: data!.id, title: data!.title, date: data!.date, study_plan: "updated" });
  });

  s.registerTool("add_lessons", {
    title: "Add weekly lessons", annotations: add,
    description: "Adds lessons to the weekly timetable, for example from a timetable the student pasted. One already there (same course, day and start) is skipped. To change a lesson, delete it and add it again.",
    inputSchema: { lessons: z.array(z.object({ course_id: id, weekday: z.number().int().min(1).max(7).describe("1 is Monday"), start: time, end: time, room: str(80).default("") })).min(1).max(40) },
  }, async ({ lessons }) => {
    const mine = await myCourses(), lost = lessons.find((l) => !mine.has(l.course_id)), back = lessons.find((l) => l.end <= l.start);
    if (lost) return x.noCourse();
    if (back) return wrong(`A lesson can't end at ${back.end} when it starts at ${back.start}.`);
    const { data: now, error: e1 } = await db.from("slots").select("course_id, weekday, start").eq("user_id", userId);
    fail(e1);
    const key = (q: { course_id: number; weekday: number; start: string }) => `${q.course_id}|${q.weekday}|${q.start}`, have = new Set((now ?? []).map(key));
    const fresh = lessons.filter((l) => !have.has(key(l)) && have.add(key(l)));
    if (have.size > 200) return wrong("That is more lessons than a week holds.");
    if (fresh.length) fail((await db.from("slots").insert(fresh.map((l) => ({ ...l, room: line(l.room), user_id: userId })))).error);
    return say(text(`Added ${fresh.length} lesson(s)${fresh.length < lessons.length ? `; ${lessons.length - fresh.length} were already there` : ""}.`));
  });

  s.registerTool("save_deadline", {
    title: "Add, confirm or change a deadline", annotations: change,
    description: "Adds a deadline, or changes one when you give its deadline_id. Dates that Lode found in the notes wait for the student: confirm or dismiss them only as they say. A dismissed one leaves the calendar.",
    inputSchema: { deadline_id: id.optional(), course_id: id.optional().describe("For a new one"), title: str(300, 1).optional(), date: day.optional(), time: time.or(z.literal("")).optional(), answer: z.enum(["confirm", "dismiss"]).optional() },
  }, async ({ deadline_id, course_id, title, date, time: at, answer }) => {
    if (!deadline_id) {
      if (!title || !line(title) || !date) return wrong("A new deadline needs a title and a date.");
      if (course_id && !(await x.courseOf(course_id))) return x.noCourse();
      // The same one sent twice stays one.
      const same = db.from("deadlines").select("id, title").eq("user_id", userId).eq("date", date).neq("status", "dismissed");
      const { data: there, error: e1 } = await (course_id ? same.eq("course_id", course_id) : same.is("course_id", null));
      fail(e1);
      const twin = there?.find((d) => d.title.toLowerCase() === line(title).toLowerCase());
      if (twin) return json({ deadline_id: twin.id, saved: true, note: "It was already there. To change it, give its deadline_id." });
      if (await full("deadlines", 1000)) return tooMany();
      const { data, error } = await db.from("deadlines").insert({ user_id: userId, course_id: course_id ?? null, title: line(title), date, time: at ?? "", status: "accepted" }).select("id").single();
      fail(error);
      return json({ deadline_id: data!.id, saved: true });
    }
    if (!notEmpty({ title, date, at, answer })) return nothing();
    if (title !== undefined && !line(title)) return wrong("The title can't be empty.");
    const { data, error } = await db.from("deadlines").update({ ...(title ? { title: line(title) } : {}), ...(date ? { date } : {}), ...(at === undefined ? {} : { time: at }), ...(answer ? { status: answer === "confirm" ? "accepted" : "dismissed" } : {}) }).eq("id", deadline_id).eq("user_id", userId).select("id, title, date, status");
    if (error?.code === "23505") return wrong("There is already a deadline with that title on that day.");
    fail(error);
    return data?.length ? list("deadline", data[0]) : wrong("There is no deadline with that id. Call get_calendar.");
  });

  s.registerTool("delete_from_calendar", {
    title: "Delete an exam or a lesson", annotations: change,
    description: "Deletes one exam with its study tasks, or one weekly lesson. To drop a deadline, dismiss it with save_deadline. Two calls: the first only shows what would go.",
    inputSchema: { what: z.enum(["exam", "lesson"]), id, confirm },
  }, async ({ what, id: rowId, confirm }) => {
    const codes = await myCourses();
    if (what === "lesson") {
      const { data: q } = await db.from("slots").select("*").eq("id", rowId).eq("user_id", userId).maybeSingle();
      if (!q) return wrong("There is no lesson with that id. Call get_calendar.");
      return twoSteps(x, ["lesson", q], confirm, { weekly_lesson: codes.get(q.course_id), weekday: q.weekday, start: q.start, end: q.end, room: q.room }, async () => {
        fail((await db.from("slots").delete().eq("id", q.id).eq("user_id", userId)).error);
        return say(text("Deleted the lesson."));
      });
    }
    const { data: e } = await db.from("exams").select("*").eq("id", rowId).eq("user_id", userId).maybeSingle();
    if (!e) return wrong("There is no exam with that id. Call get_calendar.");
    const { count: tasks } = await db.from("study_tasks").select("id", { count: "exact", head: true }).eq("exam_id", e.id).eq("user_id", userId);
    return twoSteps(x, ["exam", e], confirm, { exam: e.title, date: e.date, study_tasks: tasks ?? 0 }, async () => {
      fail((await db.from("exams").delete().eq("id", e.id).eq("user_id", userId)).error);
      await rebuildPlan(db, userId);
      return say(text("Deleted the exam and its study tasks."));
    });
  });

  s.registerTool("mark_done", {
    title: "Tick off studying", annotations: change,
    description: "Ticks study tasks done or not done, when the student says so. With lecture_ids it ticks the first study of those lectures.",
    inputSchema: { task_ids: z.array(id).max(50).default([]), lecture_ids: z.array(id).max(50).default([]), done: z.boolean().default(true) },
  }, async ({ task_ids, lecture_ids, done }) => {
    if (!task_ids.length && !lecture_ids.length) return wrong("Give the task_ids or the lecture_ids.");
    const byTask = task_ids.length ? await db.from("study_tasks").update({ done }).in("id", task_ids).eq("user_id", userId).select("id") : { data: [], error: null };
    const byLecture = lecture_ids.length ? await db.from("study_tasks").update({ done }).in("lecture_id", lecture_ids).eq("kind", "first_pass").eq("user_id", userId).select("id") : { data: [], error: null };
    fail(byTask.error ?? byLecture.error);
    const n = new Set([...(byTask.data ?? []), ...(byLecture.data ?? [])].map((t) => t.id)).size;
    return n ? say(text(`Changed ${n} task(s).`)) : wrong("None of these is in the study plan. get_calendar gives the task ids; a lecture is in the plan only when its course has an exam ahead.");
  });

  s.registerTool("rebuild_plan", {
    title: "Make the study plan again", annotations: change,
    description: "Plans the studying again from the exams, the lectures with notes and the study time in settings. What is done stays done. Lode also does this by itself when exams or settings change.",
    inputSchema: {},
  }, async () => {
    await rebuildPlan(db, userId);
    const { count: n } = await db.from("study_tasks").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("done", false);
    return say(text(n ? `The plan has ${n} task(s) ahead. get_calendar shows them.` : "Nothing to plan: there is no exam ahead with lectures to study."));
  });

  // ---------------------------------------------------------------- flashcards, libretto

  s.registerTool("list_cards", {
    title: "List flashcards", annotations: read,
    description: "Flashcards to review now, the longest overdue first, or with paused the ones set aside. To quiz the student: show only the front, wait for their answer, then show the back and save how it went with review_card.",
    inputSchema: { course_id: id.optional(), lecture_id: id.optional(), paused: z.boolean().default(false), limit: z.number().int().min(1).max(50).default(20) },
  }, async ({ course_id, lecture_id, paused, limit }) => {
    let q = db.from("flashcards").select("id, front, back, ref, due", { count: "exact" }).eq("user_id", userId).eq("suspended", paused);
    if (!paused) q = q.lte("due", new Date().toISOString());
    if (course_id) q = q.eq("course_id", course_id);
    if (lecture_id) q = q.eq("lecture_id", lecture_id);
    const { data, error, count: n } = await q.order("due").order("id").limit(limit);
    fail(error);
    return list("flashcards", { [paused ? "paused" : "to_review"]: n ?? 0, cards: (data ?? []).map((k) => ({ card_id: k.id, front: k.front, back: k.back, from: k.ref })) });
  });

  s.registerTool("review_card", {
    title: "Save a flashcard review", annotations: change,
    description: "Saves how well the student remembered a card, which sets when it comes back. again: they didn't know it. hard: barely. good: yes. easy: at once. Go by their own answer; ask them if it's unclear.",
    inputSchema: { card_id: id, remembered: z.enum(["again", "hard", "good", "easy"]) },
  }, async ({ card_id, remembered }) => {
    const { data: k } = await db.from("flashcards").select("id, fsrs, reps").eq("id", card_id).eq("user_id", userId).maybeSingle();
    if (!k) return wrong("There is no flashcard with that id. Call list_cards.");
    const { review, GRADES } = await import("./srs.ts");
    const next = await review(k.fsrs, GRADES[["again", "hard", "good", "easy"].indexOf(remembered)]);
    const { data, error } = await db.from("flashcards").update(next).eq("id", k.id).eq("user_id", userId).eq("reps", k.reps).select("id");
    fail(error);
    return data?.length ? json({ saved: true, comes_back: next.due }) : wrong("This card was reviewed just now.");
  });

  s.registerTool("pause_cards", {
    title: "Pause flashcards", annotations: change,
    description: "Sets flashcards aside so they don't come up for review, or brings them back.",
    inputSchema: { card_ids: z.array(id).min(1).max(100), paused: z.boolean().default(true) },
  }, async ({ card_ids, paused }) => {
    const { data, error } = await db.from("flashcards").update({ suspended: paused }).in("id", card_ids).eq("user_id", userId).select("id");
    fail(error);
    return data?.length ? say(text(`${paused ? "Paused" : "Brought back"} ${data.length} card(s).`)) : wrong("There are no flashcards with those ids. Call list_cards.");
  });

  s.registerTool("get_libretto", {
    title: "Read the libretto", annotations: read, inputSchema: {},
    description: "The exams the student has passed, with grades, credits and the weighted average.",
  }, async () => {
    const [{ data, error }, { data: p }] = await Promise.all([db.from("libretto").select("*").eq("user_id", userId).order("passed_on", { nullsFirst: false }).order("id").limit(200), db.from("profiles").select("graduation_scale").eq("id", userId).single()]);
    fail(error);
    const rows = data ?? [], average = weightedAverage(rows.map((r) => ({ cfu: Number(r.cfu), grade: r.grade })));
    return list("libretto", { passed: rows.map((r) => ({ result_id: r.id, name: r.name, cfu: Number(r.cfu), grade: r.grade ?? "pass", lode: r.lode, date: r.passed_on })), credits: rows.reduce((n, r) => n + Number(r.cfu), 0), weighted_average: average && Math.round(average * 100) / 100, graduation_out_of: p?.graduation_scale });
  });

  s.registerTool("add_result", {
    title: "Add a passed exam", annotations: add,
    description: "Adds a passed exam to the libretto, with the grade the student tells you. Leave grade out for a pass without one.",
    inputSchema: { name: str(120, 1), cfu: z.number().positive().max(60), grade: z.number().int().min(18).max(30).optional(), lode: z.boolean().default(false), date: day.optional(), course_id: id.optional() },
  }, async ({ name, cfu, grade, lode, date, course_id }) => {
    if (lode && grade !== 30) return wrong("Lode goes only with a 30.");
    if (!line(name)) return wrong("Give the exam's name.");
    if (course_id && !(await x.courseOf(course_id))) return x.noCourse();
    if (await full("libretto", 200)) return tooMany();
    const { data: same } = await db.from("libretto").select("id").eq("user_id", userId).eq("name", line(name)).limit(1);
    if (same?.length) return wrong("The libretto already has an exam with that name. Ask the student; to correct it, delete the old one first.");
    const { data, error } = await db.from("libretto").insert({ user_id: userId, name: line(name), cfu, grade: grade ?? null, lode, passed_on: date ?? null, course_id: course_id ?? null }).select("id").single();
    fail(error);
    return json({ result_id: data!.id, saved: true });
  });

  s.registerTool("delete_result", {
    title: "Delete a passed exam", annotations: change,
    description: "Takes an exam out of the libretto. Two calls: the first only shows what would go.", inputSchema: { result_id: id, confirm },
  }, async ({ result_id, confirm }) => {
    const { data: r } = await db.from("libretto").select("*").eq("id", result_id).eq("user_id", userId).maybeSingle();
    if (!r) return wrong("There is no result with that id. Call get_libretto.");
    return twoSteps(x, ["result", r], confirm, { name: r.name, cfu: Number(r.cfu), grade: r.grade ?? "pass", lode: r.lode, date: r.passed_on }, async () => {
      fail((await db.from("libretto").delete().eq("id", r.id).eq("user_id", userId)).error);
      return say(text("Deleted it from the libretto."));
    });
  });

  // ---------------------------------------------------------------- files, documents, settings

  s.registerTool("delete_file", {
    title: "Delete a PDF", annotations: change,
    description: "Deletes slides from a course's materials, or a past exam. Slides that a lecture uses stay with that lecture. Two calls: the first only shows what would go.",
    inputSchema: { file_id: id.describe("From list_files"), confirm },
  }, async ({ file_id, confirm }) => {
    const { data: f } = await db.from("pdf_files").select("id, name, pages, course_id, file_path").eq("id", file_id).eq("user_id", userId).maybeSingle();
    if (!f) return wrong("There is no file with that id. Call list_files.");
    const [{ data: papers, error: e1 }, { data: files, error: e2 }] = await Promise.all([
      db.from("past_papers").select("id").eq("user_id", userId).eq("course_id", f.course_id).eq("file_path", f.file_path), db.from("course_files").select("id").eq("user_id", userId).eq("course_id", f.course_id).eq("file_path", f.file_path)]);
    fail(e1 ?? e2);
    if (!papers?.length && !files?.length) return wrong("These slides belong to a lecture. They go only with the lecture.");
    return twoSteps(x, ["file", f.id, papers, files], confirm, { file: f.name, pages: f.pages, kind: papers?.length ? "past exam" : "course material" }, async () => {
      for (const p of papers ?? []) await removePastPaper(db, userId, p.id);
      for (const m of files ?? []) await removeCourseFile(db, userId, m.id);
      return say(text("Deleted the file."));
    });
  });

  const docOf = async (did: number) => (await db.from("documents").select("*").eq("id", did).eq("user_id", userId).maybeSingle()).data;
  const noDoc = () => wrong("There is no document with that id. Call list_documents.");
  const saveDoc = async (d: { id: number; updated_at: string }, patch: { title?: string; sections?: Section[] }) => {
    const { data, error } = await db.from("documents").update({ ...(patch.title ? { title: patch.title } : {}), ...(patch.sections ? { sections: patch.sections as unknown as NonNullable<Json> } : {}), updated_at: new Date().toISOString() }).eq("id", d.id).eq("user_id", userId).eq("updated_at", d.updated_at).select("id");
    fail(error);
    return Boolean(data?.length);
  };
  const outline = (q: Section[]) => q.map((k) => ({ section_id: k.id, heading: k.heading }));

  s.registerTool("update_document", {
    title: "Change a document's outline", annotations: change,
    description: "Renames a report or presentation, renames, adds or reorders its sections. The text of the sections stays as it is: save_section writes it. To take a section out, use delete_document with its section_id.",
    inputSchema: {
      document_id: id, title: str(300, 1).optional(), rename: z.array(z.object({ section_id: str(20, 1), heading: str(200, 1) })).max(40).default([]), add_sections: z.array(z.object({ heading: str(200, 1), goal: str(400).default("") })).max(20).default([]).describe("Added at the end"),
      order: z.array(str(20, 1)).max(40).optional().describe("Every present section_id, in the new order; added sections come after them"),
    },
  }, async ({ document_id, title, rename, add_sections, order }) => {
    const d = await docOf(document_id);
    if (!d) return noDoc();
    if (!title && !rename.length && !add_sections.length && !order) return nothing();
    let q = d.sections as unknown as Section[];
    const ids = new Set(q.map((k) => k.id));
    if (rename.some((r) => !ids.has(r.section_id))) return wrong("There is no such section. Call get_document.");
    if (order && (order.length !== q.length || new Set(order).size !== q.length || order.some((k) => !ids.has(k)))) return wrong("order needs every section_id of the document exactly once. Call get_document.");
    if (q.length + add_sections.length > 40) return wrong("A document holds at most 40 sections.");
    if (order) q = order.map((k) => q.find((c) => c.id === k)!);
    q = q.map((k) => { const r = rename.find((c) => c.section_id === k.id); return r && line(r.heading) ? { ...k, heading: line(r.heading) } : k; });
    q = [...q, ...add_sections.map((c) => ({ id: newId(), heading: line(c.heading) || "…", goal: clean(c.goal), points: [], body: "", ai_body: "", notes: "", words: d.kind === "report" ? 400 : undefined }))];
    if (!(await saveDoc(d, { title: title && line(title), sections: q }))) return wrong("The document is being changed right now. Try again.");
    return list("document", { document_id: d.id, title: (title && line(title)) || d.title, sections: outline(q) });
  });

  s.registerTool("delete_document", {
    title: "Delete a document or a section", annotations: change,
    description: "Deletes a report or presentation, or only one of its sections when you give the section_id. Two calls: the first only shows what would go.",
    inputSchema: { document_id: id, section_id: str(20, 1).optional(), confirm },
  }, async ({ document_id, section_id, confirm }) => {
    const d = await docOf(document_id);
    if (!d) return noDoc();
    const q = d.sections as unknown as Section[], k = section_id ? q.find((c) => c.id === section_id) : null, theirs = (c: Section) => ["edited", "yours"].includes(sectionStatus(c)), size = (c: Section) => c.body.split(/\s+/).filter(Boolean).length;
    if (section_id && !k) return wrong("There is no such section. Call get_document.");
    if (k) return twoSteps(x, ["section", d.id, k.id, d.updated_at], confirm, { from: d.title, section: k.heading, words: size(k), written_by_the_student: theirs(k) }, async () => ((await saveDoc(d, { sections: q.filter((c) => c.id !== k.id) })) ? say(text("Deleted the section.")) : wrong("The document is being changed right now. Try again.")));
    return twoSteps(x, ["document", d.id, d.updated_at], confirm, { [d.kind]: d.title, sections: q.length, words: q.reduce((n, c) => n + size(c), 0), sections_written_by_the_student: q.filter(theirs).length }, async () => {
      fail((await db.from("documents").delete().eq("id", d.id).eq("user_id", userId)).error);
      return say(text("Deleted the document."));
    });
  });

  const settings = async () => {
    const { data: p, error } = await db.from("profiles").select("*").eq("id", userId).single();
    fail(error);
    return { writing_language: p!.locale, study_minutes_a_day: p!.daily_minutes, study_days: p!.study_days.split(",").map(Number), weekday_1_is: "Monday", graduation_out_of: p!.graduation_scale };
  };

  s.registerTool("get_settings", {
    title: "Read the settings", annotations: read, inputSchema: {},
    description: "The student's study time, the language to write in and the graduation scale.",
  }, async () => json(await settings()));

  s.registerTool("update_settings", {
    title: "Change the settings", annotations: change,
    description: "Changes the settings the student names. A new study time also makes the study plan again. writing_language is what you write questions, cards and marks in; the language of Lode's own pages is changed in Lode.",
    inputSchema: { writing_language: z.enum(["it", "en"]).optional(), study_minutes_a_day: z.number().int().min(15).max(720).optional(), study_days: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional().describe("1 is Monday"), graduation_out_of: z.union([z.literal(110), z.literal(100)]).optional() },
  }, async ({ writing_language, study_minutes_a_day, study_days, graduation_out_of }) => {
    const patch = { ...(writing_language ? { locale: writing_language } : {}), ...(study_minutes_a_day ? { daily_minutes: study_minutes_a_day } : {}), ...(study_days ? { study_days: [...new Set(study_days)].sort().join(",") } : {}), ...(graduation_out_of ? { graduation_scale: graduation_out_of } : {}) };
    if (!Object.keys(patch).length) return nothing();
    fail((await db.from("profiles").update(patch).eq("id", userId)).error);
    if (study_minutes_a_day || study_days) await rebuildPlan(db, userId);
    return json(await settings());
  });
}
