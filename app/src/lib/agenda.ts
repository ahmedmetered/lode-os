// What a student has on: lessons, exams, registration windows, accepted deadlines and study
// plan, for the calendar feed.
import type { Db } from "./db.ts";
import { addDays } from "./dates.ts";
import { MESSAGES, type Locale } from "./messages.ts";
import type { FeedEvent } from "./ics.ts";
import { toEnrol } from "./enrolment.ts";

export async function agendaFor(db: Db, userId: string) {
  const [p, c, s, e, d, tk] = await Promise.all([
    db.from("profiles").select("locale").eq("id", userId).single(),
    db.from("courses").select("id, code, title, start_date, end_date").eq("user_id", userId),
    db.from("slots").select("id, course_id, weekday, start, end, room").eq("user_id", userId),
    db.from("exams").select("id, course_id, title, date, time, room, kind, registration_opens, registration_closes, enrolled").eq("user_id", userId),
    db.from("deadlines").select("id, course_id, title, date, time").eq("user_id", userId).eq("status", "accepted"),
    db.from("study_tasks").select("date, minutes, done, title").eq("user_id", userId).eq("done", false),
  ]);
  for (const r of [p, c, s, e, d, tk]) if (r.error) throw new Error(r.error.message);
  const locale = (p.data!.locale === "en" ? "en" : "it") as Locale;
  return { t: MESSAGES[locale], courses: c.data!, slots: s.data!, exams: e.data!, deadlines: d.data!, tasks: tk.data! };
}

export type Agenda = Awaited<ReturnType<typeof agendaFor>>;

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Every item as a calendar event. Reminders fire at the evening hour the day before. */
export function feedEvents(a: Agenda, today: string): FeedEvent[] {
  const { t } = a;
  const code = new Map(a.courses.map((c) => [c.id, c.code]));
  const hour = 19;
  // An all-day event starts at 00:00; the evening before at `hour` is (24 - hour) hours earlier.
  const eveningAllDay = (24 - hour) * 60;
  const eveningTimed = (time: string) => minutesOf(time) + (24 - hour) * 60;
  const out: FeedEvent[] = [];

  for (const s of a.slots) {
    const c = a.courses.find((x) => x.id === s.course_id);
    if (!c) continue;
    const from = c.start_date > addDays(today, -120) ? c.start_date : addDays(today, -120);
    let first = from;
    while (((new Date(first).getUTCDay() + 6) % 7) + 1 !== s.weekday) first = addDays(first, 1);
    out.push({ uid: `slot-${s.id}`, title: `${c.code} · ${c.title}`, date: first, time: s.start, end: s.end, location: s.room,
      weekly: { until: c.end_date ?? addDays(today, 180) } });
  }
  for (const e of a.exams) {
    const prefix = e.course_id ? `${code.get(e.course_id)} · ` : "";
    out.push({ uid: `exam-${e.id}`, title: `${prefix}${e.title}`, date: e.date, time: e.time || undefined, minutes: 180, location: e.room,
      alarm: { minutesBefore: e.time ? eveningTimed(e.time) : eveningAllDay, text: `${t.events.exam}: ${prefix}${e.title}` } });
    if (e.registration_opens && !e.enrolled) out.push({ uid: `reg-open-${e.id}`, title: `${t.events.regOpens}: ${prefix}${e.title}`, date: e.registration_opens,
      alarm: { minutesBefore: eveningAllDay, text: `${t.events.regOpens}: ${prefix}${e.title}` } });
    if (e.registration_closes && !e.enrolled) out.push({ uid: `reg-close-${e.id}`, title: `${t.events.regCloses}: ${prefix}${e.title}`, date: e.registration_closes,
      alarm: { minutesBefore: eveningAllDay, text: `${t.events.regCloses}: ${prefix}${e.title}` } });
  }
  // Nothing to remember the closing date by: a note ten days before the exam.
  for (const e of toEnrol(a.exams, today)) if (!e.registration_closes && addDays(e.date, -10) >= today) {
    const text = t.events.enrol(`${e.course_id ? `${code.get(e.course_id)} · ` : ""}${e.title}`);
    out.push({ uid: `enrol-${e.id}`, title: text, date: addDays(e.date, -10), alarm: { minutesBefore: eveningAllDay, text } });
  }
  for (const d of a.deadlines) {
    const prefix = d.course_id ? `${code.get(d.course_id)} · ` : "";
    out.push({ uid: `deadline-${d.id}`, title: `${prefix}${d.title}`, date: d.date, time: d.time || undefined, minutes: 60,
      alarm: { minutesBefore: d.time ? eveningTimed(d.time) : eveningAllDay, text: `${t.events.deadline}: ${prefix}${d.title}` } });
  }
  const study = new Map<string, number>();
  for (const k of a.tasks) if (k.date >= today) study.set(k.date, (study.get(k.date) ?? 0) + k.minutes);
  for (const [date, m] of study) out.push({ uid: `study-${date}`, title: t.events.study(m), date });
  return out;
}

