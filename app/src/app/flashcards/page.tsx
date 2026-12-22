import Link from "next/link";
import AskClaude from "@/components/AskClaude";
import { claudeConnected } from "@/lib/claude-auth";
import CardReview from "@/components/CardReview";
import { courses } from "@/lib/data";
import { everyRow } from "@/lib/paging";
import { database, STUDENT } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { Empty, LineBadge, PageTitle, SectionHead } from "@/components/ui";
import { Download } from "@/components/icons";

export async function generateMetadata() {
  return { title: (await getT()).t.cards.title };
}

export default async function Flashcards({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const { t } = await getT();
  const { course = "" } = await searchParams;
  const list = await courses();
  const cmap = new Map(list.map((c) => [c.id, c]));
  const sb = database();
  const userId = STUDENT;
  const now = new Date();
  const all = await everyRow((a, b) => sb.from("flashcards").select("course_id, due").eq("suspended", false).order("id").range(a, b));
  const stats = new Map<number, { total: number; due: number }>();
  for (const c of all) {
    const s = stats.get(c.course_id) ?? { total: 0, due: 0 };
    s.total++;
    if (new Date(c.due) <= now) s.due++;
    stats.set(c.course_id, s);
  }
  let q = sb.from("flashcards").select("id, course_id, lecture_id, front, back, ref, fsrs").eq("suspended", false)
    .lte("due", now.toISOString()).order("due").limit(1);
  if (course) q = q.eq("course_id", Number(course));
  const { data: next } = await q;
  const card = next?.[0];
  const dueTotal = [...stats.entries()].filter(([id]) => !course || id === Number(course)).reduce((a, [, s]) => a + s.due, 0);

  return (
    <>
      <PageTitle title={t.cards.title} sub={<span className="num font-bold">{t.cards.due(dueTotal)}</span>} />
      <p className="muted mb-8 max-w-[62ch] text-[1.02rem]">{t.cards.intro}</p>
      {!all.length && <Empty title={t.cards.noCards}>{t.cards.noCardsHint}</Empty>}

      {card && (
        <section aria-label={t.cards.start} className="mb-12 max-w-2xl">
          <CardReview key={card.id} card={card} course={cmap.get(card.course_id)!} t={t} now={now} />
        </section>
      )}
      {!card && Boolean(all.length) && <p className="mb-12 text-[1.15rem] font-bold">{t.cards.none}</p>}

      {userId && list.length > 0 && <AskClaude say={t.ownClaude.say.cards} connected={Boolean(await claudeConnected(userId))} t={t} className="mb-12 max-w-2xl" />}
      {list.length > 0 && Boolean(all.length) && (
        <section aria-labelledby="decks" className="max-w-2xl">
          <SectionHead id="decks">{t.cards.course}</SectionHead>
          <ul>
            {list.filter((c) => stats.has(c.id)).map((c) => {
              const s = stats.get(c.id)!;
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 border-b border-[var(--rule)] py-3">
                  <LineBadge code={c.code} color={c.color} />
                  <Link href={`/flashcards?course=${c.id}`} className="link hit font-bold" aria-current={String(c.id) === course ? "true" : undefined}>{c.title}</Link>
                  <span className="t-meta num ml-auto">{t.cards.due(s.due)} · {t.cards.total(s.total)}</span>
                  <a href={`/api/flashcards/export?course=${c.id}`} className="btn btn-small" download><Download /> {t.cards.exportAnki}</a>
                </li>
              );
            })}
          </ul>
          {course && <Link href="/flashcards" className="link mt-3 inline-block">{t.cards.all}</Link>}
        </section>
      )}
    </>
  );
}
