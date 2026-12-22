import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import { courses, nextExamByCourse } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { startSession } from "@/lib/feature-actions";
import { getT } from "@/lib/i18n";
import { SESSION_MINUTES } from "@/lib/session";
import { database } from "@/lib/db";
import { Empty, PageTitle } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.session.title };
}

export default async function Study({ searchParams }: { searchParams: Promise<{ course?: string; empty?: string }> }) {
  const { t } = await getT();
  const s = t.session, { course, empty } = await searchParams;
  const list = await courses();
  // The course with the nearest exam, unless one was asked for.
  const nearest = [...(await nextExamByCourse(todayISO())).values()].sort((a, b) => a.date.localeCompare(b.date))[0]?.course_id;
  const chosen = list.find((c) => c.id === Number(course))?.id ?? nearest ?? list[0]?.id;
  const { data: open } = await database().from("study_sessions").select("id").is("finished_at", null).gte("created_at", new Date(Date.now() - 12 * 3600_000).toISOString()).order("created_at", { ascending: false }).limit(1);

  return (
    <>
      <PageTitle title={s.title} sub={s.intro} />
      {!list.length && <Empty title={s.nothing}><Link className="link" href="/courses">{s.noCourses}</Link></Empty>}
      {empty && <div role="alert" className="callout callout-warn mb-6 max-w-xl"><p className="font-bold">{s.nothing}</p><p>{s.nothingHint}</p></div>}
      {open?.[0] && <p className="mb-6"><Link className="btn" href={`/study/${open[0].id}`}>{s.resume}</Link></p>}
      {list.length > 0 && (
        <form action={startSession} className="panel flex max-w-xl flex-col gap-5 p-5">
          <fieldset>
            <legend className="field mb-2">{s.minutes}</legend>
            <div className="flex flex-wrap gap-2">
              {SESSION_MINUTES.map((m) => (
                <label key={m} className="btn cursor-pointer has-[:checked]:bg-[var(--inverse)] has-[:checked]:text-[var(--on-inverse)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
                  <input type="radio" name="minutes" value={m} defaultChecked={m === 25} className="sr-only" />{s.min(m)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="field">{s.course}
            <select className="input" name="course" defaultValue={chosen}>
              {list.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton className="btn btn-primary">{s.start}</SubmitButton>
          </div>
        </form>
      )}
    </>
  );
}
