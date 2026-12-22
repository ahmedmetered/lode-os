import { notFound } from "next/navigation";
import { course as getCourse, lectures } from "@/lib/data";
import { database } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { deletePastPaper } from "@/lib/feature-actions";
import SubmitButton from "@/components/SubmitButton";
import AskClaude from "@/components/AskClaude";
import { claudeConnected } from "@/lib/claude-auth";
import CourseHeader from "@/components/CourseHeader";
import PastPaperUpload from "@/components/PastPaperUpload";
import QuestionList from "@/components/QuestionList";
import { Empty, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.practice.title };
}

export default async function Practice({ params }: { params: Promise<{ id: string }> }) {
  const { t, locale } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const sb = database();
  const ready = (await lectures(c.id)).filter((l) => l.state === "ready");
  const [{ data: qs }, { data: attempts }, { data: papers }, { data: left }, connected] = await Promise.all([
    sb.from("questions").select("id, lecture_id, prompt, answer, ref, created_at").eq("course_id", c.id).is("exam_pack_id", null).order("created_at", { ascending: false }).limit(30),
    sb.from("question_attempts").select("question_id, score, grade, feedback, steps, created_at").order("created_at", { ascending: false }),
    sb.from("past_papers").select("id, name").eq("course_id", c.id).order("created_at", { ascending: false }),
    sb.from("answers_waiting").select("question_id, answer"),
    claudeConnected(c.user_id),
  ]);
  const claude = Boolean(connected);

  return (
    <>
      <CourseHeader course={c} current="/practice" t={t} />
      <p className="muted mb-6 max-w-[62ch] text-[1.02rem]">{t.practice.intro}</p>
      <div className="mb-12 grid items-start gap-8 lg:grid-cols-[1fr_18rem]">
        {ready.length ? <AskClaude say={t.ownClaude.say.questions(c.code, c.id)} connected={claude} t={t} title={t.practice.generate} /> : <Empty title={t.course.noLectures} />}
        <section aria-labelledby="papers">
          <h2 id="papers" className="t-head">{t.practice.pastPapers}</h2>
          <p className="t-meta mb-3">{t.practice.pastHint}</p>
          {papers?.length ? <ul className="mb-3">{papers.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 border-b border-[var(--rule)] py-1.5 text-[0.92rem]">
              <span className="min-w-0 break-words">{p.name}</span>
              <form action={deletePastPaper} className="shrink-0">
                <input type="hidden" name="id" value={p.id} />
                <SubmitButton className="link hit t-meta" aria-label={t.materials.removeOne(p.name)}>{t.materials.remove}</SubmitButton>
              </form>
            </li>
          ))}</ul> : null}
          <PastPaperUpload courseId={c.id} locale={locale} />
        </section>
      </div>

      <SectionHead>{t.practice.title}</SectionHead>
      {!qs?.length && <Empty title={t.practice.none}>{t.practice.noneHint}</Empty>}
      {Boolean(left?.length) && <AskClaude say={t.ownClaude.say.mark} connected={claude} t={t} title={t.ownClaude.markTitle} className="mb-4" />}
      <QuestionList claude={claude} left={left ?? []} courseId={c.id} questions={qs ?? []} attempts={attempts ?? []} t={t} />
    </>
  );
}
