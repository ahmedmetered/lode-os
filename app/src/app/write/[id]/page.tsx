import Link from "next/link";
import { notFound } from "next/navigation";
import { database, STUDENT } from "@/lib/db";
import { claudeConnected } from "@/lib/claude-auth";
import AskClaude from "@/components/AskClaude";
import { getT } from "@/lib/i18n";
import { citation, sectionStatus, tally, type Doc } from "@/lib/writing";
import { addSection, arrangeSection, deleteDocument, renameDocument } from "@/lib/writing-actions";
import { ConfirmSubmit, SectionEditor, StatusTag } from "@/components/WriteForms";
import { PageTitle, SectionHead } from "@/components/ui";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { data } = await database().from("documents").select("title").eq("id", Number((await params).id)).single();
  return { title: data?.title ?? (await getT()).t.write.title };
}

/** Changes when a section's saved content changes, so its editor reloads after a save or a draft. */
const version = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h.toString(36); };

export default async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { t, locale } = await getT();
  const sb = database();
  const { data } = await sb.from("documents").select("*").eq("id", Number((await params).id)).single();
  if (!data) notFound();
  const doc = data as unknown as Doc;
  const slide = doc.kind === "presentation";
  const n = tally(doc.sections);
  const claude = Boolean(await claudeConnected(STUDENT));
  const course = doc.course_id ? (await sb.from("courses").select("id, code, title").eq("id", doc.course_id).single()).data : null;
  const exp = (f: string) => `/api/documents/${doc.id}/export?format=${f}`;

  return (
    <>
      <PageTitle title={doc.title} sub={<span className="t-meta">{t.write.kinds[doc.kind]} · {t.write.languages[doc.language]}{course ? ` · ${course.code}` : ""} · {t.write.progress(n.edited + n.yours, n.ai, doc.sections.length)}</span>} />

      <nav aria-label={t.write.export} className="mb-8 flex flex-wrap items-center gap-2">
        <span className="t-head mr-2">{t.write.export}</span>
        {slide
          ? <a className="btn btn-small" href={exp("pptx")}>{t.write.powerpoint}</a>
          : <a className="btn btn-small" href={exp("docx")}>{t.write.word}</a>}
        <Link className="btn btn-small" href={`/write/${doc.id}/print`}>{t.write.pdf}</Link>
        <a className="btn btn-small" href={exp("md")}>{t.write.markdown}</a>
        <a className="btn btn-small" href={exp("tex")}>{t.write.latex}</a>
      </nav>

      <p role="note" className="callout mb-8 max-w-[62ch] text-[0.98rem] font-semibold">{t.write.integrity}</p>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <nav aria-label={t.write.plan} className="lg:sticky lg:top-6 lg:self-start">
          <ol className="flex flex-col">
            {doc.sections.map((s, i) => (
              <li key={s.id} className="border-b border-[var(--rule)] py-2">
                <a className="link font-semibold" href={`#s-${s.id}`}><span className="num mr-1">{i + 1}.</span>{s.heading}</a>
                <div className="mt-1"><StatusTag status={sectionStatus(s)} locale={locale} /></div>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex max-w-3xl flex-col gap-12">
          {doc.sections.map((s, i) => (
            <section key={s.id} id={`s-${s.id}`} aria-labelledby={`h-${s.id}`} className="scroll-mt-20 border-t-[6px] border-[var(--ink)] pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 id={`h-${s.id}`} className="t-head">{slide ? t.write.slide : t.write.section} <span className="num">{i + 1}</span></h2>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusTag status={sectionStatus(s)} locale={locale} />
                  <form action={arrangeSection} className="flex gap-1">
                    <input type="hidden" name="doc" value={doc.id} />
                    <input type="hidden" name="section" value={s.id} />
                    <button className="btn btn-small" name="op" value="up" disabled={i === 0} aria-label={`${t.write.up}: ${s.heading}`}>↑</button>
                    <button className="btn btn-small" name="op" value="down" disabled={i === doc.sections.length - 1} aria-label={`${t.write.down}: ${s.heading}`}>↓</button>
                  </form>
                  <form action={arrangeSection}>
                    <input type="hidden" name="doc" value={doc.id} />
                    <input type="hidden" name="section" value={s.id} />
                    <input type="hidden" name="op" value="remove" />
                    <ConfirmSubmit label={t.write.remove} confirm={t.write.removeConfirm} />
                  </form>
                </div>
              </div>
              {(s.goal || s.points.length > 0) && (
                <details className="mb-4 bg-[var(--panel)] p-3">
                  <summary className="cursor-pointer py-2.5 font-bold">{t.write.plan}</summary>
                  {s.goal && <p className="mt-2">{s.goal}</p>}
                  {s.points.length > 0 && <ul className="ml-5 mt-2 list-[square]">{s.points.map((p, j) => <li key={j}>{p}</li>)}</ul>}
                </details>
              )}
              <SectionEditor key={`${s.id}:${version(s.heading + s.body + s.notes + s.ai_body)}`} doc={doc.id} kind={doc.kind} section={s} n={i + 1} locale={locale} />
              {<AskClaude quiet say={t.ownClaude.say.section(s.heading, s.id, doc.title, doc.id)} connected={claude} t={t} title={sectionStatus(s) === "empty" ? t.ownClaude.sectionAsk : t.ownClaude.sectionAgain} className="mt-3 border-t border-[var(--rule)] pt-1" />}
            </section>
          ))}

          <form action={addSection} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="doc" value={doc.id} />
            <label className="field flex-1">{slide ? t.write.addSlide : t.write.add}
              <input className="input" name="heading" required maxLength={200} placeholder={t.write.addPh} />
            </label>
            <button className="btn">{t.write.addBtn}</button>
          </form>

          <section aria-labelledby="sources">
            <SectionHead id="sources">{t.write.sources}</SectionHead>
            {doc.sources.length === 0 ? <p className="muted">{t.write.noSources}</p> : (
              <>
                {doc.research_id && <p className="t-meta mb-2"><Link className="link" href={`/research?b=${doc.research_id}`}>{t.write.fromBrief}</Link></p>}
                <ol>{doc.sources.map((s) => <li key={s.n} className="border-b border-[var(--rule)] py-2 text-[0.98rem]"><span className="num font-bold">[{s.n}]</span> {citation(s)}</li>)}</ol>
              </>
            )}
          </section>

          <details className="border-t border-[var(--rule)] pt-4">
            <summary className="cursor-pointer py-2.5 font-bold">{t.write.rename} · {t.write.deleteDoc}</summary>
            <form action={renameDocument} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
              <input type="hidden" name="doc" value={doc.id} />
              <label className="field flex-1">{t.write.docTitle}<input className="input" name="title" defaultValue={doc.title} required maxLength={300} /></label>
              <button className="btn">{t.write.rename}</button>
            </form>
            <form action={deleteDocument} className="mt-4">
              <input type="hidden" name="doc" value={doc.id} />
              <ConfirmSubmit label={t.write.deleteDoc} confirm={t.write.deleteConfirm} className="btn btn-small text-[var(--stop-ink)]" />
            </form>
          </details>
        </div>
      </div>
    </>
  );
}
