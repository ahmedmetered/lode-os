// Brings lecture notes made with the command-line tool (or merged context files) into Lode.
//   npm run import:course -- --code SIG --title "Signals and Systems" --dir <folder with the notes>
//       [--professor "…"] [--start 2026-09-17] [--transcripts <course folder with work/>]

import "./env.ts";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { STUDENT, database } from "../src/lib/db.ts";
import { fromDMY } from "../src/lib/dates.ts";
import { notesReady } from "../src/lib/after-notes.ts";
import { LINE_COLORS } from "../src/lib/lines.ts";
import { mergeTexts, readLectureDir } from "../../src/pipeline/merge.ts";
import { workKey } from "../../src/pipeline/lecture.ts";

const { values: v } = parseArgs({
  options: {
    code: { type: "string" }, title: { type: "string" }, dir: { type: "string" },
    professor: { type: "string", default: "" }, start: { type: "string" }, transcripts: { type: "string" },
    language: { type: "string", default: "English" }, spoken: { type: "string" },
    replace: { type: "boolean", default: false },
  },
});
if (!v.code || !v.title || !v.dir) {
  console.error('Usage: npm run import:course -- --code SIG --title "…" --dir <folder>');
  process.exit(1);
}
const db = database();

const { lectures } = mergeTexts(v.code, await readLectureDir(v.dir));
if (!lectures.length) throw new Error("No lectures found in that folder.");
const start = v.start ?? fromDMY(lectures[0].date);

let { data: course } = await db.from("courses").select("id, code").eq("user_id", STUDENT).eq("code", v.code).maybeSingle();
if (!course) {
  const { count } = await db.from("courses").select("id", { count: "exact", head: true }).eq("user_id", STUDENT);
  const r = await db.from("courses").insert({
    user_id: STUDENT, code: v.code, title: v.title, professor: v.professor!, language: v.language!,
    spoken_language: v.spoken ?? null, start_date: start, color: LINE_COLORS[(count ?? 0) % LINE_COLORS.length],
  }).select("id, code").single();
  if (r.error) throw new Error(r.error.message);
  course = r.data;
}

let n = 0;
const kept: string[] = [];
for (const e of lectures) {
  // In merged files each lecture is followed by the "---" that joined it to the next one.
  const text = e.rawContent.replace(/\n---\s*$/, "") + "\n";
  const tf = v.transcripts ? path.join(v.transcripts, "work", workKey(e), "transcript.txt") : "";
  const transcript = tf && existsSync(tf) ? readFileSync(tf, "utf8") : null;
  // Notes already in Lode may have been corrected there: they are only replaced when asked.
  const { data: had, error: unread } = await db.from("lectures").select("notes_md").eq("course_id", course.id).eq("week", e.week).eq("ord", e.order).maybeSingle();
  if (unread) throw new Error(unread.message);
  if (had?.notes_md && !v.replace) {
    if (had.notes_md.trim() !== text.trim()) kept.push(`W${e.week} L${e.order}`);
    continue;
  }
  const { data: l, error } = await db.from("lectures").upsert(
    { user_id: STUDENT, course_id: course.id, week: e.week, ord: e.order, date: fromDMY(e.date), state: "waiting_for_notes" },
    { onConflict: "course_id,week,ord" },
  ).select("id, user_id, course_id, week, ord, date").single();
  if (error) throw new Error(error.message);
  if (transcript) await db.from("lectures").update({ transcript }).eq("id", l.id);
  if (!(await notesReady(db, l, course.code, text, ""))) throw new Error(`W${e.week} L${e.order} could not be saved.`);
  n++;
}
console.log(`${v.code}: ${n} lecture(s) imported.`);
if (kept.length) console.log(`Left as they are, because Lode has other notes for them: ${kept.join(", ")}. To replace those too, run it again with --replace.`);
