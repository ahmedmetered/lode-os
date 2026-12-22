import Link from "next/link";
import type { Course, Exam, LectureRow as Lecture } from "@/lib/data";
import type { Messages } from "@/lib/messages";
import { daysBetween, shortDate } from "@/lib/dates";
import { Countdown, LineBadge, isWorking } from "./ui";

type Seg = "studied" | "ready" | "pending" | "alert" | "future";

/** Fills, not outlines: narrow segments with borders read as a row of zeros. */
const SEG: Record<Seg, string> = {
  studied: "bg-[var(--c)]",
  ready: "bg-[color-mix(in_oklab,var(--c)_38%,var(--ground))]",
  pending: "seg-pending",
  alert: "bg-[var(--stop-ink)]",
  future: "bg-[var(--panel-2)]",
};

/**
 * A course as a progress bar to its exam: one segment per lecture (solid once studied,
 * tinted when the notes are ready, striped while on the way), with the exam countdown beside it.
 * The whole bar is one link to the course; each lecture is a row there.
 */
export default function CourseProgress({ course, lectures, studied, exam, today, t }: {
  course: Course; lectures: Lecture[]; studied: Set<number>; exam: Exam | undefined; today: string; t: Messages;
}) {
  const days = exam ? daysBetween(today, exam.date) : null;
  const held = lectures.filter((l) => l.date <= today);
  const done = held.filter((l) => studied.has(l.id)).length;

  const kind = (l: Lecture): Seg =>
    l.date > today && l.state !== "ready" ? "future"
    : studied.has(l.id) ? "studied"
    : isWorking(l.state) || l.state === "waiting_for_notes" ? "pending"
    : l.state === "ready" ? "ready" : "alert";

  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 sm:gap-x-6 xl:grid-cols-[auto_1fr_auto]">
      <div className="flex items-center gap-3 sm:w-48">
        <LineBadge code={course.code} color={course.color} large href={`/courses/${course.id}`} />
        <Link href={`/courses/${course.id}`} className="hidden min-w-0 leading-tight hover:underline sm:block">
          <span className="line-clamp-2 text-[0.92rem] font-bold">{course.title}</span>
        </Link>
      </div>

      <Link href={`/courses/${course.id}`} className="hit group block rounded-[10px]" style={{ ["--c" as string]: course.color }}
        aria-label={`${course.title}: ${lectures.length ? t.line.progress(done, held.length) : t.line.noLectures}`}>
        <p className="t-meta num mb-1.5 group-hover:text-[var(--ink)]" aria-hidden>{lectures.length ? t.line.progress(done, held.length) : t.line.noLectures}</p>
        <span className="flex h-2.5 gap-[3px]" aria-hidden>
          {lectures.map((l) => <span key={l.id} className={`min-w-[4px] max-w-10 flex-1 rounded-full ${SEG[kind(l)]}`} />)}
          {lectures.length === 0 && <span className="flex-1 rounded-full bg-[var(--panel-2)]" />}
        </span>
      </Link>

      <div className="col-span-2 flex min-w-0 items-center justify-end gap-3 xl:col-span-1 xl:max-w-[18rem]">
        {exam && days != null ? (
          <Link href="/exams" className="flex min-w-0 max-w-full items-center gap-3 text-right">
            <span className="min-w-0 leading-tight">
              <span className="line-clamp-2 text-[0.82rem] font-bold">{exam.title}</span>
              <span className="t-meta block">{shortDate(exam.date, t.intl)}</span>
            </span>
            <Countdown days={days} t={t} />
          </Link>
        ) : (
          <Link href="/exams" className="hit t-meta font-semibold underline">{t.line.noExam}</Link>
        )}
      </div>
    </div>
  );
}

/** The legend, drawn with the same marks the bar uses. */
export function ProgressLegend({ t }: { t: Messages }) {
  const item = (cls: string, label: string) => (
    <span className="inline-flex items-center gap-1.5"><span aria-hidden className={`inline-block h-2.5 w-5 rounded-full ${cls}`} style={{ ["--c" as string]: "var(--ink)" }} />{label}</span>
  );
  return (
    <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
      {item(SEG.studied, t.line.legend.studied)}
      {item(SEG.ready, t.line.legend.ready)}
      {item(SEG.pending, t.line.legend.pending)}
      {item(SEG.future, t.line.legend.later)}
    </span>
  );
}
