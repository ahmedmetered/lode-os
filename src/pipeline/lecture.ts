// Lecture identity: the `week#W,L DD/MM/YYYY` tag the note format is built on.

export interface LectureTag {
  week: number;
  order: number;
  /** DD/MM/YYYY */
  date: string;
}

/** Same pattern as merge_lectures.py (multiline, tolerant spacing). */
export const HEADER_RE = /^#\s*===\s*week#(\d+)\s*,\s*(\d+)\s+(\d{2}\/\d{2}\/\d{4})\s*===\s*$/gm;

/** The exact line 1 CONTEXT_RULES.md asks for. */
export const STRICT_HEADER_RE = /^# === week#(\d+),(\d+) (\d{2}\/\d{2}\/\d{4}) ===$/;

export const SENTINEL_MARKER = "[CONTEXTUALIZATION COMPLETE]";

export const SECTION_HEADINGS = [
  "## 1. Title of Topic(s) Discussed",
  "## 2. Slides / Materials Covered",
  "## 3. Nature of Lecture / Session",
  "## 4. Administrative News & Discussions",
  "## 5. Exam & Project Tips",
  "## 6. Actual Lecture (Technical & Scientific Deep-Dive)",
] as const;

export const tagString = (t: LectureTag) => `week#${t.week},${t.order} ${t.date}`;
export const headerLine = (t: LectureTag) => `# === ${tagString(t)} ===`;
export const sentinelLine = (t: LectureTag) =>
  `> **${SENTINEL_MARKER}** Contextualization for \`${tagString(t)}\` has been completed successfully and completely.`;

const pad2 = (n: number) => String(n).padStart(2, "0");

/** `SIG_w13_1.md`, the per-lecture filename CONTEXT_RULES.md asks for. */
export const lectureFileName = (course: string, t: LectureTag) => `${course}_w${pad2(t.week)}_${t.order}.md`;

/** Work folder for one lecture: `w13_1`. */
export const workKey = (t: LectureTag) => `w${pad2(t.week)}_${t.order}`;

export function parseDate(ddmmyyyy: string): Date {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ddmmyyyy.trim());
  if (!m) throw new Error(`Date must be DD/MM/YYYY, got "${ddmmyyyy}"`);
  const [, d, mo, y] = m;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (date.getUTCDate() !== Number(d) || date.getUTCMonth() !== Number(mo) - 1) {
    throw new Error(`Not a real date: "${ddmmyyyy}"`);
  }
  return date;
}

export const formatDate = (d: Date) =>
  `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;

/** Local calendar date of a file timestamp, as a UTC-midnight Date. */
export const dayOf = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));

const DAY = 86_400_000;
const mondayOf = (d: Date) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY);

/**
 * Teaching week of `date`, counting the calendar week that contains the course's
 * first lecture as week 1. Weeks without lectures (holidays) still count.
 */
export function weekOf(date: Date, courseStart: Date): number {
  const diff = mondayOf(date).getTime() - mondayOf(courseStart).getTime();
  const week = Math.round(diff / (7 * DAY)) + 1;
  if (week < 1) throw new Error(`${formatDate(date)} is before the course start ${formatDate(courseStart)}`);
  return week;
}

export const sortKey = (t: LectureTag): [number, number, number] => {
  const d = parseDate(t.date);
  return [t.week, t.order, d.getTime()];
};

export function compareTags(a: LectureTag, b: LectureTag): number {
  const ka = sortKey(a), kb = sortKey(b);
  for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
  return 0;
}
