import Link from "next/link";
import { notFound } from "next/navigation";
import { course as getCourse, exams } from "@/lib/data";
import { cap, daysBetween, longDate, todayISO } from "@/lib/dates";
import { scoreToGrade } from "@/lib/grading";
import { getT } from "@/lib/i18n";
import { courseProgress } from "@/lib/progress";
import type { Level } from "@/lib/readiness";
import { Countdown, Empty, LineBadge, PageTitle } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.ready.title };
}

const LOOK: Record<Level, string> = { weak: "tag-bad", none: "tag-work", fair: "tag-wait", strong: "tag-ok" };

/** One exam: how each of its topics stands, the ones that need work first. */
export default async function Ready({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const id = Number((await params).id), r = t.ready, today = todayISO();
  const e = (await exams()).find((x) => x.id === id);
  if (!e) notFound();
  const c = e.course_id ? await getCourse(e.course_id) : undefined;
  const p = c && (await courseProgress(c));
  const strong = p ? p.topics.filter((x) => x.level === "strong").length : 0;
  const refs = new Map(p?.lectures.map((l) => [l.id, t.weekLectureShort(l.week, l.ord)]));

  return (
    <>
      <PageTitle title={r.title} sub={<span className="flex flex-wrap items-center gap-x-3 gap-y-2">{c && <LineBadge code={c.code} color={c.color} href={`/courses/${c.id}`} />}<span className="font-semibold">{e.title} · {cap(longDate(e.date, t.intl))}</span></span>}>
        {e.date >= today && <Countdown days={daysBetween(today, e.date)} t={t} />}
      </PageTitle>
      {!c && <Empty title={r.none}>{r.noCourse}</Empty>}
      {c && !p!.topics.length && <Empty title={r.none}>{r.noneHint}</Empty>}
      {c && p!.topics.length > 0 && (
        <div className="max-w-3xl">
          <p className="muted mb-6 text-[1.02rem]">{r.intro}</p>
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <p className="num text-[1.5rem] font-extrabold">{r.summary(strong, p!.topics.length)}</p>
            <Link className="btn btn-primary" href={`/study?course=${c.id}`}>{t.session.title}</Link>
          </div>
          {!p!.hasPack && <p className="callout mb-6"><Link className="link" href={`/courses/${c.id}/exam`}>{r.noPack}</Link></p>}
          <ul>
            {p!.topics.map((x, i) => {
              const facts = [
                x.papers ? r.asked(x.papers) : "",
                x.average !== null ? r.marks(x.marks, scoreToGrade(x.average) === null ? r.fail : `${scoreToGrade(x.average)}/30`) : "",
                x.cardsSeen ? r.cards(x.cardsKnown, x.cardsSeen) : "",
                x.cards > x.cardsSeen ? r.unseen(x.cards - x.cardsSeen) : "",
              ].filter(Boolean);
              return (
                <li key={i} className="grid gap-x-5 gap-y-1.5 border-t border-[var(--rule)] py-4 sm:grid-cols-[8.5rem_1fr]">
                  <p><span className={`tag ${LOOK[x.level]}`}>{r.levels[x.level]}</span></p>
                  <div className="min-w-0">
                    <h2 className="break-words text-[1.06rem] font-bold">{x.name}</h2>
                    {facts.length > 0 && <p className="t-meta num">{cap(facts.join(" · "))}</p>}
                    <p className="flex flex-wrap gap-x-3 text-[0.92rem]">
                      {x.lectures.length ? x.lectures.map((l) => <Link key={l} className="link hit" href={`/courses/${c.id}/lectures/${l}`}>{refs.get(l)}</Link>) : <span className="muted">{r.noLecture}</span>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <details className="mt-6">
            <summary className="cursor-pointer py-2.5 font-bold">{r.how}</summary>
            <p className="muted max-w-[62ch]">{r.rules}</p>
          </details>
        </div>
      )}
    </>
  );
}
