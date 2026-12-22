// Exam-style questions with an answer box, the mark and, after a try, the model answer.
// Used by Practice and by the mock exam.
import Link from "next/link";
import { isLodeFeedback, plainFeedback } from "@/lib/grading";
import type { Messages } from "@/lib/messages";
import AskClaude from "@/components/AskClaude";
import SubmitButton from "@/components/SubmitButton";
import { leaveForClaude } from "@/lib/claude-actions";
import Solution from "@/components/Solution";
import { Markdown } from "@/components/ui";

export interface Question { id: number; lecture_id: number | null; prompt: string; answer: string; ref: string }
export interface Attempt { question_id: number; score: number; grade: number | null; feedback: string; steps?: unknown }

export default function QuestionList({ courseId, questions, attempts, t, numbered = true, claude = false, left = [] }: {
  courseId: number; questions: Question[]; attempts: Attempt[]; t: Messages; numbered?: boolean;
  /** The student's own Claude is connected, and the answers left for it. */
  claude?: boolean; left?: { question_id: number; answer: string }[];
}) {
  return (
    <ol className="flex max-w-3xl flex-col">
      {questions.map((q, i) => {
        const tries = attempts.filter((a) => a.question_id === q.id);
        const last = tries[0], waits = left.find((a) => a.question_id === q.id)?.answer;
        return (
          <li key={q.id} className="border-b border-[var(--rule)] py-6">
            <p className="t-meta num mb-1">{numbered && `${i + 1}.`}{q.ref && <> {q.lecture_id
              ? <Link className="link" href={`/courses/${courseId}/lectures/${q.lecture_id}`}>{t.practice.where}: {q.ref}</Link>
              : <>{t.practice.where}: {q.ref}</>}</>}</p>
            <div className="text-[1.08rem] font-semibold"><Markdown compact>{q.prompt}</Markdown></div>
            {last && (
              <div className={`callout mt-3 ${last.grade === null ? "callout-bad" : ""}`}>
                <p className="num text-[1.3rem] font-extrabold">{t.practice.grade(last.grade, isLodeFeedback(last.feedback))}
                  <span className="t-meta ml-2 font-semibold">{t.practice.tries(tries.length)}</span></p>
                <div className="mt-1"><Markdown compact>{plainFeedback(last.feedback)}</Markdown></div>
              </div>
            )}
            {last && <Solution steps={last.steps} t={t} />}
            <form action={leaveForClaude} className="mt-3">
              <input type="hidden" name="question" value={q.id} />
              <label className="field">{t.practice.yourAnswer}
                <textarea className="input min-h-28 py-2" name="answer" required maxLength={6000} defaultValue={waits} />
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <SubmitButton className="btn">{t.ownClaude.leave}</SubmitButton>
                {waits && <span role="status" className="t-meta">{t.ownClaude.left}</span>}
              </div>
            </form>
            <AskClaude quiet say={t.ownClaude.say.photo(q.id)} connected={claude} t={t} title={t.ownClaude.photoTitle} hint={t.ownClaude.photoHint} className="mt-2" />
            {last && (
              <details className="mt-3">
                <summary className="cursor-pointer py-2.5 font-bold">{t.practice.modelAnswer}</summary>
                <div className="mt-2"><Markdown compact>{q.answer}</Markdown></div>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
