import Link from "next/link";
import { allLectures, courses } from "@/lib/data";
import { database } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { cap, shortDate } from "@/lib/dates";
import { Empty, LineBadge, PageTitle } from "@/components/ui";
import { Search as SearchIcon } from "@/components/icons";

export async function generateMetadata() {
  return { title: (await getT()).t.search.title };
}

/** "<<word>>" markers from ts_headline become <mark>; Markdown symbols are dropped. */
function Snippet({ text }: { text: string }) {
  const clean = text
    .replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^}]*)\}/g, "$1") // \text{SoC} → SoC
    .replace(/\\([a-zA-Z]+)/g, "$1") // \omega → omega
    .replace(/[{}$*_#`|]+/g, "")
    .replace(/(^|\s)>\s/g, "$1") // quote marks, not the >> markers
    .replace(/\s+/g, " ");
  return (
    <p className="mt-1 text-[0.95rem] text-[var(--ink-2)]">
      {clean.split(/(<<.*?>>)/).map((part, i) =>
        part.startsWith("<<") ? <mark key={i} className="rounded-[4px] bg-[var(--warn-bg)] px-0.5 font-semibold text-[var(--ink)]">{part.slice(2, -2)}</mark> : part,
      )}
    </p>
  );
}

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string; course?: string }> }) {
  const { t } = await getT();
  const { q = "", course = "" } = await searchParams;
  const query = q.trim().slice(0, 200);
  const list = await courses();
  const cmap = new Map(list.map((c) => [c.id, c]));
  let hits: { lecture_id: number; course_id: number; week: number; ord: number; date: string; snippet: string }[] = [];
  if (query) {
    const { data } = await database().rpc("search_notes", { p_query: query, ...(course ? { p_course: Number(course) } : {}) });
    hits = data ?? [];
  }
  const titles = new Map((await allLectures()).map((l) => [l.id, l.title]));

  return (
    <>
      <PageTitle title={t.search.title} />
      <form role="search" className="mb-10 flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-end">
        <label className="field flex-1">{t.search.label}
          <input className="input" type="search" name="q" defaultValue={query} placeholder={t.search.placeholder} autoFocus={!query} />
        </label>
        {list.length > 1 && (
          <label className="field sm:w-56">{t.cards.course}
            <select className="input" name="course" defaultValue={course}>
              <option value="">{t.search.allCourses}</option>
              {list.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
            </select>
          </label>
        )}
        <button className="btn btn-primary"><SearchIcon /> {t.search.label}</button>
      </form>
      {!query && <p className="muted max-w-[62ch]">{t.search.hint}</p>}
      {query && !hits.length && <Empty title={t.search.none}>{t.search.noneHint}</Empty>}
      {hits.length > 0 && (
        <>
          <p className="t-meta mb-3" role="status">{t.search.results(hits.length)}</p>
          <ol className="max-w-3xl">
            {hits.map((h) => {
              const c = cmap.get(h.course_id)!;
              return (
                <li key={h.lecture_id} className="border-b border-[var(--rule)] py-4">
                  <Link href={`/courses/${c.id}/lectures/${h.lecture_id}`} className="group block">
                    <span className="flex items-center gap-3">
                      <LineBadge code={c.code} color={c.color} />
                      <span className="t-meta num">{t.week(h.week)} · {cap(shortDate(h.date, t.intl))}</span>
                    </span>
                    <span className="mt-2 block text-[1.08rem] font-bold group-hover:underline">{titles.get(h.lecture_id)}</span>
                    <Snippet text={h.snippet} />
                  </Link>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}
