// One flashcard: the question, the answer behind a button, then how well it was remembered.
// Used by Flashcards and by "Study now".
import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import { reviewCard, suspendCard } from "@/lib/feature-actions";
import { GRADES, intervalLabel, nextDue } from "@/lib/srs";
import type { Messages } from "@/lib/messages";
import { LineBadge, Markdown } from "@/components/ui";

export interface ReviewedCard { id: number; course_id: number; lecture_id: number | null; front: string; back: string; ref: string; fsrs: unknown }

export default async function CardReview({ card, course, t, now }: { card: ReviewedCard; course: { code: string; color: string }; t: Messages; now: Date }) {
  const labels = await nextDue(card.fsrs, now);
  const names = [t.cards.again, t.cards.hard, t.cards.good, t.cards.easy];
  return (
    // The key closes the answer again when the next card comes in.
    <div key={card.id}>
      <div className="panel border-t-[6px] p-6" style={{ borderTopColor: course.color }}>
        <p className="mb-3 flex items-center gap-3">
          <LineBadge code={course.code} color={course.color} />
          {card.lecture_id && (
            <Link className="link hit t-meta" href={`/courses/${card.course_id}/lectures/${card.lecture_id}`}>{t.cards.from} {card.ref}</Link>
          )}
        </p>
        <div className="font-bold [&_.prose-notes]:text-[1.3rem]"><Markdown compact>{card.front}</Markdown></div>
        <details className="group mt-5">
          <summary className="reveal btn btn-primary w-full cursor-pointer list-none text-center">{t.cards.show}</summary>
          <div className="border-t border-[var(--rule)] pt-4"><Markdown compact>{card.back}</Markdown></div>
          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {GRADES.map((g, i) => (
              <form key={g} action={reviewCard} className="contents">
                <input type="hidden" name="id" value={card.id} />
                <input type="hidden" name="grade" value={g} />
                <SubmitButton className={`btn flex-col !gap-0 py-2 ${g === 3 ? "btn-primary" : ""}`}>
                  <span>{names[i]}</span>
                  <span className="num text-[0.78rem] font-semibold opacity-80">{labels[g] && intervalLabel(now, labels[g], t.intl)}</span>
                </SubmitButton>
              </form>
            ))}
          </div>
        </details>
      </div>
      <form action={suspendCard} className="mt-2 text-right">
        <input type="hidden" name="id" value={card.id} />
        <SubmitButton className="link hit t-meta">{t.cards.suspend}</SubmitButton>
      </form>
    </div>
  );
}
