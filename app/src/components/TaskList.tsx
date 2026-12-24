import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { toggleTask } from "@/lib/actions";
import type { Course, Task } from "@/lib/data";
import type { Messages, TaskKind } from "@/lib/messages";
import { shortDate } from "@/lib/dates";
import { Check } from "./icons";
import { LineBadge } from "./ui";

/** What the task is, in the student's language. */
export function taskTitle(task: Task, t: Messages) {
  const what = task.title || (task.week != null && task.ord != null ? t.weekLecture(task.week, task.ord) : "");
  return what;
}

/** A day's tasks as a departures board: line badge, what, minutes, and a tick. */
export default function TaskList({ tasks, courses, t, showDate = false }: {
  tasks: Task[]; courses: Map<number, Course>; t: Messages; showDate?: boolean;
}) {
  return (
    <ul>
      {tasks.map((task) => {
        const c = task.course_id ? courses.get(task.course_id) : undefined;
        const what = taskTitle(task, t);
        const kind = t.task.kind[task.kind as TaskKind] ?? task.kind;
        const label = what ? `${kind}: ${what}` : kind;
        const href = task.lecture_id && c ? `/courses/${c.id}/lectures/${task.lecture_id}` : c ? `/courses/${c.id}/tips` : undefined;
        return (
          <li key={task.id} className="grid grid-cols-[auto_auto_1fr_auto] items-start gap-x-3 border-b border-[var(--rule)] py-3 last:border-b-0">
            <form action={toggleTask}>
              <input type="hidden" name="id" value={task.id} />
              <SubmitButton
                className={`grid h-7 w-7 place-items-center border-2 transition-colors ${task.done ? "border-[var(--go)] bg-[var(--go)] text-white" : "border-[var(--ink)] hover:bg-[var(--panel-2)]"}`}
                aria-label={task.done ? t.task.markUndone(label) : t.task.markDone(label)}
                aria-pressed={!!task.done}
              >
                {task.done ? <Check size={16} /> : null}
              </SubmitButton>
            </form>
            <span className="flex flex-col items-start gap-1 pt-0.5 sm:flex-row sm:items-center sm:gap-3">
              {c ? <LineBadge code={c.code} color={c.color} /> : <span className="badge border-2 border-[var(--rule)]">-</span>}
              <span className="num w-[3.4rem] text-[0.92rem] font-extrabold leading-tight">
                {task.week != null && task.ord != null ? t.weekLectureShort(task.week, task.ord) : "-"}
                {showDate && <span className="t-meta block text-[0.8rem] font-semibold">{shortDate(task.date, t.intl)}</span>}
              </span>
            </span>
            <p className={`min-w-0 pt-0.5 leading-snug ${task.done ? "line-through opacity-55" : ""}`}>
              <span className="font-extrabold">{kind}</span>
              {what && <span className="text-[var(--ink-2)]">: </span>}
              {what && (href ? <Link href={href} className="font-semibold hover:underline">{what}</Link> : <span className="font-semibold">{what}</span>)}
            </p>
            <span className="num pt-0.5 text-[0.92rem] font-extrabold">{t.minutes(task.minutes)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The day's capacity band: planned minutes against the daily time; overflow drawn in red past the end. */
export function CapacityBand({ tasks, daily, label }: { tasks: Task[]; daily: number; label: string }) {
  const done = tasks.filter((x) => x.done).reduce((a, x) => a + x.minutes, 0);
  const planned = tasks.reduce((a, x) => a + x.minutes, 0);
  const scale = Math.max(daily, planned);
  const pct = (m: number) => `${(m / scale) * 100}%`;
  const inside = Math.min(planned, daily);
  return (
    <div className="cap" role="img" aria-label={label}>
      <span className="done" style={{ width: pct(Math.min(done, inside)) }} />
      <span style={{ width: pct(Math.max(0, inside - done)) }} />
      {planned > daily && <span className="over" style={{ width: pct(planned - daily) }} />}
    </div>
  );
}
