import Link from "next/link";
import { notFound } from "next/navigation";
import { course as getCourse, lecturesWithNotes } from "@/lib/data";
import { shortDate } from "@/lib/dates";
import { readNotes } from "@/lib/notes";
import { getT } from "@/lib/i18n";
import CourseHeader from "@/components/CourseHeader";
import { Empty, Markdown } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.course.tabs.tips };
}

export default async function Tips({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const items = (await lecturesWithNotes(c.id))
    .map((l) => ({ l, n: readNotes(l.notes_md) }))
    .filter((x) => x.n && x.n.sections[5].trim());

  return (
    <>
      <CourseHeader course={c} current="/tips" t={t} />
      <p className="muted mb-8 max-w-[62ch] text-[1.02rem]">{t.course.tipsIntro}</p>
      {items.length === 0 && <Empty title={t.course.noTips}>{t.course.noTipsHint}</Empty>}
      <div className="flex flex-col">
        {items.map(({ l, n }) => (
          <section key={l.id} className="grid gap-x-8 gap-y-2 border-t border-[var(--rule)] py-6 md:grid-cols-[11rem_1fr]" aria-labelledby={`t${l.id}`}>
            <h2 id={`t${l.id}`} className="leading-tight">
              <Link href={`/courses/${c.id}/lectures/${l.id}#s5`} className="hit num inline-flex min-h-6 items-center font-extrabold hover:underline">{t.weekLecture(l.week, l.ord)}</Link>
              <span className="t-meta mt-1 block">{shortDate(l.date, t.intl)}</span>
            </h2>
            <Markdown compact>{n!.sections[5]}</Markdown>
          </section>
        ))}
      </div>
    </>
  );
}
