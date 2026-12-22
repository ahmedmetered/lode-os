import Link from "next/link";
import { notFound } from "next/navigation";
import { announcements, course as getCourse, lecturesWithNotes } from "@/lib/data";
import { shortDate, toISO } from "@/lib/dates";
import { adminItems, readNotes } from "@/lib/notes";
import { getT } from "@/lib/i18n";
import CourseHeader from "@/components/CourseHeader";
import { Empty, Markdown } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.course.tabs.changes };
}

export default async function Changes({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const fromNotes = (await lecturesWithNotes(c.id))
    .map((l) => ({ l, news: adminItems(readNotes(l.notes_md)!) }))
    .filter((x) => x.news.length)
    .map((x) => ({ ...x, a: null, date: x.l.date }));
  const posted = (await announcements(c.id)).map((a) => ({ l: null, news: null, a, date: toISO(new Date(a.posted_at)) }));
  const items = [...fromNotes, ...posted].sort((x, y) => y.date.localeCompare(x.date));

  return (
    <>
      <CourseHeader course={c} current="/changes" t={t} />
      <p className="muted mb-8 max-w-[62ch] text-[1.02rem]">{t.course.changesIntro}</p>
      {items.length === 0 && <Empty title={t.course.noChanges} />}
      <ol className="vline" style={{ ["--line" as string]: c.color }}>
        {items.map(({ l, news, a }) => a ? (
          <li key={`a${a.id}`} id={`a${a.id}`} className="relative scroll-mt-24 pb-8">
            <span className="vstation" style={{ top: "0.3rem" }} aria-hidden />
            <p className="mb-1">
              <span className="num font-extrabold">{shortDate(toISO(new Date(a.posted_at)), t.intl)}</span>
              <span className="t-meta ml-3">{t.materials.fromPage}</span>
            </p>
            <h2 className="font-bold">{a.title}</h2>
            <p className="max-w-[68ch] whitespace-pre-line break-words">{a.body}</p>
            {a.url && <a className="link hit t-meta" href={a.url} target="_blank" rel="noreferrer">{t.materials.original}</a>}
          </li>
        ) : (

          <li key={l.id} className="relative pb-8">
            <span className="vstation" style={{ top: "0.3rem" }} aria-hidden />
            <p className="mb-2">
              <Link href={`/courses/${c.id}/lectures/${l.id}#s4`} className="hit num font-extrabold hover:underline">{shortDate(l.date, t.intl)}</Link>
              <span className="t-meta num ml-3">{t.weekLecture(l.week, l.ord)}</span>
            </p>
            <Markdown compact>{news.map((x) => `- ${x}`).join("\n")}</Markdown>
          </li>
        ))}
      </ol>
    </>
  );
}
