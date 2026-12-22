import Link from "next/link";
import { Spark } from "@/components/Mark";
import { notFound } from "next/navigation";
import { course as getCourse, courseFiles, lecturesFull, nextExamByCourse, studiedLectures } from "@/lib/data";
import { daysBetween, longDate, shortDate, todayISO } from "@/lib/dates";
import { bullets, lectureTitle, plain, readNotes } from "@/lib/notes";
import { getT } from "@/lib/i18n";
import CourseHeader from "@/components/CourseHeader";
import UploadLecture from "@/components/UploadLecture";
import LiveRefresh from "@/components/LiveRefresh";
import { Countdown, Empty, Progress, StateTag, isWorking } from "@/components/ui";

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { t, locale } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const today = todayISO();
  const ls = await lecturesFull(c.id);
  const materials = (await courseFiles(c.id)).map((m) => ({ name: m.name, folder: m.folder, path: m.file_path }));
  const lectureNames = ls.map((l) => ({ id: l.id, date: l.date, label: `${t.weekLecture(l.week, l.ord)} (${l.title || t.sameDay.unnamed})` }));
  const studied = await studiedLectures();
  const exam = (await nextExamByCourse(today)).get(c.id);
  const weeks = [...new Set(ls.map((l) => l.week))];

  return (
    <>
      <LiveRefresh active={ls.some((l) => isWorking(l.state))} />
      <CourseHeader course={c} current="" t={t} />
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_23rem]">
        <section aria-label={t.course.tabs.lectures} style={{ ["--line" as string]: c.color }}>
          {ls.length === 0 && <Empty title={t.course.noLectures}>{t.course.noLecturesHint}</Empty>}
          {weeks.map((w) => (
            <div key={w} className="vline">
              <h2 className="t-head relative pb-1 pt-4">{t.week(w)}</h2>
              <ol>
                {ls.filter((l) => l.week === w).map((l) => {
                  const n = l.state === "ready" ? readNotes(l.notes_md) : null;
                  const topics = n ? bullets(n.sections[1]).slice(1, 3).map(plain) : [];
                  const cls = studied.has(l.id) ? "studied" : isWorking(l.state) || l.state === "waiting_for_notes" ? "pending" : l.state === "ready" ? "" : "alert";
                  return (
                    <li key={l.id} className="relative">
                      <span className={`vstation ${cls}`} aria-hidden />
                      <Link href={`/courses/${c.id}/lectures/${l.id}`} className="group block py-3 pr-3 pl-1 hover:bg-[var(--panel)]">
                        <p className="t-meta num font-semibold">{t.lectureOfWeek(l.ord)} · {shortDate(l.date, t.intl)}{l.source === "slides" && ` · ${t.slidesOnly.tag}`}</p>
                        <p className="mt-0.5 text-[1.08rem] font-bold leading-snug group-hover:underline">
                          {lectureTitle(n) || (l.state === "ready" ? t.course.notes : t.course.notesComing)}
                        </p>
                        {topics.length > 0 && <p className="muted mt-1 line-clamp-2 text-[0.92rem]">{topics.join(" · ")}</p>}
                        {l.state !== "ready" && <div className="mt-2"><StateTag state={l.state} t={t} /></div>}
                        {isWorking(l.state) && <div className="mt-3 max-w-sm"><Progress value={l.progress} label={t.state[l.state]} /></div>}
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
          {ls.length > 0 && (
            <div className="vline pb-2">
              <Spark className={`absolute left-[0.35rem] top-3.5 h-7 w-7 ${exam ? "text-[var(--gold)]" : "text-[var(--ground)]"}`} outline />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 pl-1">
                {exam ? (
                  <>
                    <div>
                      <p className="font-extrabold">{exam.title}</p>
                      <p className="t-meta">{longDate(exam.date, t.intl)}{exam.time && ` · ${exam.time}`}</p>
                    </div>
                    <Countdown days={daysBetween(today, exam.date)} t={t} />
                  </>
                ) : (
                  <Link href="/exams" className="link hit">{t.line.noExam}</Link>
                )}
              </div>
            </div>
          )}
        </section>
        <aside aria-label={t.upload.title} className="lg:sticky lg:top-8 lg:self-start">
          <UploadLecture courseId={c.id} defaultDate={today} locale={locale} materials={materials} lectures={lectureNames} spoken={c.spoken_language === "en" || (!c.spoken_language && /engl/i.test(c.language)) ? "en" : "it"} />
        </aside>
      </div>
    </>
  );
}
