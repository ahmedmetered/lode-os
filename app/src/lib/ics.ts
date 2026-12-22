// iCalendar (RFC 5545), both ways: read a university timetable export into weekly slots, and
// write the student's calendar as a feed other apps subscribe to. No dependency: the subset
// timetables use is small.

export interface IcsEvent { summary: string; location: string; start: Date; end: Date; allDay: boolean; rrule: string }

/** Joins folded lines (a line starting with a space or tab continues the previous one). */
const unfold = (text: string) => text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");

const unescape = (v: string) => v.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

/** DTSTART values: 20261015T083000Z (UTC), 20261015T083000 (local or TZID), 20261015 (all day).
 *  Times are read as wall-clock times in the timetable's own zone, which is what a slot stores. */
function parseDate(value: string, params: string, utcToZone: string): { date: Date; allDay: boolean } | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h = "00", mi = "00", , z] = m;
  if (!m[4]) return { date: new Date(Date.UTC(+y, +mo - 1, +d)), allDay: true };
  let date = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi));
  if (z) {
    // A UTC time: show it in the student's zone (Europe/Rome by default).
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: utcToZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date).reduce<Record<string, string>>((a, p) => ((a[p.type] = p.value), a), {});
    date = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute));
  }
  void params;
  return { date, allDay: false };
}

export function parseIcs(text: string, zone = "Europe/Rome"): IcsEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error("not_ics");
  const out: IcsEvent[] = [];
  let cur: Partial<IcsEvent> & { inEvent?: boolean } = {};
  for (const line of unfold(text)) {
    const i = line.indexOf(":");
    if (i < 0) continue;
    const [name, ...paramList] = line.slice(0, i).split(";");
    const key = name.toUpperCase(), value = line.slice(i + 1), params = paramList.join(";");
    if (key === "BEGIN" && value.toUpperCase() === "VEVENT") cur = { inEvent: true, summary: "", location: "", rrule: "" };
    else if (key === "END" && value.toUpperCase() === "VEVENT") {
      if (cur.start && cur.summary) out.push({ summary: cur.summary, location: cur.location ?? "", start: cur.start, end: cur.end ?? cur.start, allDay: Boolean(cur.allDay), rrule: cur.rrule ?? "" });
      cur = {};
    } else if (cur.inEvent) {
      if (key === "SUMMARY") cur.summary = unescape(value);
      else if (key === "LOCATION") cur.location = unescape(value);
      else if (key === "RRULE") cur.rrule = value;
      else if (key === "DTSTART") { const p = parseDate(value, params, zone); if (p) { cur.start = p.date; cur.allDay = p.allDay; } }
      else if (key === "DTEND") { const p = parseDate(value, params, zone); if (p) cur.end = p.date; }
    }
  }
  return out;
}

export interface WeeklyLesson { key: string; summary: string; weekday: number; start: string; end: string; room: string; count: number; first: string; last: string }

const hhmm = (d: Date) => d.toISOString().slice(11, 16);

/** Groups timed events into weekly lessons: same title, weekday and times. A timetable export
 *  lists every occurrence or one event with an RRULE; both end up as one weekly lesson. */
export function weeklyLessons(events: IcsEvent[]): WeeklyLesson[] {
  const map = new Map<string, WeeklyLesson>();
  for (const e of events) {
    if (e.allDay || e.end <= e.start) continue;
    const weekday = ((e.start.getUTCDay() + 6) % 7) + 1;
    const start = hhmm(e.start), end = hhmm(e.end), day = e.start.toISOString().slice(0, 10);
    const key = `${e.summary.toLowerCase()}|${weekday}|${start}|${end}`;
    const w = map.get(key);
    const n = /FREQ=WEEKLY/i.test(e.rrule) ? Number(e.rrule.match(/COUNT=(\d+)/i)?.[1] ?? 10) : 1;
    if (w) { w.count += n; if (day < w.first) w.first = day; if (day > w.last) w.last = day; if (!w.room && e.location) w.room = e.location; }
    else map.set(key, { key, summary: e.summary, weekday, start, end, room: e.location.slice(0, 80), count: n, first: day, last: day });
  }
  // One-off events (a single seminar) are not part of the weekly timetable.
  return [...map.values()].filter((w) => w.count >= 2).sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
}

/** Best course for a lesson title: the course whose code or title words it mentions most. */
export function guessCourse<C extends { id: number; code: string; title: string }>(summary: string, courses: C[]): C | undefined {
  const s = summary.toLowerCase();
  let best: C | undefined, score = 0;
  for (const c of courses) {
    let n = s.includes(c.code.toLowerCase()) ? 5 : 0;
    for (const w of c.title.toLowerCase().split(/\W+/)) if (w.length > 3 && s.includes(w)) n++;
    if (n > score) { best = c; score = n; }
  }
  return best;
}

// ------------------------------------------------------------------------------ writing

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
/** Lines over 75 octets are folded (RFC 5545 §3.1). */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const day = (iso: string) => iso.replace(/-/g, "");
const local = (iso: string, t: string) => `${day(iso)}T${t.replace(":", "")}00`;

export interface FeedEvent {
  uid: string; title: string; date: string; time?: string; end?: string; minutes?: number;
  location?: string; description?: string; weekly?: { until: string }; alarm?: { minutesBefore: number; text: string };
}

export function buildIcs(name: string, events: FeedEvent[], zone = "Europe/Rome", stamp = new Date()): string {
  const now = stamp.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lode//Study calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`, `X-WR-TIMEZONE:${zone}`, "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const e of events) {
    L.push("BEGIN:VEVENT", `UID:${e.uid}@lode`, `DTSTAMP:${now}`, `SUMMARY:${esc(e.title)}`);
    if (e.time) {
      L.push(`DTSTART;TZID=${zone}:${local(e.date, e.time)}`);
      if (e.end) L.push(`DTEND;TZID=${zone}:${local(e.date, e.end)}`);
      else L.push(`DURATION:PT${e.minutes ?? 120}M`);
    } else {
      L.push(`DTSTART;VALUE=DATE:${day(e.date)}`);
    }
    if (e.weekly) L.push(`RRULE:FREQ=WEEKLY;UNTIL=${day(e.weekly.until)}T235959Z`);
    if (e.location) L.push(`LOCATION:${esc(e.location)}`);
    if (e.description) L.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.alarm) L.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.alarm.text)}`, `TRIGGER:-PT${e.alarm.minutesBefore}M`, "END:VALARM");
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}
