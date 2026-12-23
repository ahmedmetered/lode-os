import Link from "next/link";
import type { Course } from "@/lib/data";
import type { Messages } from "@/lib/messages";
import { onLine } from "@/lib/lines";
import { Download } from "./icons";

export type CourseTab = "" | "/materials" | "/tips" | "/changes" | "/formulas" | "/glossary" | "/practice" | "/exam" | "/oral" | "/ask" | "/setup";

/** A course page opens like a line's platform sign: the coloured band, the badge, the name. */
export default function CourseHeader({ course, current, t }: { course: Course; current: CourseTab; t: Messages }) {
  const tabs: { seg: CourseTab; label: string }[] = [
    { seg: "", label: t.course.tabs.lectures },
    { seg: "/materials", label: t.courseTabs.materials },
    { seg: "/tips", label: t.course.tabs.tips },
    { seg: "/changes", label: t.course.tabs.changes },
    { seg: "/formulas", label: t.courseTabs.formulas },
    { seg: "/glossary", label: t.courseTabs.glossary },
    { seg: "/practice", label: t.courseTabs.practice },
    { seg: "/exam", label: t.courseTabs.exam },
    { seg: "/oral", label: t.courseTabs.oral },
    { seg: "/ask", label: t.courseTabs.ask },
    { seg: "/setup", label: t.course.tabs.setup },
  ];
  return (
    <header className="mb-8" style={{ ["--line" as string]: course.color }}>
      <div className="h-3 rounded-full" style={{ background: course.color }} aria-hidden />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 pt-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3">
          <span
            className="grid h-16 min-w-[4.5rem] max-w-full shrink-0 place-items-center whitespace-nowrap rounded-[14px] px-2 text-[1.5rem] font-extrabold"
            style={{ background: course.color, color: onLine(course.color), fontVariationSettings: '"wdth" 82' }}
          >
            {course.code}
          </span>
          <div className="min-w-0 flex-[1_1_12rem]">
            <h1 className="t-display">{course.title}</h1>
            {course.professor && <p className="muted mt-1 font-semibold">{course.professor}</p>}
          </div>
        </div>
        <a className="btn btn-small" href={`/api/courses/${course.id}/export`}>
          <Download size={16} /> {t.course.download}
        </a>
      </div>
      <nav aria-label={course.code} className="no-print mt-6 flex gap-x-6 overflow-x-auto md:flex-wrap border-b border-[var(--rule)] [scrollbar-width:none]">
        {tabs.map((x) => (
          <Link key={x.seg} href={`/courses/${course.id}${x.seg}`} className="tab whitespace-nowrap" aria-current={current === x.seg ? "page" : undefined}>
            {x.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
