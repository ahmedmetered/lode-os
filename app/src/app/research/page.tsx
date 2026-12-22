import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { claudeConnected } from "@/lib/claude-auth";
import { database, STUDENT } from "@/lib/db";
import { cap, shortDate } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import type { Source } from "@/lib/openalex";
import type { Brief, Review } from "@/lib/research";
import AskClaude from "@/components/AskClaude";
import { Empty, PageTitle, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.research.title };
}

/** Turns "[2, 5]" in the brief's text into links to the numbered sources below. */
function Cited({ text }: { text: string }) {
  const parts = text.split(/(\[\d+(?:,\s*\d+)*\])/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\[(\d+(?:,\s*\d+)*)\]$/);
        if (!m) return <Fragment key={i}>{p}</Fragment>;
        const ns = m[1].split(/,\s*/);
        return (
          <sup key={i} className="num font-bold">
            [{ns.map((n, j) => <Fragment key={n}>{j > 0 && ", "}<a className="link" href={`#src-${n}`}>{n}</a></Fragment>)}]
          </sup>
        );
      })}
    </>
  );
}

const Refs = ({ cites }: { cites: number[] }) => (cites.length ? <> <Cited text={`[${cites.join(", ")}]`} /></> : null);

export default async function Research({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const { t } = await getT();
  const sb = database();
  const claude = Boolean(await claudeConnected(STUDENT));
  const bid = Number((await searchParams).b) || null;

  if (bid) {
    const { data: r } = await sb.from("research_briefs").select("*").eq("id", bid).single();
    if (!r) notFound();
    const sources = r.sources as unknown as Source[];
    const b = r.brief as unknown as Brief | null;
    const { data: reviews } = await sb.from("writing_reviews").select("*").eq("brief_id", r.id).order("created_at", { ascending: false });
    return (
      <>
        <PageTitle title={t.research.title} />
        <p className="t-meta mb-2">{t.research.kinds[r.kind]} · {cap(shortDate(r.created_at.slice(0, 10), t.intl))} · {t.research.sources(sources.length)}</p>
        <h2 className="t-title mb-4 max-w-[48ch]">{r.question}</h2>
        <Link className="btn btn-small mb-8" href={`/write?research=${r.id}`}>{t.write.fromResearch}</Link>
        {b && (
          <div className="flex max-w-[72ch] flex-col gap-10">
            <section aria-labelledby="sum"><SectionHead id="sum">{t.research.summary}</SectionHead><p className="text-[1.06rem] leading-relaxed"><Cited text={b.summary} /></p></section>
            <section aria-labelledby="themes">
              <SectionHead id="themes">{t.research.themes}</SectionHead>
              {b.themes.map((x) => (
                <div key={x.title} className="mb-5"><h3 className="text-[1.15rem] font-extrabold">{x.title}</h3><p><Cited text={x.text} /><Refs cites={x.cites.filter((n) => !x.text.includes(`[${n}`))} /></p></div>
              ))}
            </section>
            {[["debates", t.research.debates, b.debates], ["gaps", t.research.gaps, b.gaps]].map(([id, label, items]) =>
              (items as Brief["debates"]).length ? (
                <section key={id as string} aria-labelledby={id as string}>
                  <SectionHead id={id as string}>{label as string}</SectionHead>
                  <ul className="ml-5 list-[square]">{(items as Brief["debates"]).map((x, i) => <li key={i} className="mb-2"><Cited text={x.text} /><Refs cites={x.cites.filter((n) => !x.text.includes(`[${n}`))} /></li>)}</ul>
                </section>
              ) : null)}
            <section aria-labelledby="qs"><SectionHead id="qs">{t.research.questions}</SectionHead><ol className="ml-5 list-decimal">{b.questions.map((q, i) => <li key={i} className="mb-2"><Cited text={q} /></li>)}</ol></section>
            <section aria-labelledby="outline">
              <SectionHead id="outline">{t.research.outline}</SectionHead>
              <ol className="ml-5 list-decimal">{b.outline.map((o, i) => (
                <li key={i} className="mb-3"><span className="font-bold">{o.heading}</span><ul className="ml-5 list-[square]">{o.points.map((p, j) => <li key={j}><Cited text={p} /></li>)}</ul></li>
              ))}</ol>
            </section>
            <section aria-labelledby="reading">
              <SectionHead id="reading">{t.research.reading}</SectionHead>
              <ul>{b.reading.map((x) => { const s = sources[x.n - 1]; return s ? <li key={x.n} className="mb-3"><a className="link font-bold" href={`#src-${x.n}`}>[{x.n}] {s.title}</a><p className="muted">{x.why}</p></li> : null; })}</ul>
            </section>
          </div>
        )}
        <section aria-labelledby="sources" className="mt-12 max-w-3xl">
          <SectionHead id="sources" aside={<span className="t-meta">{t.research.attribution}</span>}>{t.research.found}</SectionHead>
          <p role="note" className="callout mb-4 text-[0.92rem] font-semibold">{t.research.checkVerify}</p>
          <ol>
            {sources.map((s) => (
              <li key={s.n} id={`src-${s.n}`} className="scroll-mt-20 border-b border-[var(--rule)] py-3">
                <p><span className="num font-extrabold">[{s.n}]</span> {s.url ? <a className="link font-bold" href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : <span className="font-bold">{s.title}</span>}</p>
                <p className="t-meta">{s.authors} · {s.year ?? "n.d."}{s.venue ? ` · ${s.venue}` : ""} · {t.research.cited(s.cited_by)}{s.open_access ? ` · ${t.research.openAccess}` : ""}</p>
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="review" className="mt-12 max-w-3xl">
          <SectionHead id="review">{t.research.review}</SectionHead>
          <p className="muted mb-4 max-w-[62ch]">{t.research.reviewIntro}</p>
          <AskClaude say={t.ownClaude.say.feedback} connected={claude} t={t} title={t.research.reviewStart} hint={t.ownClaude.feedbackHint} />
          {reviews?.map((w) => <ReviewView key={w.id} title={w.title} date={w.created_at} review={w.review as unknown as Review} t={t} />)}
        </section>
      </>
    );
  }

  const { data: briefs } = await sb.from("research_briefs").select("id, question, kind, created_at").order("created_at", { ascending: false }).limit(30);
  const { data: loose } = await sb.from("writing_reviews").select("*").is("brief_id", null).order("created_at", { ascending: false }).limit(10);
  return (
    <>
      <PageTitle title={t.research.title} />
      <p className="muted mb-6 max-w-[62ch] text-[1.02rem]">{t.research.intro}</p>
      <AskClaude say={t.ownClaude.say.research} connected={claude} t={t} title={t.research.start} hint={t.ownClaude.researchHint} className="mb-12" />
      <section aria-labelledby="briefs" className="mb-12 max-w-3xl">
        <SectionHead id="briefs">{t.research.history}</SectionHead>
        {!briefs?.length && <Empty title={t.research.none}>{t.research.noneHint}</Empty>}
        <ul>{briefs?.map((b) => (
          <li key={b.id} className="border-b border-[var(--rule)] py-3">
            <Link className="link font-bold" href={`/research?b=${b.id}`}>{b.question.slice(0, 140)}</Link>
            <p className="t-meta">{t.research.kinds[b.kind]} · {cap(shortDate(b.created_at.slice(0, 10), t.intl))}</p>
          </li>
        ))}</ul>
      </section>
      <section aria-labelledby="review" className="max-w-3xl">
        <SectionHead id="review">{t.research.review}</SectionHead>
        <p className="muted mb-4 max-w-[62ch]">{t.research.reviewIntro}</p>
        <AskClaude say={t.ownClaude.say.feedback} connected={claude} t={t} title={t.research.reviewStart} hint={t.ownClaude.feedbackHint} />
        {loose?.map((w) => <ReviewView key={w.id} title={w.title} date={w.created_at} review={w.review as unknown as Review} t={t} />)}
      </section>
    </>
  );
}

function ReviewView({ title, date, review: v, t }: { title: string; date: string; review: Review; t: Awaited<ReturnType<typeof getT>>["t"] }) {
  return (
    <article className="mt-8 border-t-[6px] border-[var(--ink)] pt-4">
      <p className="t-meta">{cap(shortDate(date.slice(0, 10), t.intl))}{title ? ` · ${title}` : ""}</p>
      <h3 className="t-head mt-2">{t.research.overall}</h3><p className="mb-4">{v.overall}</p>
      {v.strengths.length > 0 && <><h3 className="t-head">{t.research.strengths}</h3><ul className="mb-4 ml-5 list-[square]">{v.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
      {v.issues.length > 0 && <><h3 className="t-head">{t.research.issues}</h3><ol className="mb-4 ml-5 list-decimal">{v.issues.map((x, i) => <li key={i} className="mb-2"><span className="italic">“{x.where}”</span>: {x.problem} <span className="font-semibold">{x.fix}</span></li>)}</ol></>}
      {v.needs_source.length > 0 && <><h3 className="t-head">{t.research.needsSource}</h3><ul className="mb-4 ml-5 list-[square]">{v.needs_source.map((x, i) => <li key={i} className="mb-2"><span className="italic">“{x.quote}”</span>: {x.why}{x.could_cite.length ? <> <Cited text={`[${x.could_cite.join(", ")}]`} /></> : null}</li>)}</ul></>}
      {v.edits.length > 0 && <><h3 className="t-head">{t.research.edits}</h3><ul className="flex flex-col gap-3">{v.edits.map((x, i) => (
        <li key={i} className="bg-[var(--panel)] p-3"><p className="muted line-through decoration-1">{x.before}</p><p className="font-semibold">{x.after}</p><p className="t-meta">{t.research.why}: {x.why}</p></li>
      ))}</ul></>}
    </article>
  );
}
