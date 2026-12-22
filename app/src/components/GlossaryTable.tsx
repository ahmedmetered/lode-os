"use client";
import { useState } from "react";
import Link from "next/link";
import type { Entry } from "@/lib/glossary-terms";
import { MESSAGES, type Locale } from "@/lib/messages";

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");

export default function GlossaryTable({ entries, refs, courseId, locale }: { entries: Entry[]; refs: Record<number, string>; courseId: number; locale: Locale }) {
  const g = MESSAGES[locale].glossary;
  const [find, setFind] = useState("");
  const shown = entries.filter((e) => fold(`${e.en} ${e.it} ${e.meaning}`).includes(fold(find.trim())));
  // The student's own language comes first.
  const cols = locale === "it" ? (["it", "en"] as const) : (["en", "it"] as const);
  return (
    <>
      <label className="field no-print mb-4 max-w-sm">{g.filter}<input className="input" type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
      <p role="status" className="t-meta num mb-2">{shown.length ? g.count(shown.length) : g.noMatch}</p>
      <dl>
        {shown.map((e) => (
          <div key={e.en} className="grid break-inside-avoid gap-x-6 gap-y-1 border-t border-[var(--rule)] py-3 md:grid-cols-[minmax(12rem,18rem)_1fr]">
            <dt className="min-w-0 break-words">
              {cols.map((k, i) => <span key={k} lang={k} className={`block ${i ? "text-[var(--ink-2)]" : "text-[1.05rem] font-extrabold"}`}><span className="sr-only">{g[k]}: </span>{e[k]}</span>)}
            </dt>
            <dd className="min-w-0">
              {e.meaning}
              <span className="mt-1 flex flex-wrap gap-x-3 text-[0.92rem]">
                {e.lectures.map((id) => refs[id] && <Link key={id} className="link hit" href={`/courses/${courseId}/lectures/${id}`}>{refs[id]}</Link>)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
