import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import { courses } from "@/lib/data";
import { database } from "@/lib/db";
import { markStudied } from "@/lib/feature-actions";
import { adminItems, bullets, plain, readNotes } from "@/lib/notes";
import { addDays, cap, longDate, todayISO } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import { Empty, LineBadge, Markdown, PageTitle } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.missed.title };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The lectures in a period that aren't studied yet, condensed: topics, announcements, exam tips. */
export default async function Missed({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; course?: string }> }) {
  const { t } = await getT();
  const sp = await searchParams;
  const today = todayISO();
  const to = sp.to && ISO.test(sp.to) ? sp.to : today;
  const from = sp.from && ISO.test(sp.from) ? sp.from : addDays(to, -14);
  const list = await courses();
  const cmap = new Map(list.map((c) => [c.id, c]));
  const sb = database();
  let q = sb.from("lectures").select("id, course_id, week, ord, date, title, notes_md").eq("state", "ready").gte("date", from).lte("date", to).order("date");
  if (sp.course) q = q.eq("course_id", Number(sp.course));
  const { data: ls } = await q;
  const ids = (ls ?? []).map((l) => l.id);
  const { data: tasks } = ids.length
    ? await sb.from("study_tasks").select("lecture_id, done").eq("kind", "first_pass").in("lecture_id", ids)
    : { data: [] as { lecture_id: number | null; done: boolean }[] };
  const done = new Set((tasks ?? []).filter((x) => x.done).map((x) => x.lecture_id));
  const planned = new Set((tasks ?? []).map((x) => x.lecture_id));
  const missed = (ls ?? []).filter((l) => !done.has(l.id));

  return (
    <>
      <PageTitle title={t.missed.title} />
      <p className="muted mb-8 max-w-[62ch] text-[1.02rem]">{t.missed.intro}</p>
      <form className="mb-10 grid max-w-3xl gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <label className="field">{t.missed.from}<input className="input num" type="date" name="from" defaultValue={from} /></label>
        <label className="field">{t.missed.to}<input className="input num" type="date" name="to" defaultValue={to} /></label>
        <label className="field">{t.missed.course}
          <select className="input" name="course" defaultValue={sp.course ?? ""}>
            <option value="">{t.search.allCourses}</option>
            {list.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
          </select>
        </label>
        <button className="btn">{t.missed.show}</button>
      </form>
      {!missed.length && <Empty title={t.missed.none}>{t.missed.noneHint}</Empty>}
      <div className="flex max-w-3xl flex-col gap-10">
        {missed.map((l) => {
          const c = cmap.get(l.course_id)!;
          const n = readNotes(l.notes_md);
          const topics = n ? bullets(n.sections[1]).slice(1, 7).map(plain) : [];
          const news = n ? adminItems(n) : [];
          const tips = n?.sections[5]?.trim();
          return (
            <article key={l.id} className="border-l border-[var(--rule)] pl-5" aria-labelledby={`m${l.id}`}>
              <p className="flex items-center gap-3">
                <LineBadge code={c.code} color={c.color} />
                <span className="t-meta num">{t.week(l.week)} · {cap(longDate(l.date, t.intl))}</span>
              </p>
              <h2 id={`m${l.id}`} className="t-title mt-2">{l.title}</h2>
              {topics.length > 0 && (
                <section className="mt-4">
                  <h3 className="t-meta mb-1">{t.missed.covered}</h3>
                  <ul className="list-disc pl-5">{topics.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </section>
              )}
              {news.length > 0 && (
                <section className="callout callout-warn mt-4">
                  <h3 className="mb-1 font-extrabold">{t.missed.changes}</h3>
                  <ul className="list-disc pl-5">{news.map((x, i) => <li key={i}>{plain(x)}</li>)}</ul>
                </section>
              )}
              {tips && (
                <details className="mt-4">
                  <summary className="cursor-pointer py-2.5 font-bold">{t.missed.tips}</summary>
                  <div className="mt-2"><Markdown compact>{tips}</Markdown></div>
                </details>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={`/courses/${c.id}/lectures/${l.id}`} className="btn btn-small">{t.missed.open}</Link>
                {planned.has(l.id) && (
                  <form action={markStudied}>
                    <input type="hidden" name="id" value={l.id} />
                    <SubmitButton className="btn btn-small">{t.missed.markStudied}</SubmitButton>
                  </form>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
