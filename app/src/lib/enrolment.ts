// Exams the student isn't enrolled in. Only an exam known as "not enrolled" is ever warned
// about: read from the agenda by the extension, or marked by hand.
import { daysBetween } from "./dates.ts";

export interface EnrolExam { date: string; enrolled: boolean | null; registration_opens: string | null; registration_closes: string | null }

/** The exams still to enrol in: a course with an enrolment in any coming sitting is settled. */
export function toEnrol<E extends EnrolExam & { course_id: number | null }>(exams: E[], today: string): E[] {
  const settled = new Set(exams.filter((e) => e.enrolled && e.date >= today && e.course_id !== null).map((e) => e.course_id));
  return exams.filter((e) => daysToEnrol(e, today) !== null && !settled.has(e.course_id));
}

/** How early Today starts to warn. */
export const WARN_DAYS = 21;

/** Days left to enrol (until enrolment closes, or until the exam when that date isn't known); null when there is nothing to warn about. */
export function daysToEnrol(e: EnrolExam, today: string): number | null {
  if (e.enrolled !== false || e.date <= today) return null;
  if (e.registration_opens && e.registration_opens > today) return null;
  const last = e.registration_closes ?? e.date;
  return last < today ? null : daysBetween(today, last);
}
