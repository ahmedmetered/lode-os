import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { courseMap, overdueTasks, tasksBetween, upcomingExams, profile } from "@/lib/data";
import { rebuildPlanAction } from "@/lib/actions";
import { addDays, cap, longDate, todayISO } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import TaskList, { CapacityBand } from "@/components/TaskList";
import { Empty, LineBadge, PageTitle, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.plan.kicker };
}

export default async function Planner() {
  const { t } = await getT();
  const today = todayISO();
  const exams = await upcomingExams(today);
  const last = exams.at(-1)?.date ?? addDays(today, 14);
  const tasks = await tasksBetween(today, last);
  const overdue = await overdueTasks(today);
  const cmap = await courseMap();
  const daily = (await profile())?.daily_minutes ?? 120;
  const byDay = new Map<string, typeof tasks>();
  for (const x of tasks) byDay.set(x.date, [...(byDay.get(x.date) ?? []), x]);
  const examOn = new Map(exams.map((e) => [e.date, e]));
  const doneAll = tasks.filter((x) => x.done).length;

  return (
    <>
      <PageTitle title={t.plan.title} sub={t.plan.intro}>
        <form action={rebuildPlanAction}><SubmitButton className="btn btn-small">{t.plan.replan}</SubmitButton></form>
        <Link className="btn btn-small" href="/settings">{t.plan.perDay(Math.round(daily / 6) / 10)}</Link>
      </PageTitle>

      {exams.length === 0 ? (
        <Empty title={t.plan.none}><Link className="link hit" href="/exams">{t.plan.noneCta}</Link></Empty>
      ) : (
        <>
          <div className="mb-8 flex items-center gap-4">
            <p className="num text-[1.05rem] font-extrabold">{t.plan.progress(doneAll, tasks.length)}</p>
            <div className="bar max-w-xs flex-1"><span style={{ width: `${tasks.length ? (doneAll / tasks.length) * 100 : 0}%`, background: "var(--go)" }} /></div>
          </div>
          {overdue.length > 0 && (
            <section className="callout callout-warn mb-10 p-5" aria-labelledby="overdue">
              <h2 id="overdue" className="font-extrabold">{t.plan.overdueTitle}</h2>
              <p className="mb-2 text-[0.92rem]">{t.plan.overdueHint}</p>
              <div className=" bg-[var(--ground)] px-4 text-[var(--ink)]"><TaskList tasks={overdue} courses={cmap} t={t} showDate /></div>
            </section>
          )}
          <ol className="flex flex-col gap-10">
            {[...new Set([...byDay.keys(), ...examOn.keys()])].sort().map((d) => {
              const ts = byDay.get(d) ?? [];
              const mins = ts.reduce((a, x) => a + x.minutes, 0);
              const exam = examOn.get(d);
              const c = exam?.course_id ? cmap.get(exam.course_id) : undefined;
              return (
                <li key={d} id={d} className="scroll-mt-24">
                  <SectionHead aside={ts.length ? `${mins}/${daily} min${mins > daily ? t.plan.over : ""}` : undefined}>
                    {d === today ? t.plan.todayPrefix : ""}{cap(longDate(d, t.intl))}
                  </SectionHead>
                  {exam && (
                    <p className="mb-2 flex items-center gap-3 bg-[var(--inverse)] px-4 py-3 font-extrabold text-[var(--on-inverse)]">
                      {c && <LineBadge code={c.code} color={c.color} />} {t.plan.examOn(exam.title, exam.time)}
                    </p>
                  )}
                  {ts.length > 0 && (
                    <>
                      <CapacityBand tasks={ts} daily={daily} label={`${mins}/${daily} min`} />
                      <TaskList tasks={ts} courses={cmap} t={t} />
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}
