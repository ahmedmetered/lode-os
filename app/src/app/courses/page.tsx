import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { courses, allLectures } from "@/lib/data";
import { createCourse } from "@/lib/actions";
import { todayISO } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import { LineBadge, PageTitle, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.courses.title };
}

export default async function Courses() {
  const { t, locale } = await getT();
  const list = await courses();
  const allL = await allLectures();
  return (
    <>
      <PageTitle title={t.courses.title} />
      {list.length > 0 && (
        <ul className="mb-12">
          {list.map((c) => {
            const ready = allL.filter((l) => l.course_id === c.id && l.state === "ready").length;
            return (
              <li key={c.id} className="border-b border-[var(--rule)]">
                <Link href={`/courses/${c.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
                  <LineBadge code={c.code} color={c.color} large />
                  <span className="min-w-0 flex-[1_1_10rem]">
                    <span className="block text-[1.15rem] font-bold group-hover:underline">{c.title}</span>
                    <span className="t-meta num">{t.courses.notesCount(ready)}{c.professor && ` · ${c.professor}`}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <section className="max-w-2xl" aria-labelledby="new-course">
        <SectionHead id="new-course">{t.courses.add}</SectionHead>
        <p className="muted mb-5">{t.courses.addHint}</p>
        <ActionForm action={createCourse} className="grid gap-4 sm:grid-cols-[9rem_1fr]">
          <label className="field">{t.courses.code}<input className="input" name="code" required maxLength={16} placeholder="SIG" autoCapitalize="characters" /></label>
          <label className="field">{t.courses.titleField}<input className="input" name="title" required maxLength={200} placeholder={t.courses.titlePh} /></label>
          <label className="field sm:col-span-2">{t.courses.professor}<input className="input" name="professor" placeholder={t.courses.optional} /></label>
          <label className="field">{t.courses.firstLecture}<input className="input" type="date" name="start_date" required defaultValue={todayISO()} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field">{t.courses.spoken}
              <select className="input" name="spoken_language" defaultValue="">
                <option value="">{t.courses.detect}</option>
                <option value="en">{t.courses.langEnglish}</option>
                <option value="it">{t.courses.langItalian}</option>
              </select>
            </label>
            <label className="field">{t.courses.notesIn}
              <select className="input" name="language" defaultValue={locale === "it" ? "Italian" : "English"}>
                <option value="English">{t.courses.langEnglish}</option>
                <option value="Italian">{t.courses.langItalian}</option>
              </select>
            </label>
          </div>
          <div className="sm:col-span-2"><SubmitButton className="btn btn-primary">{t.courses.submit}</SubmitButton></div>
        </ActionForm>
      </section>
    </>
  );
}
