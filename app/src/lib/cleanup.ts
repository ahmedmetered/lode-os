// Deleting a lecture or a course takes its files with it: the slides in the file store and any
// working copies under data/work. Server only.
import { rmSync } from "node:fs";
import path from "node:path";
import type { Db } from "./db.ts";
import { WORK_DIR, deleteFiles, storedFiles } from "./files.ts";
import { toDMY } from "./dates.ts";
import { everyRow } from "./paging.ts";
import { lectureFileName, workKey } from "../../../src/pipeline/lecture.ts";

type LectureRef = { id: number; user_id: string; week: number; ord: number; date: string; slides: unknown };

const UUID = /^[0-9a-f-]{36}$/;
/** The pipeline's course folder for one student and course. */
export const courseWorkDir = (userId: string, code: string) => (UUID.test(userId) ? path.join(WORK_DIR, userId, path.basename(code)) : null);

const keysOf = (l: Pick<LectureRef, "slides">) => ((l.slides as string[] | null) ?? []).filter((k) => typeof k === "string" && k.length > 0);

/** Deletes stored files no other lecture of the student still uses (and none in `keep`). */
async function dropKeys(db: Db, userId: string, keys: string[], exceptLecture: number, keep: Set<string>) {
  const mine = keys.filter((k) => k.startsWith(userId + "/") && !keep.has(k));
  if (!mine.length) return;
  // Both reads must succeed and be complete: a file missing from `used` is deleted for good.
  const others = await everyRow((a, b) => db.from("lectures").select("slides").eq("user_id", userId).neq("id", exceptLecture).order("id").range(a, b));
  const papers = await everyRow((a, b) => db.from("past_papers").select("file_path").eq("user_id", userId).order("id").range(a, b));
  const material = await everyRow((a, b) => db.from("course_files").select("file_path").eq("user_id", userId).order("id").range(a, b));
  const used = new Set([...others.flatMap(keysOf), ...papers.map((p) => p.file_path), ...material.map((m) => m.file_path)]);
  const gone = mine.filter((k) => !used.has(k));
  await deleteFiles(gone);
  // The text read from them goes too.
  if (gone.length) {
    const { error } = await db.from("pdf_files").delete().eq("user_id", userId).in("file_path", gone);
    if (error) throw new Error(error.message);
  }
}

/**
 * Removes one lecture: its files and working copies, then the
 * row (flashcards, deadlines, questions, reports and study tasks go with it).
 */
export async function removeLecture(db: Db, l: LectureRef, code: string, keep: Set<string> = new Set()) {
  await dropKeys(db, l.user_id, keysOf(l), l.id, keep);
  const dir = courseWorkDir(l.user_id, code);
  if (dir) {
    const tag = { week: l.week, order: l.ord, date: toDMY(l.date) };
    rmSync(path.join(dir, "work", workKey(tag)), { recursive: true, force: true });
    rmSync(path.join(dir, "lectures", lectureFileName(code, tag)), { force: true });
    rmSync(path.join(dir, `${code}_context.md`), { force: true }); // rebuilt on the next lecture
  }
  const { error } = await db.from("lectures").delete().eq("id", l.id);
  if (error) throw new Error(error.message);
}

/** Removes a course: every lecture as above, its past papers' files, its folder, then the row. */
export async function removeCourse(db: Db, userId: string, courseId: number) {
  const { data: c } = await db.from("courses").select("id, code").eq("id", courseId).eq("user_id", userId).single();
  if (!c) return;
  const { data: ls } = await db.from("lectures").select("id, user_id, week, ord, date, slides").eq("course_id", c.id);
  for (const l of ls ?? []) await removeLecture(db, l, c.code);
  const { data: papers } = await db.from("past_papers").select("file_path").eq("course_id", c.id);
  const { data: material } = await db.from("course_files").select("file_path").eq("course_id", c.id);
  await deleteFiles([...(papers ?? []), ...(material ?? [])].map((p) => p.file_path).filter((k) => k.startsWith(userId + "/")));
  const dir = courseWorkDir(userId, c.code);
  if (dir) rmSync(dir, { recursive: true, force: true });
  const { error } = await db.from("courses").delete().eq("id", c.id);
  if (error) throw new Error(error.message);
}

/** Removes one course file; the PDF itself stays while a lecture still uses it as its slides. */
export async function removeCourseFile(db: Db, userId: string, id: number) {
  const { data } = await db.from("course_files").delete().eq("id", id).eq("user_id", userId).select("file_path");
  for (const f of data ?? []) await dropKeys(db, userId, [f.file_path], 0, new Set());
}

/** Removes one past paper and its PDF. */
export async function removePastPaper(db: Db, userId: string, id: number) {
  const { data } = await db.from("past_papers").delete().eq("id", id).eq("user_id", userId).select("file_path");
  for (const f of data ?? []) await dropKeys(db, userId, [f.file_path], 0, new Set());
}

const DAY = 86_400_000;
/** Deletes uploads that no lecture, past paper or course file uses, a day after they were made (someone picked a file and left the form). */
export async function removeUnused(db: Db): Promise<number> {
  // The files are listed before the rows are read, so a file put to use in between is still seen as
  // used; and every row is read, or files in use would go.
  const candidates: string[] = [];
  for await (const f of storedFiles()) if (f.modified < Date.now() - DAY) candidates.push(f.key);
  const read = await everyRow((a, b) => db.from("pdf_files").select("id, file_path").order("id").range(a, b));
  const [ls, papers, material] = await Promise.all([
    everyRow((a, b) => db.from("lectures").select("slides").order("id").range(a, b)),
    everyRow((a, b) => db.from("past_papers").select("file_path").order("id").range(a, b)),
    everyRow((a, b) => db.from("course_files").select("file_path").order("id").range(a, b)),
  ]);
  const used = new Set([...ls.flatMap(keysOf), ...papers.map((p) => p.file_path), ...material.map((m) => m.file_path)]);
  const stale = candidates.filter((k) => !used.has(k));
  await deleteFiles(stale);
  // Text of a PDF that was deleted while the worker was reading it.
  const orphans = read.filter((f) => !used.has(f.file_path)).map((f) => f.id);
  for (let i = 0; i < orphans.length; i += 200) await db.from("pdf_files").delete().in("id", orphans.slice(i, i + 200));
  await db.from("transcript_links").delete().lt("expires_at", new Date().toISOString());
  return stale.length;
}
