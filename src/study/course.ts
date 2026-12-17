// A course folder as the study tools see it: course.json plus the finished lecture notes.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadCourse, type Course } from "../pipeline/pipeline.ts";
import { mergeTexts, readLectureDir } from "../pipeline/merge.ts";
import { parseDate } from "../pipeline/lecture.ts";
import { lectureTitle, parseNotes } from "./notes.ts";

export interface Lecture {
  /** "SIG W3 L1": how answers cite a lecture. */
  ref: string;
  week: number;
  order: number;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  markdown: string;
  /** The lecture file, for agents to read. */
  path: string;
}

export const lectureRef = (code: string, week: number, order: number) => `${code} W${week} L${order}`;

const toISO = (dmy: string) => parseDate(dmy).toISOString().slice(0, 10);

export async function loadLectures(courseDir: string): Promise<{ course: Course; lectures: Lecture[] }> {
  const course = await loadCourse(courseDir);
  const dir = join(courseDir, "lectures");
  const entries = existsSync(dir) ? mergeTexts(course.code, await readLectureDir(dir)).lectures : [];
  const lectures = entries.map((e) => ({
    ref: lectureRef(course.code, e.week, e.order),
    week: e.week,
    order: e.order,
    date: toISO(e.date),
    title: lectureTitle(parseNotes(e.rawContent)),
    markdown: e.rawContent,
    path: join(dir, e.sourceFile),
  }));
  return { course, lectures };
}

/** Picks one lecture by "W3L1", "3,1" or "3.1". */
export function findLecture(lectures: Lecture[], which: string): Lecture {
  const m = which.match(/(\d+)\D+(\d+)/);
  const hit = m && lectures.find((l) => l.week === Number(m[1]) && l.order === Number(m[2]));
  if (!hit) throw new Error(`No lecture "${which}". Use week and order, e.g. W3L1.`);
  return hit;
}

export const STOP = new Set("about after also because before being between could does doing from have into just more most other over same should such than that their them then there these they this those through under very what when where which while will with would come cosa sono quale quali quando come dove perché perche della delle degli dello nella nelle negli sulla sulle questo questa questi quella quello anche ancora sempre tutto tutti fare essere avere".split(" "));

/** Distinct content words (4+ letters, no stop words) of a text, at most `max`. */
export function keywords(text: string, max = 12): string[] {
  return [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])].filter((w) => !STOP.has(w)).slice(0, max);
}

/**
 * Up to `limit` lectures whose notes mention the words of `text` most; with no match, the
 * latest `fallback`. Returned in course order.
 */
export function relevantLectures(lectures: Lecture[], text: string, limit: number, fallback: number): Lecture[] {
  const words = keywords(text);
  const scored = lectures
    .map((l) => {
      const body = l.markdown.toLowerCase();
      return { l, score: words.reduce((a, w) => a + (body.split(w).length - 1), 0) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.l);
  const chosen = scored.length ? scored : lectures.slice(-fallback);
  return [...chosen].sort((a, b) => a.week - b.week || a.order - b.order);
}
