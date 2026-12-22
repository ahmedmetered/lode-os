import { notFound } from "next/navigation";
import { course as getCourse, lectures } from "@/lib/data";
import { database } from "@/lib/db";
import { claudeConnected } from "@/lib/claude-auth";
import { cleanTerms, mergeTerms } from "@/lib/glossary-terms";
import { getT } from "@/lib/i18n";
import CourseHeader from "@/components/CourseHeader";
import PrintButton from "@/components/PrintButton";
import AskClaude from "@/components/AskClaude";
import GlossaryTable from "@/components/GlossaryTable";
import { Empty } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.glossary.title };
}

export default async function Glossary({ params }: { params: Promise<{ id: string }> }) {
  const { t, locale } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const g = t.glossary, sb = database();
  const ready = (await lectures(c.id)).filter((l) => l.state === "ready");
  const { data: rows, error } = await sb.from("glossaries").select("lecture_id, terms").eq("course_id", c.id).eq("state", "ready");
  if (error) throw new Error(error.message);
  const done = new Set(rows.map((r) => r.lecture_id)), todo = ready.filter((l) => !done.has(l.id));
  const order = new Map(ready.map((l, i) => [l.id, i]));
  const entries = mergeTerms(rows.filter((r) => order.has(r.lecture_id)).sort((a, b) => order.get(a.lecture_id)! - order.get(b.lecture_id)!)
    .map((r) => ({ lecture: r.lecture_id, terms: cleanTerms(r.terms) })), locale);
  const claude = Boolean(await claudeConnected(c.user_id));

  return (
    <>
      <CourseHeader course={c} current="/glossary" t={t} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <p className="muted max-w-[62ch] text-[1.02rem]">{g.intro}</p>
        {entries.length > 0 && <PrintButton label={t.formulas.print} />}
      </div>
      {!ready.length && <Empty title={g.none}>{g.noLectures}</Empty>}
      {todo.length > 0 && <AskClaude say={t.ownClaude.say.glossary(c.code, c.id)} connected={claude} t={t} title={g.make} hint={`${g.todo(todo.length)} ${t.ownClaude.askHint}`} className="no-print mb-10" />}
      {ready.length > 0 && !entries.length && <Empty title={g.none}>{g.noneHint}</Empty>}
      {entries.length > 0 && (
        <>
          <p className="t-meta mb-4">{g.byAi}</p>
          <GlossaryTable entries={entries} courseId={c.id} locale={locale} refs={Object.fromEntries(ready.map((l) => [l.id, t.weekLectureShort(l.week, l.ord)]))} />
        </>
      )}
    </>
  );
}
