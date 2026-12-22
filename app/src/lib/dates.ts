// Dates are stored as YYYY-MM-DD strings and handled as UTC midnights, so no time zone
// can move a lecture to the day before.

const DAY = 86_400_000;

export const parseISO = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toISO(new Date(parseISO(iso).getTime() + n * DAY));
export const daysBetween = (a: string, b: string) => Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / DAY);

/** The time zone of this computer, which is also the student's. */
export const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const localDay = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
export const todayISO = (now = new Date()): string => localDay.format(now);

/** 1 = Monday … 7 = Sunday */
export const weekday = (iso: string) => ((parseISO(iso).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (iso: string) => addDays(iso, 1 - weekday(iso));

/** Teaching week: the calendar week of the first lecture is week 1. */
export const teachingWeek = (iso: string, courseStart: string) =>
  Math.round(daysBetween(mondayOf(courseStart), mondayOf(iso)) / 7) + 1;

/** "10/12/2026", the pipeline's date format. */
export const toDMY = (iso: string) => iso.split("-").reverse().join("/");
export const fromDMY = (dmy: string) => dmy.split("/").reverse().join("-");

const fmt = (iso: string, intl: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(intl, { timeZone: "UTC", ...o }).format(parseISO(iso));

/** "Thu 10 Dec" / "gio 10 dic" */
export const shortDate = (iso: string, intl = "en-GB") => fmt(iso, intl, { weekday: "short", day: "numeric", month: "short" });
/** "Thursday 10 December 2026" / "giovedì 10 dicembre 2026" */
export const longDate = (iso: string, intl = "en-GB") => fmt(iso, intl, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** "10 December 2026" */
export const dayMonthYear = (iso: string, intl = "en-GB") => fmt(iso, intl, { day: "numeric", month: "long", year: "numeric" });
/** 1 = Monday … 7 = Sunday; 2024-01-01 was a Monday. */
export const dayName = (wd: number, intl = "en-GB") => fmt(`2024-01-0${wd}`, intl, { weekday: "long" });
export const dayShort = (wd: number, intl = "en-GB") => fmt(`2024-01-0${wd}`, intl, { weekday: "short" });
/** Capitalise the first letter (Italian dates come lower-case). */
export const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
