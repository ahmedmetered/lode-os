import Link from "next/link";
import { courseMap, exams, slots, tasksBetween } from "@/lib/data";
import { addDays, dayMonthYear, dayShort, mondayOf, parseISO, todayISO } from "@/lib/dates";
import { onLine } from "@/lib/lines";
import { getT } from "@/lib/i18n";
import { PageTitle } from "@/components/ui";
import { ArrowLeft, ArrowRight } from "@/components/icons";

export async function generateMetadata() {
  return { title: (await getT()).t.nav.calendar };
}

const HOURS = { from: 8, to: 20 };
const ROW = 46; // px per hour

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export default async function Calendar({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { t } = await getT();
  const today = todayISO();
  const w = (await searchParams).week;
  const monday = mondayOf(w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const sunday = days[6];
  const cmap = await courseMap();
  const weekSlots = await slots();
  const weekExams = (await exams()).filter((e) => e.date >= monday && e.date <= sunday);
  const weekTasks = await tasksBetween(monday, sunday);
  const hours = HOURS.to - HOURS.from;

  return (
    <>
      <PageTitle title={t.calendar.weekOf(dayMonthYear(monday, t.intl))}>
        <Link className="btn btn-small" href={`/calendar?week=${addDays(monday, -7)}`} aria-label={t.calendar.prev}><ArrowLeft size={16} /></Link>
        <Link className="btn btn-small" href="/calendar">{t.calendar.thisWeek}</Link>
        <Link className="btn btn-small" href={`/calendar?week=${addDays(monday, 7)}`} aria-label={t.calendar.next}><ArrowRight size={16} /></Link>
      </PageTitle>

      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={t.nav.calendar}>
        <div className="grid min-w-[54rem]" style={{ gridTemplateColumns: "3.5rem repeat(7, minmax(0, 1fr))" }}>
          <div />
          {days.map((d, i) => {
            const isToday = d === today;
            const isSunday = i === 6;
            return (
              <div key={d} className={`border-b-4 px-2 pb-2 ${isToday ? "border-[var(--rule-strong)]" : "border-transparent"}`}>
                <p className={`text-[0.8rem] font-extrabold uppercase tracking-[0.06em] ${isSunday ? "text-[var(--stop-ink)]" : "text-[var(--ink-3)]"}`}>{dayShort(i + 1, t.intl)}</p>
                <p className={`num text-[2rem] font-extrabold leading-none ${isSunday ? "text-[var(--stop-ink)]" : ""}`}>{parseISO(d).getUTCDate()}</p>
              </div>
            );
          })}

          {/* all-day row: exams and the day's study load */}
          <div className="t-meta border-b border-[var(--rule)] py-2 pr-2 text-right text-[0.8rem] font-bold uppercase">{t.calendar.allDay}</div>
          {days.map((d) => {
            const ex = weekExams.filter((e) => e.date === d);
            const ts = weekTasks.filter((x) => x.date === d);
            const mins = ts.reduce((a, x) => a + x.minutes, 0);
            const done = ts.filter((x) => x.done).length;
            return (
              <div key={d} className="flex min-h-14 flex-col gap-1 border-b border-l border-[var(--rule)] p-1.5">
                {ex.map((e) => {
                  const c = e.course_id ? cmap.get(e.course_id) : undefined;
                  return (
                    <Link key={e.id} href="/exams" className="flex min-h-6 items-center rounded-[8px] bg-[var(--inverse)] px-1.5 py-1 text-[0.8rem] font-extrabold leading-tight text-[var(--on-inverse)]">
                      {t.calendar.exam} · {c?.code ?? e.title}{e.time && ` ${e.time}`}
                    </Link>
                  );
                })}
                {ts.length > 0 && (
                  <Link href={`/planner#${d}`} className="num flex min-h-6 items-center rounded-[8px] border-2 border-[var(--ink)] px-1.5 py-0.5 text-[0.8rem] font-bold leading-tight">
                    {t.calendar.study(Math.round(mins / 6) / 10, done, ts.length)}
                  </Link>
                )}
              </div>
            );
          })}

          {/* timed grid */}
          <div className="relative" style={{ height: hours * ROW }}>
            {Array.from({ length: hours }, (_, h) => (
              <span key={h} className="t-meta num absolute right-2 text-[0.8rem]" style={{ top: h * ROW - 7 }}>
                {h > 0 ? `${HOURS.from + h}:00` : ""}
              </span>
            ))}
          </div>
          {days.map((d, i) => (
            <div key={d} className={`relative border-l border-[var(--rule)] ${d === today ? "bg-[var(--panel)]" : ""}`} style={{ height: hours * ROW }}>
              {Array.from({ length: hours }, (_, h) => (
                <div key={h} className="absolute inset-x-0 border-t border-[var(--rule)]" style={{ top: h * ROW, opacity: 0.6 }} />
              ))}
              {weekSlots
                .filter((s) => s.weekday === i + 1)
                .filter((s) => {
                  const c = cmap.get(s.course_id);
                  return c && c.start_date <= d && (!c.end_date || c.end_date >= d);
                })
                .map((s) => {
                  const c = cmap.get(s.course_id)!;
                  const top = ((toMin(s.start) - HOURS.from * 60) / 60) * ROW;
                  const height = Math.max(24, ((toMin(s.end) - toMin(s.start)) / 60) * ROW - 3);
                  return (
                    <Link
                      key={s.id}
                      href={`/courses/${c.id}`}
                      className="absolute inset-x-1 overflow-hidden rounded-[10px] px-2 py-1.5 text-[0.8rem] leading-tight"
                      style={{ top, height, background: c.color, color: onLine(c.color) }}
                    >
                      <span className="block text-[0.92rem] font-extrabold">{c.code}</span>
                      <span className="num block font-semibold">{s.start}-{s.end}</span>
                      {s.room && <span className="block">{s.room}</span>}
                    </Link>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
      {weekSlots.length === 0 && <p className="muted mt-5">{t.calendar.noSlots}</p>}
    </>
  );
}
