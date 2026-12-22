// Saves what the extension read on the university's pages. Everything comes from a browser, so
// every field is checked and cut to size here. Rows already brought in before are left alone,
// except a due date the professor moved.
import type { Db } from "./db.ts";
import { deadlinesInText } from "./deadlines.ts";
import { parseISO, toISO, todayISO } from "./dates.ts";
import { ownsKey } from "./files.ts";
import { rebuildPlan } from "./plan.ts";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max).filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
export const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(parseISO(v).getTime()) && toISO(parseISO(v)) === v;
const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export interface Imported { files: number; papers: number; announcements: number; deadlines: number; slots: number; exams: number; enrolment?: number }

const EXAM = /(?<!\p{L})(exams?|examinations?|esam[ei]|appell[oi])(?!\p{L})/iu;
/**
 * Professors post the same exam dates again with more details: one suggestion each, the first given.
 * Only exams at the same day and time count as repeats: two hand-ins can share an evening.
 */
export function withoutRepeats<T extends { title: string; date: string; time: string }>(found: T[], had: { title: string; date: string; time: string }[] = []): T[] {
  const key = (d: { title: string; date: string; time: string }) => (d.time && EXAM.test(d.title) ? `${d.date} ${d.time}` : "");
  const seen = new Set(had.map(key));
  return found.filter((d) => { const k = key(d); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Announcements, due dates and files of one course. The caller has checked the course is the student's. */
export async function importCourse(db: Db, userId: string, courseId: number, body: Record<string, unknown>): Promise<Imported> {
  const out: Imported = { files: 0, papers: 0, announcements: 0, deadlines: 0, slots: 0, exams: 0 };
  const own = { user_id: userId, course_id: courseId };
  const once = { onConflict: "course_id,source_key", ignoreDuplicates: true };
  const saved = (r: { data: unknown[] | null; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data?.length ?? 0;
  };
  /** One statement can't hold the same key twice. */
  const unique = <T extends { source_key: string }>(rows: T[]) => [...new Map(rows.map((r) => [r.source_key, r])).values()];

  const news = unique(list(body.announcements, 100).map((a) => ({
    ...own, source_key: text(a.key, 500), title: text(a.title, 300), body: text(a.body, 8000),
    url: /^https:\/\//.test(String(a.url)) ? text(a.url, 500) : "", posted_at: new Date(String(a.posted)),
  })).filter((a) => a.source_key && a.title && !Number.isNaN(a.posted_at.getTime())).map((a) => ({ ...a, posted_at: a.posted_at.toISOString() })));
  if (news.length) out.announcements = saved(await db.from("announcements").upsert(news, once).select("id"));

  // Dates the professor wrote in an announcement are suggested, as those found in the notes are.
  const today = todayISO();
  const found = unique([...news].sort((a, b) => b.posted_at.localeCompare(a.posted_at)).flatMap((a) => deadlinesInText(a.title, a.body, a.posted_at.slice(0, 10))
    .filter((d) => d.date >= today)
    .map((d) => ({ ...own, title: d.title, date: d.date, time: d.time, source_text: d.source, source_key: `${a.source_key.slice(0, 480)}#${d.date}` }))));
  if (found.length) {
    const { data: had, error } = await db.from("deadlines").select("title, date, time").eq("course_id", courseId).gte("date", today);
    if (error) throw new Error(error.message);
    const fresh = withoutRepeats(found, had);
    if (fresh.length) out.deadlines += saved(await db.from("deadlines").upsert(fresh, once).select("id"));
  }

  // Due dates of assignments: certain, and picked by the student, so they go straight in the calendar.
  for (const d of list(body.deadlines, 100)) {
    const row = { source_key: text(d.key, 500), title: text(d.title, 140), date: d.date, time: isTime(d.time) ? d.time : "" };
    if (!row.source_key || !row.title || !isDate(row.date)) continue;
    const { data: had } = await db.from("deadlines").select("id").eq("course_id", courseId).eq("source_key", row.source_key).maybeSingle();
    if (had) await db.from("deadlines").update({ date: row.date, time: row.time }).eq("id", had.id);
    else out.deadlines += saved(await db.from("deadlines").insert({ ...own, ...row, date: row.date, status: "accepted" }).select("id"));
  }

  for (const f of list(body.files, 100)) {
    const path = String(f.path ?? ""), source_key = text(f.key, 500), name = text(f.name, 200);
    if (!source_key || !name || !/\.pdf$/i.test(path) || !(await ownsKey(userId, path))) continue;
    if (f.kind === "paper") out.papers += saved(await db.from("past_papers").upsert([{ ...own, name: name.slice(0, 120), file_path: path, source_key }], once).select("id"));
    else out.files += saved(await db.from("course_files").upsert([{ ...own, name, folder: text(f.folder, 200), file_path: path, source_key }], once).select("id"));
  }
  return out;
}

/** Weekly lessons and exams from the student's own agenda, each for one of their courses. */
export async function importAgenda(db: Db, userId: string, body: Record<string, unknown>): Promise<Imported> {
  const out: Imported = { files: 0, papers: 0, announcements: 0, deadlines: 0, slots: 0, exams: 0 };
  const [cs, ss, es] = await Promise.all([
    db.from("courses").select("id").eq("user_id", userId),
    db.from("slots").select("course_id, weekday, start").eq("user_id", userId),
    db.from("exams").select("id, course_id, date, enrolled").eq("user_id", userId),
  ]);
  for (const r of [cs, ss, es]) if (r.error) throw new Error(r.error.message);
  const mine = new Set(cs.data!.map((c) => c.id));
  const slots = new Set(ss.data!.map((s) => `${s.course_id}|${s.weekday}|${s.start}`));
  const exams = new Set(es.data!.map((e) => `${e.course_id}|${e.date}`));

  // Enrolment changes: what the agenda says today replaces what Lode knew.
  const known = new Map(es.data!.map((e) => [`${e.course_id}|${e.date}`, e]));
  out.enrolment = 0;
  for (const e of list(body.exams, 60)) {
    const had = isDate(e.date) ? known.get(`${Number(e.courseId)}|${e.date}`) : undefined;
    if (!had || typeof e.enrolled !== "boolean") continue;
    const { error } = await db.from("exams").update({ enrolled: e.enrolled, enrolled_checked: todayISO() }).eq("id", had.id);
    if (error) throw new Error(error.message);
    if (had.enrolled !== e.enrolled) out.enrolment++;
  }

  const newSlots = list(body.lessons, 80).flatMap((l) => {
    const course_id = Number(l.courseId), weekday = Number(l.weekday), { start, end } = l;
    if (!mine.has(course_id) || !Number.isInteger(weekday) || weekday < 1 || weekday > 7 || !isTime(start) || !isTime(end) || end <= start) return [];
    const key = `${course_id}|${weekday}|${start}`;
    if (slots.has(key)) return [];
    slots.add(key);
    return [{ user_id: userId, course_id, weekday, start, end, room: text(l.room, 80) }];
  });
  if (newSlots.length) {
    const { error } = await db.from("slots").insert(newSlots);
    if (error) throw new Error(error.message);
    out.slots = newSlots.length;
  }
  const newExams = list(body.exams, 60).flatMap((e) => {
    const course_id = Number(e.courseId), title = text(e.title, 200);
    if (!mine.has(course_id) || !title || !isDate(e.date) || exams.has(`${course_id}|${e.date}`)) return [];
    exams.add(`${course_id}|${e.date}`);
    return [{ user_id: userId, course_id, title, date: e.date, time: isTime(e.time) ? e.time : "", ...(typeof e.enrolled === "boolean" ? { enrolled: e.enrolled, enrolled_checked: todayISO() } : {}) }];
  });
  if (newExams.length) {
    const { error } = await db.from("exams").insert(newExams);
    if (error) throw new Error(error.message);
    out.exams = newExams.length;
    await rebuildPlan(db, userId);
  }
  return out;
}
