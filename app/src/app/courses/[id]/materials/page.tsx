import Link from "next/link";
import { notFound } from "next/navigation";
import { course as getCourse, courseFiles } from "@/lib/data";
import { deleteCourseFile } from "@/lib/feature-actions";
import { getT } from "@/lib/i18n";
import CourseHeader from "@/components/CourseHeader";
import AskClaude from "@/components/AskClaude";
import { claudeConnected } from "@/lib/claude-auth";
import { database } from "@/lib/db";
import SubmitButton from "@/components/SubmitButton";
import { Empty } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.materials.title };
}

export default async function Materials({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const files = await courseFiles(c.id);
  const x = t.scans, claude = Boolean(await claudeConnected(c.user_id));
  // Files whose pages are pictures, or were until Lode read them.
  const { data: scans, error } = await database().from("pdf_files").select("id, name, kind, pages, has_text, ai_pages").eq("course_id", c.id).gt("pages", 0).or("has_text.eq.false,ai_pages.gt.0").order("kind").order("name");
  if (error) throw new Error(error.message);
  const folders = [...new Set(files.map((f) => f.folder))];

  return (
    <>
      <CourseHeader course={c} current="/materials" t={t} />
      {!files.length && (
        <Empty title={t.materials.none}>{t.materials.noneHint} <Link className="link" href="/settings">{t.materials.setup}</Link></Empty>
      )}
      {files.length > 0 && <p className="muted mb-8 max-w-[62ch] text-[1.02rem]">{t.materials.intro}</p>}
      {scans.length > 0 && (
        <details className="panel mb-10 max-w-3xl p-5" open={scans.some((s) => s.ai_pages > 0)}>
          <summary className="t-title cursor-pointer">{x.title} <span className="t-meta num ml-1">{t.materials.files(scans.length)}</span></summary>
          <p className="muted mt-2">{x.intro}</p>
          <ul className="mt-3">
            {scans.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--rule)] py-3">
                <span className="min-w-0 flex-1 basis-56">
                  <a className="hit break-words font-semibold hover:underline" href={`/api/pdf/${s.id}`} target="_blank" rel="noreferrer">{s.name}</a>
                  <span className="t-meta num block">{s.kind === "paper" && `${x.paper} · `}{x.pages(s.pages)}</span>
                </span>
                <span className="t-meta num font-semibold">{s.ai_pages >= s.pages ? (s.has_text ? x.done : x.nothing) : s.ai_pages > 0 ? x.working(s.ai_pages, s.pages) : x.todo}</span>
                {s.ai_pages < s.pages && <AskClaude quiet say={t.ownClaude.say.read(s.name, s.id)} connected={claude} t={t} title={x.read} hint={t.ownClaude.readHint} className="basis-full" />}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex max-w-3xl flex-col gap-8">
        {folders.map((folder) => {
          const inside = files.filter((f) => f.folder === folder);
          return (
            <section key={folder} aria-label={folder || t.materials.title}>
              <h2 className="t-head">{folder || t.materials.title} <span className="t-meta num ml-2">{t.materials.files(inside.length)}</span></h2>
              <ul>
                {inside.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-4 border-b border-[var(--rule)] py-1.5">
                    <a className="hit min-w-0 break-words font-semibold hover:underline" href={`/api/materials/${f.id}`} target="_blank" rel="noreferrer">{f.name.replace(/\.pdf$/i, "")}</a>
                    <form action={deleteCourseFile} className="shrink-0">
                      <input type="hidden" name="id" value={f.id} />
                      <SubmitButton className="link hit t-meta" aria-label={t.materials.removeOne(f.name)}>{t.materials.remove}</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
