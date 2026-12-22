// Study planner: spreads the work for every upcoming exam over the study days left.
// For each exam: a first pass on every lecture early, a second pass later, then an
// exam-tips sheet and a timed mock in the last days. Deterministic, no AI: the same
// inputs always give the same plan, and finished tasks are never moved.

import { addDays, daysBetween, weekday } from "./dates.ts";

export interface PlanExam {
  id: number;
  course_id: number | null;
  title: string;
  date: string;
}

export interface PlanLecture {
  id: number;
  course_id: number;
  date: string;
  label: string; // the lecture's topic, e.g. "CAN bus"
}

export interface PlannedTask {
  date: string;
  course_id: number | null;
  exam_id: number;
  lecture_id: number | null;
  kind: "first_pass" | "second_pass" | "tips" | "mock";
  title: string;
  minutes: number;
}

export interface PlanInput {
  today: string;
  exams: PlanExam[];
  lectures: PlanLecture[];
  dailyMinutes: number;
  /** 1 = Monday … 7 = Sunday */
  studyDays: number[];
  /** "examId|lectureId|kind" of tasks already done: not planned again. */
  done: Set<string>;
}

export const MINUTES = { first_pass: 45, second_pass: 25, tips: 60, mock: 120 } as const;

export const taskKey = (examId: number | null, lectureId: number | null, kind: string) =>
  `${examId ?? ""}|${lectureId ?? ""}|${kind}`;

interface Pending extends Omit<PlannedTask, "date"> {
  from: string;
  to: string;
}

export function planStudy(p: PlanInput): { tasks: PlannedTask[]; overloadedDays: string[] } {
  const studyDay = (iso: string) => p.studyDays.includes(weekday(iso));
  const pending: Pending[] = [];

  for (const exam of p.exams) {
    const last = addDays(exam.date, -1);
    if (daysBetween(p.today, last) < 0) continue;
    const days: string[] = [];
    for (let d = p.today; daysBetween(d, last) >= 0; d = addDays(d, 1)) if (studyDay(d)) days.push(d);
    if (days.length === 0) days.push(last); // no study day left: use the day before anyway
    const at = (fraction: number) => days[Math.min(days.length - 1, Math.max(0, Math.floor(days.length * fraction)))];
    const endFirst = at(0.6), endSecond = at(0.9);
    const finalFrom = days[Math.max(0, days.length - 3)];

    const lecs = p.lectures.filter((l) => l.course_id === exam.course_id && l.date < exam.date);
    const add = (t: Omit<Pending, "exam_id" | "course_id">) => {
      if (!p.done.has(taskKey(exam.id, t.lecture_id, t.kind))) pending.push({ ...t, exam_id: exam.id, course_id: exam.course_id });
    };
    for (const l of lecs) {
      const from = l.date > p.today ? l.date : p.today;
      add({ lecture_id: l.id, kind: "first_pass", title: l.label, minutes: MINUTES.first_pass, from, to: maxISO(from, endFirst) });
    }
    for (const l of lecs) {
      const from = maxISO(l.date > p.today ? l.date : p.today, endFirst);
      add({ lecture_id: l.id, kind: "second_pass", title: l.label, minutes: MINUTES.second_pass, from, to: maxISO(from, endSecond) });
    }
    add({ lecture_id: null, kind: "tips", title: exam.title, minutes: MINUTES.tips, from: finalFrom, to: last });
    add({ lecture_id: null, kind: "mock", title: exam.title, minutes: MINUTES.mock, from: finalFrom, to: last });
  }

  // Tightest deadline first; each task goes to the least-loaded study day in its window.
  pending.sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const load = new Map<string, number>();
  const tasks: PlannedTask[] = [];
  for (const t of pending) {
    let best = "";
    for (let d = t.from; daysBetween(d, t.to) >= 0; d = addDays(d, 1)) {
      if (!studyDay(d) && d !== t.to) continue;
      if (!best || (load.get(d) ?? 0) < (load.get(best) ?? 0)) best = d;
      if ((load.get(d) ?? 0) + t.minutes <= p.dailyMinutes) { best = d; break; }
    }
    best ||= t.to;
    load.set(best, (load.get(best) ?? 0) + t.minutes);
    const { from: _f, to: _t, ...rest } = t;
    tasks.push({ ...rest, date: best });
  }
  tasks.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const overloadedDays = [...load].filter(([, m]) => m > p.dailyMinutes).map(([d]) => d).sort();
  return { tasks, overloadedDays };
}

const maxISO = (a: string, b: string) => (a > b ? a : b);
