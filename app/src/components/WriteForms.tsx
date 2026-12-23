"use client";
// The writing editor: one section or slide at a time.
import { useActionState, useState } from "react";
import { saveSection, type SaveState } from "@/lib/writing-actions";
import { sectionVersion } from "@/lib/section-version";
import { type DocKind, type Section, type Status } from "@/lib/writing";
import { MESSAGES, type Locale } from "@/lib/messages";
import SubmitButton from "@/components/SubmitButton";
import Problem from "@/components/Problem";

const TAG: Record<Status, string> = {
  empty: "border border-[var(--rule-strong)] text-[var(--ink)]",
  ai: "bg-[var(--warn-bg)] text-[var(--warn-ink)]",
  edited: "bg-[var(--panel)] text-[var(--ink)]",
  yours: "bg-[var(--panel)] text-[var(--ink)]",
};

export function StatusTag({ status, locale }: { status: Status; locale: Locale }) {
  return <span className={`inline-block px-2 py-0.5 text-[0.92rem] font-bold ${TAG[status]}`}>{MESSAGES[locale].write.status[status]}</span>;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function SectionEditor({ doc, kind, section, n, locale }: {
  doc: number; kind: DocKind; section: Section; n: number; locale: Locale;
}) {
  const t = MESSAGES[locale];
  const slide = kind === "presentation";
  // `base` is the saved text these fields started from.
  const [base, setBase] = useState(section);
  const [body, setBody] = useState(section.body);
  const [notes, setNotes] = useState(section.notes);
  const [heading, setHeading] = useState(section.heading);
  const [saved, save, saving] = useActionState<SaveState, FormData>(saveSection, {});
  const dirty = body !== base.body || notes !== base.notes || heading !== base.heading;
  // The saved text is newer than these fields: after our own save, or because the AI app wrote it. What
  // was typed and not saved is never replaced: saving it then is refused, and the student is told.
  const now = sectionVersion(section), newer = now !== sectionVersion(base), ours = saved.version === now;
  if (newer && (ours || !dirty)) {
    setBase(section);
    if (!ours) { setBody(section.body); setNotes(section.notes); }
    if (!ours || heading.trim() === section.heading) setHeading(section.heading);
  }
  const problem = saved.error ?? (newer && dirty && !ours ? t.write.changed : undefined);
  const id = `s-${section.id}`;

  return (
    <div className="flex flex-col gap-3">
      <form action={save} className="flex flex-col gap-3" aria-label={`${slide ? t.write.slide : t.write.section} ${n}`}>
        <input type="hidden" name="doc" value={doc} />
        <input type="hidden" name="section" value={section.id} />
        <input type="hidden" name="was" value={sectionVersion(base)} />
        <label className="field">{t.write.heading}
          <input className="input font-bold" name="heading" value={heading} onChange={(e) => setHeading(e.target.value)} maxLength={200} required />
        </label>
        <label className="field">{slide ? t.write.bullets : t.write.text}
          <textarea className={`input py-2 ${slide ? "min-h-32" : "min-h-64"} leading-relaxed`} name="body" value={body}
            onChange={(e) => setBody(e.target.value)} maxLength={20000} aria-describedby={`${id}-count`} />
        </label>
        {slide && (
          <label className="field">{t.write.notes}
            <textarea className="input min-h-24 py-2" name="notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={3000} />
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton className="btn btn-small" disabled={!dirty}>{t.write.save}</SubmitButton>
          <span id={`${id}-count`} role="status" className="t-meta">
            {dirty ? <span className="font-bold">{t.write.unsaved}</span> : saved.ok && !saving ? t.write.saved : ""}
            {!slide && <> · <span className="num">{t.write.wordsCount(words(body))}</span>{section.words ? ` (${t.write.target(section.words)})` : ""}</>}
          </span>
        </div>
        <Problem text={problem} />
      </form>
    </div>
  );
}

/** A small button that asks before it submits (remove, delete). */
export function ConfirmSubmit({ label, confirm, className }: { label: string; confirm: string; className?: string }) {
  return (
    <button type="submit" className={className ?? "btn btn-small"} onClick={(e) => { if (!window.confirm(confirm)) e.preventDefault(); }}>
      {label}
    </button>
  );
}
