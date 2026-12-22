import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import { setDeadline } from "@/lib/feature-actions";
import { cap, shortDate } from "@/lib/dates";
import type { Deadline } from "@/lib/data";
import type { Messages } from "@/lib/messages";
import { LineBadge } from "@/components/ui";
import { plain } from "@/lib/notes";

type Course = { id: number; code: string; color: string };

/** Dates found in the notes that the student hasn't decided on yet. */
export default function Deadlines({ items: all, courses, t }: { items: Deadline[]; courses: Map<number, Course>; t: Messages }) {
  // Later lectures often repeat a date already announced: show each course's date once.
  const seen = new Set<string>();
  const items = all.filter((d) => !seen.has(`${d.course_id}|${d.date}`) && Boolean(seen.add(`${d.course_id}|${d.date}`)));
  if (!items.length) return null;
  return (
    <ul>
      {items.map((d) => {
        const c = d.course_id ? courses.get(d.course_id) : undefined;
        return (
          <li key={d.id} className="border-b border-[var(--rule)] py-3 last:border-b-0">
            <p className="flex items-baseline gap-3">
              <span className="num shrink-0 font-extrabold">{cap(shortDate(d.date, t.intl))}</span>
              {c && <LineBadge code={c.code} color={c.color} />}
            </p>
            <p className="mt-1 font-semibold">{d.title}{d.time && <span className="num t-meta"> · {d.time}</span>}</p>
            {d.source_text && <p className="mt-1 line-clamp-2 text-[0.92rem] text-[var(--ink-2)]">{plain(d.source_text).replace(/[*_]/g, "")}</p>}
            {d.lecture_id && c && (
              <Link href={`/courses/${c.id}/lectures/${d.lecture_id}`} className="link hit t-meta">{t.deadlines.from(c.code)}</Link>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {(["accepted", "dismissed"] as const).map((status) => (
                <form key={status} action={setDeadline}>
                  <input type="hidden" name="id" value={d.id} />
                  <input type="hidden" name="status" value={status} />
                  <SubmitButton className={`btn btn-small ${status === "accepted" ? "btn-primary" : ""}`}>
                    {status === "accepted" ? t.deadlines.add : t.deadlines.dismiss}
                  </SubmitButton>
                </form>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
