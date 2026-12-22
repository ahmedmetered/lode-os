import Link from "next/link";
import { notFound } from "next/navigation";
import { course as getCourse } from "@/lib/data";
import { database } from "@/lib/db";
import { readablePapers, type PackMock, type PackPaper, type PackTopic } from "@/lib/exam-pack";
import { cap, longDate, shortDate } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import AskClaude from "@/components/AskClaude";
import { claudeConnected } from "@/lib/claude-auth";
import CourseHeader from "@/components/CourseHeader";
import PastPaperUpload from "@/components/PastPaperUpload";
import LiveRefresh from "@/components/LiveRefresh";
import QuestionList from "@/components/QuestionList";
import { Empty, Markdown, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.examPack.title };
}

export default async function ExamPack({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pack?: string }> }) {
  const { t, locale } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const x = t.examPack, wanted = Number((await searchParams).pack);
  const sb = database();
  const [{ data: packs }, papers] = await Promise.all([
    sb.from("exam_packs").select("*").eq("course_id", c.id).order("created_at", { ascending: false }).limit(20),
    readablePapers(sb, c.id),
  ]);
  const ready = (packs ?? []).filter((p) => p.state === "ready");
  const pack = ready.find((p) => p.id === wanted) ?? ready[0];
  const { data: qs } = pack ? await sb.from("questions").select("id, lecture_id, prompt, answer, ref").eq("exam_pack_id", pack.id).order("id") : { data: [] };
  const { data: attempts } = qs?.length ? await sb.from("question_attempts").select("question_id, score, grade, feedback, steps").in("question_id", qs.map((q) => q.id)).order("created_at", { ascending: false }) : { data: [] };
  const claude = Boolean(await claudeConnected(c.user_id));
  const { data: left } = qs?.length ? await sb.from("answers_waiting").select("question_id, answer").in("question_id", qs.map((q) => q.id)) : { data: [] };
  const topics = (pack?.topics ?? []) as unknown as PackTopic[], used = (pack?.papers ?? []) as unknown as PackPaper[], mock = pack?.mock as unknown as PackMock | undefined;
  const total = papers.ready.length + papers.waiting + papers.unreadable.length;

  return (
    <>
      <CourseHeader course={c} current="/exam" t={t} />
      <LiveRefresh always active={papers.waiting > 0} every={5000} />
      <p className="muted mb-6 max-w-[62ch] text-[1.02rem]">{x.intro}</p>

      <section aria-label={t.practice.pastPapers} className="panel mb-12 max-w-3xl p-5">
            <p className="mb-1 font-bold">{x.papers(total)}</p>
            {total === 0 && <p className="muted mb-4">{x.noPapers}</p>}
            {papers.waiting > 0 && <p role="status" className="muted mb-2">{x.reading(papers.waiting)}</p>}
            {papers.unreadable.length > 0 && <p className="muted mb-2 break-words">{x.unreadable(papers.unreadable.join(", "))}</p>}
            {papers.ready.length === 1 && <p className="muted mb-2">{x.onlyOne}</p>}
            <div className="mt-4"><PastPaperUpload courseId={c.id} locale={locale} /></div>
      </section>

      {papers.ready.length > 0 && <AskClaude say={t.ownClaude.say.pack(c.code, c.id)} connected={claude} t={t} title={pack ? x.again : x.make} className="mb-12" />}
      {!pack && total > 0 && <Empty title={x.none}>{x.noneHint}</Empty>}
      {pack && (
        <>
          <section aria-labelledby="topics" className="mb-14 max-w-3xl">
            <SectionHead id="topics">{x.topics}</SectionHead>
            <p className="t-meta mb-2 break-words">{x.from(cap(longDate(pack.created_at.slice(0, 10), t.intl)), used.length)} {used.map((p, i) => (
              <span key={p.id}>{i > 0 && ", "}<a className="link" href={`/api/pdf/${Number(p.id)}`} target="_blank">{p.name}</a></span>
            ))}</p>
            <p className="t-meta mb-4">{x.honest}</p>
            <ol>
              {topics.map((topic) => (
                <li key={topic.name} className="grid gap-x-6 gap-y-1 border-t border-[var(--rule)] py-5 sm:grid-cols-[7rem_1fr]">
                  <p className="num font-extrabold"><span className="text-[1.5rem] leading-none">{topic.papers.length}</span> <span className="t-meta">{x.ofPapers(used.length)}</span></p>
                  <div className="min-w-0">
                    <h3 className="text-[1.08rem] font-bold">{topic.name}</h3>
                    <Markdown compact>{topic.about}</Markdown>
                    {topic.lectures.length > 0 ? (
                      <p className="mt-2 text-[0.92rem]">{x.lectures}: {topic.lectures.map((l, i) => <span key={l.id}>{i > 0 && ", "}<Link className="link" href={`/courses/${c.id}/lectures/${Number(l.id)}`}>{l.ref}</Link></span>)}</p>
                    ) : <p className="muted mt-2 text-[0.92rem]">{x.noLecture}</p>}
                    {topic.slides.length > 0 && (
                      <p className="mt-1 break-words text-[0.92rem]">{x.slides}: {topic.slides.map((s, i) => <span key={`${s.file_id}-${s.page}`}>{i > 0 && ", "}<a className="link" href={`/api/pdf/${Number(s.file_id)}#page=${Number(s.page)}`} target="_blank">{t.ask.page(s.name, s.page)}</a></span>)}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="mock">
            <SectionHead id="mock">{x.mock}</SectionHead>
            <div className="mb-2 max-w-3xl">
              {mock?.minutes ? <p className="num font-bold">{x.minutes(mock.minutes)}</p> : null}
              {mock?.instructions && <Markdown compact>{mock.instructions}</Markdown>}
            </div>
            {Boolean(left?.length) && <AskClaude say={t.ownClaude.say.mark} connected={claude} t={t} title={t.ownClaude.markTitle} className="my-4" />}
            <QuestionList claude={claude} left={left ?? []} courseId={c.id} questions={qs ?? []} attempts={attempts ?? []} t={t} />
          </section>
          {ready.length > 1 && (
            <nav aria-label={x.earlier} className="mt-10 max-w-3xl">
              <p className="font-bold">{x.earlier}</p>
              <ul>{ready.filter((p) => p.id !== pack.id).map((p) => <li key={p.id}><Link className="link hit" href={`?pack=${p.id}`}>{cap(shortDate(p.created_at.slice(0, 10), t.intl))} · {x.papers((p.papers as unknown[]).length)}</Link></li>)}</ul>
            </nav>
          )}
        </>
      )}
    </>
  );
}
