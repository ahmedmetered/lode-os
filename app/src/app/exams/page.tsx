import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { courseMap, courses, exams } from "@/lib/data";
import { addExam, deleteExam, setEnrolled } from "@/lib/actions";
import { cap, daysBetween, longDate, shortDate, todayISO } from "@/lib/dates";
import type { Messages } from "@/lib/messages";
import { getT } from "@/lib/i18n";
import { Countdown, Empty, LineBadge, PageTitle, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.exams.title };
}

export default async function Exams() {
  const { t } = await getT();
  const today = todayISO();
  const cmap = await courseMap();
  const list = await exams();
  const upcoming = list.filter((e) => e.date >= today);
  const past = list.filter((e) => e.date < today).reverse();

  return (
    <>
      <PageTitle title={t.exams.title} />
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_23rem]">
        <section aria-label={t.exams.title}>
          {upcoming.length === 0 && <Empty title={t.exams.none}>{t.exams.noneHint}</Empty>}
          <ul>
            {upcoming.map((e) => {
              const c = e.course_id ? cmap.get(e.course_id) : undefined;
              return (
                <li key={e.id} className="grid grid-cols-[5.5rem_1fr] items-center gap-x-4 gap-y-3 border-b sm:grid-cols-[6.5rem_1fr_auto] border-[var(--rule)] py-5">
                  <Countdown days={daysBetween(today, e.date)} t={t} />
                  <div className="min-w-0">
                    <div className="flex items-start gap-2">
                      {c && <LineBadge code={c.code} color={c.color} href={`/courses/${c.id}`} />}
                      <p className="line-clamp-2 text-[1.15rem] font-extrabold leading-tight">{e.title}</p>
                    </div>
                    <p className="muted mt-1 text-[0.92rem]">
                      {cap(longDate(e.date, t.intl))}{e.time && ` · ${e.time}`}{e.room && ` · ${e.room}`} · {t.exams.kinds[e.kind] ?? e.kind}
                    </p>
                    {(e.registration_opens || e.registration_closes) && !e.enrolled && <Registration e={e} today={today} t={t} />}
                    {e.enrolled !== null && (
                      <form action={setEnrolled} className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="enrolled" value={e.enrolled ? "0" : "1"} />
                        <span className={`rounded-full px-2.5 py-0.5 text-[0.92rem] font-bold ${e.enrolled ? "border-2 border-[var(--go)]" : "bg-[var(--warn-bg)] text-[var(--warn-ink)]"}`}>
                          {e.enrolled ? t.exams2.enrolled : t.exams2.notEnrolled}{e.enrolled_checked && ` · ${t.exams2.seen(shortDate(e.enrolled_checked, t.intl))}`}
                        </span>
                        <SubmitButton className="link hit text-[0.92rem] font-semibold">{e.enrolled ? t.exams2.setNot : t.exams2.setEnrolled}</SubmitButton>
                      </form>
                    )}
                    {e.notes && <p className="t-meta mt-1">{e.notes}</p>}
                  </div>
                  <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-auto">
                  {c && <Link className="btn btn-small" href={`/exams/${e.id}`} aria-label={`${t.ready.link} ${e.title}`}>{t.ready.link}</Link>}
                  <form action={deleteExam}>
                    <input type="hidden" name="id" value={e.id} />
                    <SubmitButton className="btn btn-small" aria-label={t.exams.removeLabel(e.title)}>{t.exams.remove}</SubmitButton>
                  </form>
                  </div>
                </li>
              );
            })}
          </ul>
          {past.length > 0 && (
            <div className="mt-10">
              <SectionHead>{t.exams.past}</SectionHead>
              <ul className="muted text-[0.92rem]">
                {past.map((e) => <li key={e.id} className="py-1">{cap(longDate(e.date, t.intl))} · {e.title}</li>)}
              </ul>
            </div>
          )}
        </section>

        <ActionForm action={addExam} clear className="panel flex flex-col gap-4 p-5 lg:sticky lg:top-8 lg:self-start" aria-labelledby="add-exam">
          <h2 id="add-exam" className="t-title">{t.exams.add}</h2>
          <label className="field">{t.exams.course}
            <select className="input" name="course_id" defaultValue={(await courses())[0]?.id ?? ""}>
              {(await courses()).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
              <option value="">{t.exams.notLinked}</option>
            </select>
          </label>
          <label className="field">{t.exams.name}<input className="input" name="title" placeholder={t.exams.namePh} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="field">{t.exams.date}<input className="input" type="date" name="date" required /></label>
            <label className="field">{t.exams.time}<input className="input" type="time" name="time" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="field">{t.exams.kind}
              <select className="input" name="kind" defaultValue="written">
                {Object.entries(t.exams.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field">{t.exams.room}<input className="input" name="room" /></label>
          </div>
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="field mb-2">{t.exams2.registration}</legend>
            <label className="field">{t.exams2.regOpens}<input className="input num" type="date" name="registration_opens" /></label>
            <label className="field">{t.exams2.regCloses}<input className="input num" type="date" name="registration_closes" /></label>
          </fieldset>
          <label className="field">{t.exams.notes}<textarea className="input" name="notes" rows={2} placeholder={t.exams.notesPh} /></label>
          <SubmitButton className="btn btn-primary">{t.exams.submit}</SubmitButton>
        </ActionForm>
      </div>
    </>
  );
}

/** The registration window under an exam: open now (stands out), opening soon, or the dates. */
function Registration({ e, today, t }: { e: { registration_opens: string | null; registration_closes: string | null }; today: string; t: Messages }) {
  const open = (!e.registration_opens || e.registration_opens <= today) && (!e.registration_closes || e.registration_closes >= today);
  const range = t.exams2.regWindow(e.registration_opens ? shortDate(e.registration_opens, t.intl) : "…", e.registration_closes ? shortDate(e.registration_closes, t.intl) : "…");
  if (e.registration_closes && e.registration_closes < today) return <p className="t-meta mt-1">{range}</p>;
  return (
    <p className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[0.92rem] font-bold ${open ? "bg-[var(--warn-bg)] text-[var(--warn-ink)]" : "text-[var(--ink-2)]"}`}>
      {open ? `${t.exams2.regOpen} · ${range}` : t.exams2.regSoon(shortDate(e.registration_opens!, t.intl))}
    </p>
  );
}
