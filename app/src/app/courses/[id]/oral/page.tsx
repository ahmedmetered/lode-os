import Link from "next/link";
import { notFound } from "next/navigation";
import { course as getCourse, lectures } from "@/lib/data";
import { database } from "@/lib/db";
import { claudeConnected } from "@/lib/claude-auth";
import { cap, shortDate } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import { MESSAGES } from "@/lib/messages";
import type { OralAnswer, OralQuestion } from "@/lib/oral";
import CourseHeader from "@/components/CourseHeader";
import AskClaude from "@/components/AskClaude";
import { Empty, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.oral.title };
}

/** The same line each time a given exam is shown, so a reload doesn't change the verdict. */
const lineFor = (lines: string[], seed: number) => lines[seed % lines.length] ?? "";

export default async function Oral({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const { t } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const sb = database();
  const sid = Number((await searchParams).s) || null;
  const claude = Boolean(await claudeConnected(c.user_id));

  if (sid) {
    const { data: s } = await sb.from("oral_sessions").select("*").eq("id", sid).eq("course_id", c.id).eq("state", "done").maybeSingle();
    if (!s) notFound();
    const questions = s.questions as unknown as OralQuestion[];
    const answers = s.answers as unknown as OralAnswer[];
    const lang = s.language as "it" | "en";
    const tx = MESSAGES[lang].oral;
    return (
      <>
        <CourseHeader course={c} current="/oral" t={t} />
          <div className="max-w-3xl">
            <section aria-labelledby="verdict" className={`callout mb-10 p-6 ${s.grade === null ? "callout-bad" : ""}`}>
              <p className="t-head">{t.oral.result}</p>
              <h2 id="verdict" className="t-display num mt-2">{s.grade === null ? t.oral.failed : t.oral.grade(s.grade, s.lode)}</h2>
              <p className="t-meta num mt-1">{t.oral.average(Number(s.average ?? 0).toLocaleString(t.intl, { maximumFractionDigits: 1 }))}</p>
              <p className="mt-3 text-[1.06rem] font-semibold italic">“{lineFor(s.grade === null ? tx.lines.fail : s.lode ? tx.lines.lode : tx.lines.pass, s.id)}”</p>
            </section>
            <ol className="flex flex-col">
              {answers.map((a, i) => (
                <li key={i} className="border-b border-[var(--rule)] py-5">
                  <p className="t-meta">{a.followup ? t.oral.followup : t.oral.question(a.qi + 1, questions.length)} · <span className="num">{t.oral.score(a.score)}</span></p>
                  <p className="mt-1 font-bold" lang={lang}>{a.question}</p>
                  <p className="muted mt-2" lang={lang}>{a.answer}</p>
                  <p className="mt-2 italic">“{a.comment}”</p>
                  {a.missing.length > 0 && <p className="mt-1"><span className="font-bold">{t.oral.missing}:</span> {a.missing.join("; ")}</p>}
                  {!a.followup && <p className="t-meta mt-1">{t.oral.where}: {questions[a.qi]?.ref}</p>}
                </li>
              ))}
            </ol>
            <Link className="btn btn-primary mt-8" href={`/courses/${c.id}/oral`}>{t.oral.again}</Link>
          </div>
      </>
    );
  }

  const ready = (await lectures(c.id)).filter((l) => l.state === "ready");
  const { data: past } = await sb.from("oral_sessions").select("id, state, grade, lode, average, created_at, lecture_id")
    .eq("course_id", c.id).eq("state", "done").order("created_at", { ascending: false }).limit(20);
  const title = new Map(ready.map((l) => [l.id, `${t.weekLecture(l.week, l.ord)} · ${l.title}`]));
  return (
    <>
      <CourseHeader course={c} current="/oral" t={t} />
      <p className="muted mb-6 max-w-[62ch] text-[1.02rem]">{t.oral.intro}</p>
      {ready.length ? <AskClaude say={t.ownClaude.say.oral(c.code, c.id)} connected={claude} t={t} title={t.oral.start} hint={t.ownClaude.oralHint} className="mb-12" /> : <div className="mb-12 max-w-3xl"><Empty title={t.course.noLectures} /></div>}
      <SectionHead>{t.oral.history}</SectionHead>
      {!past?.length && <Empty title={t.oral.none}>{t.oral.noneHint}</Empty>}
      <ul className="max-w-3xl">
        {past?.map((s) => (
          <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-[var(--rule)] py-3">
            <Link className="link hit font-bold" href={`/courses/${c.id}/oral?s=${s.id}`}>
              {cap(shortDate(s.created_at.slice(0, 10), t.intl))} · {s.lecture_id ? title.get(s.lecture_id)?.slice(0, 60) ?? "" : t.oral.allLectures}
            </Link>
            <span className={`num font-extrabold ${s.grade === null ? "text-[var(--stop-ink)]" : ""}`}>
              {s.grade === null ? t.oral.failed : t.oral.grade(s.grade, s.lode)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
