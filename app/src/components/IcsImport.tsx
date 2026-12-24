"use client";
import { useActionState } from "react";
import { importSlots, readIcs, type IcsState } from "@/lib/feature-actions";
import { MESSAGES, type Locale } from "@/lib/messages";
import SubmitButton from "@/components/SubmitButton";

type Course = { id: number; code: string; title: string };

export default function IcsImport({ courses, locale, days }: { courses: Course[]; locale: Locale; days: string[] }) {
  const t = MESSAGES[locale];
  const [read, readAction] = useActionState<IcsState, FormData>(readIcs, {});
  const [done, importAction] = useActionState<IcsState, FormData>(importSlots, {});
  return (
    <div>
      <form action={readAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="field flex-1">{t.ics.file}
          <input className="input" type="file" name="file" accept=".ics,text/calendar" required />
        </label>
        <SubmitButton className="btn">{t.ics.read}</SubmitButton>
      </form>
      {read.error && <p role="alert" className="mt-3 callout callout-bad font-semibold">{read.error}</p>}
      {read.lessons && !done.imported && (
        <form action={importAction} className="mt-6">
          <h3 className="t-head mb-2">{t.ics.preview} · {t.ics.events(read.lessons.length)}</h3>
          <ul>
            {read.lessons.map((l, i) => (
              <li key={l.key} className="grid gap-2 border-b border-[var(--rule)] py-3 sm:grid-cols-[1fr_14rem] sm:items-center">
                <span>
                  <span className="block font-bold">{l.summary}</span>
                  <span className="t-meta num">{days[l.weekday - 1]} {l.start}-{l.end}{l.room ? ` · ${l.room}` : ""}</span>
                </span>
                <label className="sr-only" htmlFor={`c${i}`}>{t.ics.course}</label>
                <select id={`c${i}`} className="input" name={`course_${i}`} defaultValue={l.courseId ?? ""}>
                  <option value="">{t.ics.skip}</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
                </select>
                <input type="hidden" name={`weekday_${i}`} value={l.weekday} />
                <input type="hidden" name={`start_${i}`} value={l.start} />
                <input type="hidden" name={`end_${i}`} value={l.end} />
                <input type="hidden" name={`room_${i}`} value={l.room} />
              </li>
            ))}
          </ul>
          <SubmitButton className="btn btn-primary mt-4">{t.ics.import}</SubmitButton>
          {done.error && <p role="alert" className="mt-3 text-[var(--stop-ink)]">{done.error}</p>}
        </form>
      )}
      {done.imported !== undefined && <p role="status" className="mt-4 font-semibold">{t.ics.imported(done.imported)}</p>}
    </div>
  );
}
