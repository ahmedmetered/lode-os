import Link from "next/link";
import { claudeConnected } from "@/lib/claude-auth";
import { database, STUDENT } from "@/lib/db";
import { cap, shortDate } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import { tally, type Section } from "@/lib/writing";
import AskClaude from "@/components/AskClaude";
import { Empty, PageTitle, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.write.title };
}

export default async function Write({ searchParams }: { searchParams: Promise<{ research?: string }> }) {
  const { t } = await getT();
  const sb = database();
  const claude = Boolean(await claudeConnected(STUDENT));
  const research = Number((await searchParams).research) || undefined;
  const { data: brief } = research ? await sb.from("research_briefs").select("id, question").eq("id", research).maybeSingle() : { data: null };
  const { data: docs } = await sb.from("documents").select("id, kind, title, sections, updated_at").order("updated_at", { ascending: false }).limit(50);

  return (
    <>
      <PageTitle title={t.write.title} />
      <p className="muted mb-4 max-w-[62ch] text-[1.02rem]">{t.write.intro}</p>
      <p role="note" className="callout mb-6 max-w-[62ch] text-[0.98rem] font-semibold">{t.write.integrity}</p>
        <div className="mb-12 flex flex-col gap-5">
          {(["report", "presentation"] as const).map((k) => (
            <AskClaude key={k} say={t.ownClaude.say.write(k) + (brief ? t.write.withBrief(brief.id, brief.question) : "")} connected={claude} t={t} title={t.write.kinds[k]} hint={t.ownClaude.writeHint} />
          ))}
        </div>
      <section aria-labelledby="docs" className="max-w-3xl">
        <SectionHead id="docs">{t.write.yours}</SectionHead>
        {!docs?.length && <Empty title={t.write.empty}>{t.write.emptyHint}</Empty>}
        <ul>
          {docs?.map((d) => {
            const s = d.sections as unknown as Section[];
            const n = tally(s);
            return (
              <li key={d.id} className="border-b border-[var(--rule)] py-3">
                <Link className="link hit font-bold" href={`/write/${d.id}`}>{d.title}</Link>
                <p className="t-meta">
                  {t.write.kinds[d.kind]} · {t.write.progress(n.edited + n.yours, n.ai, s.length)} · {t.write.updated} {cap(shortDate(d.updated_at.slice(0, 10), t.intl))}
                </p>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
