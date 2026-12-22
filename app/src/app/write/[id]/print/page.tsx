import Link from "next/link";
import { notFound } from "next/navigation";
import { database } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { longDate } from "@/lib/dates";
import { MESSAGES } from "@/lib/messages";
import { aiUseNote, citation, type Doc } from "@/lib/writing";
import PrintButton from "@/components/PrintButton";
import { Markdown } from "@/components/ui";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { data } = await database().from("documents").select("title").eq("id", Number((await params).id)).single();
  return { title: data?.title ?? "Lode" };
}

/** The document as it prints: "Save as PDF" in the browser's print dialog. Slides print one per landscape page. */
export default async function PrintDoc({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const { data } = await database().from("documents").select("*").eq("id", Number((await params).id)).single();
  if (!data) notFound();
  const doc = data as unknown as Doc;
  const tx = MESSAGES[doc.language].write; // the document's own language
  const note = aiUseNote(doc.sections, doc.language, doc.kind);
  const date = longDate(doc.updated_at.slice(0, 10), doc.language === "it" ? "it-IT" : "en-GB");

  return (
    <div lang={doc.language}>
      <div className="no-print mb-8 flex flex-wrap items-center gap-3">
        <Link className="link font-bold" href={`/write/${doc.id}`}>← {doc.title}</Link>
        <PrintButton label={t.export.pdf} />
      </div>

      {doc.kind === "report" ? (
        <article className="prose-notes print-report">
          <h1 className="t-display mb-2">{doc.title}</h1>
          <p className="t-meta mb-8">{date}</p>
          {doc.sections.map((s) => (
            <section key={s.id}>
              <h2>{s.heading}</h2>
              {s.body.trim() ? <Markdown>{s.body}</Markdown> : null}
            </section>
          ))}
          {doc.sources.length > 0 && (
            <section>
              <h2>{tx.references}</h2>
              <ol className="list-none pl-0">{doc.sources.map((s) => <li key={s.n} className="mb-2">[{s.n}] {citation(s)}</li>)}</ol>
            </section>
          )}
          <p className="mt-10 border-t border-[var(--rule)] pt-3 text-[0.92rem] italic">{note}</p>
        </article>
      ) : (
        <div className="deck flex flex-col gap-6">
          <section className="slide slide-title">
            <h1>{doc.title}</h1>
            <p>{date}</p>
          </section>
          {doc.sections.map((s, i) => (
            <section key={s.id} className="slide">
              <h2>{s.heading}</h2>
              {s.body.trim() ? <Markdown>{s.body}</Markdown> : null}
              <span className="slide-n num">{i + 2}</span>
            </section>
          ))}
          {doc.sources.length > 0 && (
            <section className="slide slide-refs">
              <h2>{tx.references}</h2>
              <ol>{doc.sources.map((s) => <li key={s.n}>[{s.n}] {citation(s)}</li>)}</ol>
              <p className="slide-note">{note}</p>
            </section>
          )}
          {doc.sources.length === 0 && <p className="text-[0.92rem] italic">{note}</p>}
        </div>
      )}
    </div>
  );
}
