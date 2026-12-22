// Finds dated items (deadlines, reviews, exam dates) in a lecture's "Administrative news"
// section. Deterministic and cautious: it only suggests; the student accepts or dismisses.

import { parseNotes, plain } from "./notes.ts";

export interface FoundDeadline {
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM or ""
  source: string;
}

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, gennaio: 1, gen: 1, february: 2, feb: 2, febbraio: 2, march: 3, mar: 3, marzo: 3,
  april: 4, apr: 4, aprile: 4, may: 5, maggio: 5, mag: 5, june: 6, jun: 6, giugno: 6, giu: 6,
  july: 7, jul: 7, luglio: 7, lug: 7, august: 8, aug: 8, agosto: 8, ago: 8, september: 9, sep: 9, sept: 9,
  settembre: 9, set: 9, october: 10, oct: 10, ottobre: 10, ott: 10, november: 11, nov: 11, novembre: 11,
  december: 12, dec: 12, dicembre: 12, dic: 12,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

/** Words that make a dated line worth a calendar entry. */
const KEYWORDS = /deadline|due\b|submi|hand.?in|review|exam|midterm|test\b|quiz|presentation|project|report|registration|register|enrol|oral|written|appello|esame|consegn|scadenz|entro|iscri|prova|presentazion|progetto|relazione|orale|scritto|itinere/i;
/** Lines about the timetable itself, not something to do. */
const SKIP = /next (lecture|session|class)|prossima lezione|old rule|vecchia regola|starting point|schedule confirmation|^\s*[-*]\s+\*\*no (changes|schedule|updates|overrides|room)|nessun[ao]? (modific|novit)/i;

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const valid = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/** Every date in a line. A date without a year is the next one on or after the lecture. */
export function datesIn(line: string, lectureDate: string): string[] {
  const out: string[] = [];
  const [ly] = lectureDate.split("-").map(Number);
  const pick = (d: number, m: number, y?: number) => {
    if (y !== undefined) {
      if (y < 100) y += 2000;
      if (valid(y, m, d)) out.push(iso(y, m, d));
      return;
    }
    for (const yy of [ly, ly + 1]) {
      if (valid(yy, m, d) && iso(yy, m, d) >= lectureDate) return void out.push(iso(yy, m, d));
    }
  };
  const text = line.replace(/`/g, "");
  for (const m of text.matchAll(/(?<![\w.,/])(\d{1,2})([/.])(\d{1,2})(?:[/.](\d{2,4}))?(?![\w/]|[.,]\d)/g)) {
    const d = +m[1], mo = +m[3];
    // "3.5" is a number, "18.12" a date: a dotted date without a year needs a two-digit month.
    if (m[2] === "." && !m[4] && m[3].length < 2) continue;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) pick(d, mo, m[4] ? +m[4] : undefined);
  }
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_RE})\\.?(?:\\s+(\\d{4}))?\\b`, "gi"))) {
    pick(+m[1], MONTHS[m[2].toLowerCase()], m[3] ? +m[3] : undefined);
  }
  for (const m of text.matchAll(new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "gi"))) {
    pick(+m[2], MONTHS[m[1].toLowerCase()], m[3] ? +m[3] : undefined);
  }
  return [...new Set(out)];
}

const timeIn = (line: string) => line.replace(/`/g, "").match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b(?![/.]\d)/)?.slice(1, 3).map((x) => x.padStart(2, "0")).join(":") ?? "";

/** The bold label a line starts with ("**Submission deadline:**"), without cross-references. */
function label(line: string): string {
  const bold = line.match(/^\s*[-*]\s+\*\*([^*]+?)\*\*/)?.[1] ?? "";
  return bold
    .replace(/`/g, "")
    .replace(/\s*\((refines|updates|overrides|confirms|clarifies|update|aggiorna|conferma)[^)]*\)?/gi, "")
    .replace(/[:.\s—-]+$/, "")
    .trim()
    .slice(0, 90);
}

/** Dated items in an announcement: plain text, titled after the announcement itself. */
export function deadlinesInText(title: string, body: string, posted: string): FoundDeadline[] {
  const found = new Map<string, FoundDeadline>();
  for (const line of `${title}\n${body}`.split(/\n|(?<=[.!?])\s+(?=\p{Lu})/u)) {
    if (SKIP.test(line) || !KEYWORDS.test(`${title} ${line}`)) continue;
    const dates = datesIn(line, posted);
    for (const date of dates) {
      if (date < posted || found.has(date)) continue;
      found.set(date, { title: title.slice(0, 140), date, time: dates.length === 1 ? timeIn(line) : "", source: line.trim().slice(0, 400) });
    }
  }
  return [...found.values()];
}

export function findDeadlines(markdown: string, lectureDate: string): FoundDeadline[] {
  const section = parseNotes(markdown).sections[4];
  const found: FoundDeadline[] = [];
  let parent = "";
  for (const line of section.split("\n")) {
    if (!line.trim()) continue;
    const top = /^[-*]\s/.test(line);
    if (top) parent = label(line);
    if (SKIP.test(line) || !KEYWORDS.test(line)) continue;
    const dates = datesIn(line, lectureDate);
    if (!dates.length) continue;
    const own = label(line);
    const title = top ? own : !own ? parent : parent ? `${parent}: ${own}` : own;
    if (!title) continue;
    for (const date of dates) {
      if (date < lectureDate) continue;
      found.push({ title: title.slice(0, 140), date, time: dates.length === 1 ? timeIn(line) : "", source: plain(line.replace(/^\s*[-*]\s+/, "")).slice(0, 400) });
    }
  }
  const seen = new Set<string>();
  return found.filter((f) => !seen.has(f.date + f.title) && seen.add(f.date + f.title));
}
