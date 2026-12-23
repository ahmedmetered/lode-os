import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { notFound } from "next/navigation";
import { course as getCourse, courses, slots } from "@/lib/data";
import { LINE_COLORS, onLine } from "@/lib/lines";
import { addSlot, deleteCourse, deleteSlot, updateCourse } from "@/lib/actions";
import DeleteZone from "@/components/DeleteZone";
import { cap, dayName } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import CourseHeader from "@/components/CourseHeader";
import { SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.course.tabs.setup };
}

export default async function Setup({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ busy?: string }> }) {
  const { t } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const ss = await slots(c.id);
  const all = await courses();
  const day = (d: number) => cap(dayName(d, t.intl));
  const { busy } = await searchParams;

  return (
    <>
      <CourseHeader course={c} current="/setup" t={t} />
      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="timetable">
          <SectionHead id="timetable">{t.course.timetable}</SectionHead>
          <p className="muted mb-5">{t.course.timetableHint}</p>
          {ss.length > 0 && (
            <ul className="mb-6">
              {ss.map((s) => (
                <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-[var(--rule)] py-3">
                  <span>
                    <span className="font-extrabold">{day(s.weekday)}</span>
                    <span className="num ml-3 font-semibold">{s.start}–{s.end}</span>
                    {s.room && <span className="t-meta ml-3">{s.room}</span>}
                  </span>
                  <form action={deleteSlot}>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton className="btn btn-small" aria-label={t.course.removeSlot(day(s.weekday), s.start)}>{t.course.remove}</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={addSlot} clear className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <input type="hidden" name="course_id" value={c.id} />
            <label className="field col-span-2 sm:col-span-1">{t.course.day}
              <select className="input" name="weekday" defaultValue="1">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{day(d)}</option>)}
              </select>
            </label>
            <label className="field">{t.course.from}<input className="input" type="time" name="start" required defaultValue="10:15" /></label>
            <label className="field">{t.course.to}<input className="input" type="time" name="end" required defaultValue="12:15" /></label>
            <label className="field col-span-2 sm:col-span-1">{t.course.room}<input className="input" name="room" placeholder="B2.2.12" /></label>
            <div className="col-span-2 sm:col-span-4"><SubmitButton className="btn btn-primary">{t.course.addSlot}</SubmitButton></div>
          </ActionForm>
        </section>

        <section aria-labelledby="course-settings">
          <SectionHead id="course-settings">{t.course.settings}</SectionHead>
          <ActionForm action={updateCourse} saved={t.course.saved} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="id" value={c.id} />
            <fieldset className="sm:col-span-2">
              <legend className="field">{t.course.lineColor}</legend>
              <p className="t-meta mb-3 mt-1">{t.course.lineColorHint}</p>
              <div className="grid grid-cols-4 gap-x-3 gap-y-4">
                {LINE_COLORS.map((col, i) => {
                  const others = all.filter((o) => o.id !== c.id && o.color === col).map((o) => o.code);
                  return (
                    <label key={col} className="swatch">
                      <input type="radio" name="color" value={col} defaultChecked={col === c.color} className="sr-only" />
                      <span className="swatch-plate" style={{ background: col, color: onLine(col) }} aria-hidden>{c.code.length > 6 ? `${c.code.slice(0, 5)}…` : c.code}</span>
                      <span className="swatch-name">{t.course.colorNames[i]}</span>
                      {others.length > 0 && <span className="t-meta text-[0.8rem]">{t.course.usedBy(others.join(", "))}</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <label className="field sm:col-span-2">{t.courses.titleField}<input className="input" name="title" maxLength={200} defaultValue={c.title} /></label>
            <label className="field sm:col-span-2">{t.courses.professor}<input className="input" name="professor" defaultValue={c.professor} /></label>
            <label className="field">{t.courses.firstLecture}<input className="input" type="date" name="start_date" defaultValue={c.start_date} /></label>
            <label className="field">{t.courses.lastLecture}<input className="input" type="date" name="end_date" defaultValue={c.end_date ?? ""} /></label>
            <label className="field">{t.course.spokenLanguage}
              <select className="input" name="spoken_language" defaultValue={c.spoken_language ?? ""}>
                <option value="">{t.courses.detect}</option>
                <option value="en">{t.courses.langEnglish}</option>
                <option value="it">{t.courses.langItalian}</option>
              </select>
            </label>
            <label className="field">{t.course.notesLanguage}
              <select className="input" name="language" defaultValue={c.language}>
                <option value="English">{t.courses.langEnglish}</option>
                <option value="Italian">{t.courses.langItalian}</option>
              </select>
            </label>
            <div className="sm:col-span-2"><SubmitButton className="btn btn-primary">{t.course.save}</SubmitButton></div>
          </ActionForm>
        </section>
      </div>
      <DeleteZone action={deleteCourse} name="course" value={c.id} {...t.course.del} busy={busy ? t.course.del.busy : undefined} />
    </>
  );
}
