import Link from "next/link";
import { notFound } from "next/navigation";
import CardReview from "@/components/CardReview";
import QuestionList from "@/components/QuestionList";
import SubmitButton from "@/components/SubmitButton";
import { claudeConnected } from "@/lib/claude-auth";
import AskClaude from "@/components/AskClaude";
import { course as getCourse, lecture as getLecture, nextExamByCourse } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { nextStep } from "@/lib/feature-actions";
import { getT } from "@/lib/i18n";
import type { Messages } from "@/lib/messages";
import { lectureTitle, readNotes } from "@/lib/notes";
import { cleanSessionSteps } from "@/lib/session";
import { database } from "@/lib/db";
import { Empty, Markdown, PageTitle } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.session.title };
}

/** One step at a time; the session remembers where the student is. */
export default async function Session({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const s = t.session, sb = database();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const { data: session } = await sb.from("study_sessions").select("*").eq("id", id).maybeSingle();
  const c = session && (await getCourse(session.course_id));
  if (!session || !c) notFound();
  const steps = cleanSessionSteps(session.steps), at = session.current, step = steps[at];

  if (!step) {
    const ids = steps.flatMap((x) => (x.k === "cards" ? x.ids : [])), qs = steps.flatMap((x) => (x.k === "question" ? [x.id] : []));
    const [cards, tries] = await Promise.all([
      ids.length ? sb.from("flashcards").select("id", { count: "exact", head: true }).in("id", ids).gte("last_review", session.created_at) : null,
      qs.length ? sb.from("question_attempts").select("question_id").in("question_id", qs).gte("created_at", session.created_at) : null,
    ]);
    const exam = (await nextExamByCourse(todayISO())).get(c.id);
    return (
      <>
        <PageTitle title={s.done} sub={s.doneBody(cards?.count ?? 0, new Set(tries?.data?.map((x) => x.question_id)).size)} />
        <div className="flex flex-wrap gap-3">
          {exam && <Link className="btn btn-primary" href={`/exams/${exam.id}`}>{s.see}</Link>}
          <Link className="btn" href={`/study?course=${c.id}`}>{s.again}</Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageTitle title={s.kinds[step.k]} sub={<span className="num font-semibold">{c.code} · {s.step(at + 1, steps.length)} · {s.about(step.min)}</span>} />
      <ol className="mb-8 flex max-w-2xl gap-1.5" aria-hidden>
        {steps.map((_, i) => <li key={i} className={`h-2.5 flex-1 rounded-full ${i <= at ? "bg-[var(--ink)]" : "bg-[var(--panel-2)]"}`} />)}
      </ol>
      <StepBody key={at} />
    </>
  );

  async function StepBody() {
    const go = <Go id={id} at={at} last={at === steps.length - 1} t={t} />, skip = <Go id={id} at={at} last={at === steps.length - 1} t={t} quiet />;
    if (step.k === "cards") {
      const now = new Date();
      const { data } = await sb.from("flashcards").select("id, course_id, lecture_id, front, back, ref, fsrs, last_review").in("id", step.ids).eq("suspended", false);
      const left = step.ids.flatMap((x) => (data ?? []).filter((d) => d.id === x && !(d.last_review && d.last_review >= session!.created_at)));
      if (!left.length) return <div className="flex flex-col items-start gap-4"><p role="status" className="text-[1.15rem] font-bold">{s.cardsDone}</p>{go}</div>;
      return (
        <section aria-label={s.kinds.cards} className="max-w-2xl">
          <p role="status" className="t-meta num mb-2 font-bold">{s.cardsLeft(left.length)}</p>
          <CardReview key={left[0].id} card={left[0]} course={c!} t={t} now={now} />
          <div className="mt-6">{skip}</div>
        </section>
      );
    }
    if (step.k === "read") {
      const l = await getLecture(step.lecture), n = l && readNotes(l.notes_md);
      if (!l || !n) return <Gone text={s.gone}>{go}</Gone>;
      return (
        <article className="max-w-[72ch]">
          <p className="t-meta num">{t.weekLecture(l.week, l.ord)}</p>
          <h2 className="t-title mb-1">{lectureTitle(n) || l.title}</h2>
          {step.why && <p className="muted mb-4">{s.why[step.why]}</p>}
          <Markdown>{n.sections[1] || t.lecture.nothing}</Markdown>
          {n.sections[5] && (
            <section className="callout callout-warn my-6 p-5 [&_.prose-notes]:text-[var(--warn-ink)]">
              <h3 className="t-head mb-2">{t.lecture.sections[4]}</h3>
              <Markdown compact>{n.sections[5]}</Markdown>
            </section>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">{go}<Link className="btn" href={`/courses/${c!.id}/lectures/${l.id}#s6`}>{s.full}</Link></div>
        </article>
      );
    }
    const { data: q } = await sb.from("questions").select("id, lecture_id, prompt, answer, ref").eq("id", step.id).maybeSingle();
    if (!q) return <Gone text={s.gone}>{go}</Gone>;
    const { data: tries } = await sb.from("question_attempts").select("question_id, score, grade, feedback, steps").eq("question_id", q.id).gte("created_at", session!.created_at).order("created_at", { ascending: false });
    const { data: left } = await sb.from("answers_waiting").select("question_id, answer").eq("question_id", q.id);
    const claude = Boolean(await claudeConnected(c!.user_id));
    return (
      <>
        {Boolean(left?.length) && <AskClaude say={t.ownClaude.say.mark} connected={claude} t={t} title={t.ownClaude.markTitle} className="mb-4" />}
        <QuestionList courseId={c!.id} questions={[q]} attempts={tries ?? []} t={t} claude={claude} left={left ?? []} numbered={false} />
        <div className="mt-6">{tries?.length || left?.length ? go : skip}</div>
      </>
    );
  }
}

const Gone = ({ text, children }: { text: string; children: React.ReactNode }) => <div className="flex flex-col items-start gap-4"><Empty title={text} />{children}</div>;

function Go({ id, at, last, t, quiet = false }: { id: number; at: number; last: boolean; t: Messages; quiet?: boolean }) {
  return (
    <form action={nextStep}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="at" value={at} />
      <SubmitButton className={quiet ? "link hit font-semibold" : "btn btn-primary"}>{quiet ? t.session.skip : last ? t.session.finish : t.session.next}</SubmitButton>
    </form>
  );
}
