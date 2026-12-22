import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { LectureState } from "@/lib/data";
import type { Messages } from "@/lib/messages";
import { onLine } from "@/lib/lines";

/** Wide tables scroll sideways in their own box, which the keyboard can reach. */
function ScrollTable({ children }: { children?: React.ReactNode }) {
  return <div className="table-scroll" tabIndex={0}><table>{children}</table></div>;
}

export function Markdown({ children, compact = false }: { children: string; compact?: boolean }) {
  return (
    <div className={`prose-notes${compact ? " prose-compact" : ""}`}>
      <ReactMarkdown components={{ table: ScrollTable }} remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore" }]]}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

const tagClass: Record<LectureState, string> = {
  queued: "tag-work", downloading: "tag-work", transcribing: "tag-work", writing: "tag-work",
  waiting_for_notes: "tag-wait", ready: "tag-ok", needs_review: "tag-bad", failed: "tag-bad",
};

export function StateTag({ state, t }: { state: LectureState; t: Messages }) {
  return <span className={`tag ${tagClass[state]}`}>{t.state[state]}</span>;
}

export const isWorking = (s: LectureState) => s === "queued" || s === "downloading" || s === "transcribing" || s === "writing";

/** The course's line badge: its code on its colour. */
export function LineBadge({ code, color, large = false, href, title }: {
  code: string; color: string; large?: boolean; href?: string; title?: string;
}) {
  const badge = (
    <span className={`badge${large ? " badge-lg" : ""}`} style={{ background: color, color: onLine(color) }} title={title}>
      {code}
    </span>
  );
  return href ? <Link href={href} className="hit inline-flex">{badge}</Link> : badge;
}

export function PageTitle({ title, children, sub }: { title: string; children?: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b-4 border-[var(--rule-strong)] pb-4">
      <div className="min-w-0">
        <h1 className="t-display">{title}</h1>
        {sub && <div className="muted mt-2 max-w-[62ch]">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function SectionHead({ id, children, aside }: { id?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-[var(--rule)] pb-2">
      <h2 id={id} className="t-head">{children}</h2>
      {aside && <span className="t-meta num text-right">{aside}</span>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="panel px-5 py-5">
      <p className="font-bold">{title}</p>
      {children && <div className="muted mt-1 text-[0.92rem]">{children}</div>}
    </div>
  );
}

export function Progress({ value, label }: { value: number | null; label: string }) {
  if (value == null) {
    return <div className="bar bar-indeterminate" role="progressbar" aria-label={label}><span /></div>;
  }
  const pct = Math.round(value * 100);
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Days to an exam on one fixed ramp: more than 14 quiet, 4–14 heavy, 3 or fewer inverted. */
export function Countdown({ days, t }: { days: number; t: Messages }) {
  const step = days <= 3 ? 2 : days <= 14 ? 1 : 0;
  return (
    <span
      className={`num inline-flex items-baseline gap-1 leading-none ${step === 2 ? "rounded-[10px] bg-[var(--inverse)] px-2 py-1.5 text-[var(--on-inverse)]" : ""}`}
    >
      <span className={step === 0 ? "text-[1.6rem] font-semibold" : "text-[2rem] font-extrabold"}>{days}</span>
      <span className="text-[0.8rem] font-bold">{t.days(days)}</span>
    </span>
  );
}
