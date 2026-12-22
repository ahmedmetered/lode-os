// Rebuild one student's study plan from their exams, lectures and settings.
// Plain module (no "server-only"): scripts can call it too.

import type { Db } from "./db.ts";
import { todayISO } from "./dates.ts";
import { planStudy, taskKey } from "./planner.ts";

export type Client = Db;

function check<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/** Replace the not-yet-done tasks with a fresh plan. */
export async function rebuildPlan(sb: Client, userId: string) {
  const today = todayISO();
  const [prof, exams, lectures, done] = await Promise.all([
    sb.from("profiles").select("daily_minutes, study_days").eq("id", userId).single(),
    sb.from("exams").select("id, course_id, title, date").eq("user_id", userId).gt("date", today),
    sb.from("lectures").select("id, course_id, date, title").eq("user_id", userId).eq("state", "ready"),
    sb.from("study_tasks").select("exam_id, lecture_id, kind").eq("user_id", userId).eq("done", true),
  ]);
  const p = check(prof);
  const { tasks } = planStudy({
    today,
    exams: check(exams),
    lectures: check(lectures).map((l) => ({ id: l.id, course_id: l.course_id, date: l.date, label: l.title })),
    dailyMinutes: p.daily_minutes,
    studyDays: p.study_days.split(",").map(Number),
    done: new Set(check(done).map((r) => taskKey(r.exam_id, r.lecture_id, r.kind))),
  });
  check(await sb.from("study_tasks").delete().eq("user_id", userId).eq("done", false));
  if (tasks.length) {
    check(await sb.from("study_tasks").upsert(tasks.map((t) => ({ ...t, user_id: userId })), {
      onConflict: "exam_id,lecture_id,kind", ignoreDuplicates: true,
    }));
  }
}
