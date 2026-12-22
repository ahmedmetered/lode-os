import Link from "next/link";
import { notFound } from "next/navigation";
import { course as getCourse, lecturesWithNotes } from "@/lib/data";
import { formulasFromNotes } from "@/lib/formulas";
import { shortDate } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import CourseHeader from "@/components/CourseHeader";
import PrintButton from "@/components/PrintButton";
import { Empty, Markdown } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.formulas.title };
}

/** Every display equation in the course's notes, lecture by lecture: a printable formula sheet. */
export default async function Formulas({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const items = (await lecturesWithNotes(c.id))
    .map((l) => ({ l, f: formulasFromNotes(l.notes_md ?? "") }))
    .filter((x) => x.f.length);

  return (
    <>
      <CourseHeader course={c} current="/formulas" t={t} />
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <p className="muted max-w-[62ch] text-[1.02rem]">{t.formulas.intro}</p>
        {items.length > 0 && <PrintButton label={t.formulas.print} />}
      </div>
      {items.length === 0 && <Empty title={t.formulas.none}>{t.formulas.noneHint}</Empty>}
      <div className="formula-sheet">
        {items.map(({ l, f }) => (
          <section key={l.id} className="break-inside-avoid-page border-t border-[var(--rule)] py-5" aria-labelledby={`f${l.id}`}>
            <h2 id={`f${l.id}`} className="mb-3 flex flex-wrap items-baseline gap-x-3">
              <Link href={`/courses/${c.id}/lectures/${l.id}`} className="hit num font-extrabold hover:underline">{t.weekLecture(l.week, l.ord)}</Link>
              <span className="t-meta">{shortDate(l.date, t.intl)} · {l.title}</span>
            </h2>
            <dl className="grid gap-x-6 gap-y-1 md:grid-cols-[minmax(10rem,16rem)_1fr]">
              {f.map((x, i) => (
                <div key={i} className="contents">
                  <dt className="pt-3 text-[0.9rem] font-semibold text-[var(--ink-2)]"><Markdown compact>{x.label}</Markdown></dt>
                  <dd className="min-w-0 overflow-x-auto" tabIndex={0}><Markdown compact>{`$$${x.tex}$$`}</Markdown></dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </>
  );
}
