import Link from "next/link";
import {
  activeLectures, allLectures, courseMap, deadlines, courses, nextExamByCourse, overdueTasks, profile, slots, studiedLectures, tasksOn, upcomingExams,
} from "@/lib/data";
import { cap, daysBetween, longDate, shortDate, todayISO, weekday } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import { setEnrolled } from "@/lib/actions";
import { WARN_DAYS, daysToEnrol, toEnrol as stillToEnrol } from "@/lib/enrolment";
import SubmitButton from "@/components/SubmitButton";
import { Empty, LineBadge, PageTitle, SectionHead, isWorking } from "@/components/ui";
import TaskList, { CapacityBand } from "@/components/TaskList";
import CourseProgress, { ProgressLegend } from "@/components/CourseProgress";
import LiveRefresh from "@/components/LiveRefresh";
import Deadlines from "@/components/Deadlines";
import { ArrowRight } from "@/components/icons";

/** Lode opens on today. */
export default async function Today() {
  const { t } = await getT();
  const today = todayISO();
  const cmap = await courseMap();
  const all = await courses();
  const nextExam = await nextExamByCourse(today);
  const studied = await studiedLectures();
  const todaySlots = (await slots())
    .filter((s) => s.weekday === weekday(today))
    .filter((s) => {
      const c = cmap.get(s.course_id);
      return c && c.start_date <= today && (!c.end_date || c.end_date >= today);
    });
  const tasks = await tasksOn(today);
  const overdue = await overdueTasks(today);
  const active = await activeLectures();
  const daily = (await profile())?.daily_minutes ?? 120;
  const allL = await allLectures();
  const found = (await deadlines()).filter((d) => d.status === "suggested" && d.date >= today).slice(0, 5);
  const planned = tasks.reduce((a, x) => a + x.minutes, 0);
  const toEnrol = stillToEnrol(await upcomingExams(today), today).filter((e) => daysToEnrol(e, today)! <= WARN_DAYS);

  return (
    <>
      <LiveRefresh active={active.some((l) => isWorking(l.state))} />
      <PageTitle title={cap(longDate(today, t.intl))}>{all.length > 0 && <Link className="btn btn-primary" href="/study">{t.session.title}</Link>}</PageTitle>

      {toEnrol.length > 0 && (
        <section aria-labelledby="enrol" className="callout callout-warn mb-10 max-w-3xl p-5">
          <h2 id="enrol" className="t-title">{t.exams2.warnTitle(toEnrol.length)}</h2>
          <ul className="mt-2">
            {toEnrol.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-current/20 py-2 first:border-t-0">
                <span className="min-w-0 font-semibold">{e.course_id && `${cmap.get(e.course_id)?.code} · `}{e.title}
                  <span className="block text-[0.92rem] font-normal">{cap(longDate(e.date, t.intl))}, {t.exams2.inDays(daysBetween(today, e.date))}{e.registration_closes && ` · ${t.exams2.closes(shortDate(e.registration_closes, t.intl))}`}</span></span>
                <form action={setEnrolled}>
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="enrolled" value="1" />
                  <SubmitButton className="btn btn-small" aria-label={`${t.exams2.setEnrolled}: ${e.title}`}>{t.exams2.setEnrolled}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[0.92rem]">{t.exams2.warnHint}</p>
        </section>
      )}

      <section aria-labelledby="lines" className="mb-12">
        <SectionHead id="lines" aside={all.length ? <span className="hidden md:block"><ProgressLegend t={t} /></span> : undefined}>{t.line.yourLines}</SectionHead>
        {all.length ? (
          <ul className="flex flex-col">
            {all.map((c) => (
              <li key={c.id} className="border-b border-[var(--rule)] py-4 last:border-b-0">
                <CourseProgress course={c} lectures={allL.filter((l) => l.course_id === c.id)} studied={studied} exam={nextExam.get(c.id)} today={today} t={t} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty title={t.line.noCourses}>
            {t.line.noCoursesHint} <Link className="link" href="/courses">{t.nav.addCourse}</Link>
          </Empty>
        )}
      </section>

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[1.45fr_1fr]">
        <section aria-labelledby="study">
          <SectionHead id="study" aside={tasks.length ? `${planned} / ${daily} min` : undefined}>{t.today.study}</SectionHead>
          {tasks.length > 0 && (
            <div className="mb-1">
              <CapacityBand tasks={tasks} daily={daily} label={`${planned} / ${daily} min`} />
            </div>
          )}
          {tasks.length ? (
            <TaskList tasks={tasks} courses={cmap} t={t} />
          ) : nextExam.size ? (
            <p className="muted py-3">
              {t.today.nothingWithExams} <Link className="link" href="/planner">{t.today.seePlan}</Link>
            </p>
          ) : (
            <p className="muted py-3">
              {t.today.nothingNoExams} <Link className="link" href="/exams">{t.today.addExams}</Link>
            </p>
          )}
          {overdue.length > 0 && (
            <Link href="/planner" className="mt-4 flex items-center justify-between gap-3 callout callout-warn font-semibold">
              <span>{t.today.overdue(overdue.length)}</span>
              <span className="flex items-center gap-1.5 font-extrabold">{t.today.replan} <ArrowRight size={16} /></span>
            </Link>
          )}
        </section>

        <div className="flex flex-col gap-10">
          {found.length > 0 && (
            <section aria-labelledby="found">
              <SectionHead id="found">{t.deadlines.title}</SectionHead>
              <p className="muted -mt-1 mb-2 text-[0.92rem]">{t.deadlines.intro}</p>
              <Deadlines items={found} courses={cmap} t={t} />
            </section>
          )}
          <section aria-labelledby="today-lectures">
            <SectionHead id="today-lectures">{t.today.lectures}</SectionHead>
            {todaySlots.length ? (
              <ul>
                {todaySlots.map((s) => {
                  const c = cmap.get(s.course_id)!;
                  return (
                    <li key={s.id} className="grid grid-cols-[5.5rem_auto_1fr] items-center gap-3 border-b border-[var(--rule)] py-3 last:border-b-0">
                      <span className="num text-[1.05rem] font-extrabold">{s.start}</span>
                      <LineBadge code={c.code} color={c.color} href={`/courses/${c.id}`} />
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">{c.title}</span>
                        {s.room && <span className="t-meta ml-2">{s.room}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted py-3">{t.today.noLectures}</p>
            )}
          </section>

          {active.length > 0 && (
            <section aria-labelledby="processing">
              <SectionHead id="processing">{t.today.inProgress}</SectionHead>
              <ul>
                {active.map((l) => (
                  <li key={l.id} className="border-b border-[var(--rule)] py-3 last:border-b-0">
                    <Link href={`/courses/${l.course_id}/lectures/${l.id}`} className="grid grid-cols-[auto_4rem_1fr] items-center gap-3">
                      <LineBadge code={l.code} color={l.color} />
                      <span className="h-2.5 overflow-hidden rounded-full bg-[var(--panel-2)]" aria-hidden>
                        <span className="bar-fill block h-full rounded-full" style={{ background: l.color, width: `${Math.max(8, Math.round((l.progress ?? 0.1) * 100))}%` }} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{t.weekLecture(l.week, l.ord)}</span>
                        <span className="t-meta num block">{t.state[l.state]}{isWorking(l.state) && l.progress != null ? ` · ${Math.round(l.progress * 100)}%` : ""}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
