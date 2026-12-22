// The extension's first call: the courses, with the days that already have a lecture and what was
// brought from their pages before.
import { database } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import { cors, extensionUser, json } from "@/lib/extension-auth";

export const dynamic = "force-dynamic";

export const OPTIONS = () => new Response(null, { status: 204, headers: cors });

export async function GET(req: Request) {
  const userId = await extensionUser(req);
  if (!userId) return json({ error: "bad_code" }, 401);
  const db = database();
  const [{ data: courses }, { data: p }] = await Promise.all([
    db.from("courses").select("id, code, title, color, source_key, spoken_language, language, lectures(id, week, ord, date, title), course_files(name, folder, file_path, source_key), past_papers(source_key), exams(date, enrolled), slots(weekday, start), announcements(source_key), deadlines(source_key, date, time)").eq("user_id", userId).order("code"),
    db.from("profiles").select("locale").eq("id", userId).single(),
  ]);
  const t = MESSAGES[p?.locale === "en" ? "en" : "it"];
  return json({
    courses: (courses ?? []).map(({ lectures, course_files, past_papers, announcements, deadlines, exams, slots, source_key, spoken_language, language, ...c }) => ({
      ...c, source: source_key, spoken: spoken_language === "en" || (!spoken_language && /engl/i.test(language)) ? "en" : "it", dates: lectures.map((l) => l.date),
      lectures: lectures.map((l) => ({ id: l.id, date: l.date, name: [t.weekLecture(l.week, l.ord), l.title].filter(Boolean).join(" · ") })),
      enrolled: Object.fromEntries(exams.map((e) => [e.date, e.enrolled])),
      exams: exams.map((e) => e.date), slots: slots.map((s) => `${s.weekday}|${s.start}`),
      // What came in before, so the extension offers only what is new.
      have: [
        ...[...course_files, ...past_papers, ...announcements].map((x) => x.source_key),
        ...deadlines.map((d) => d.source_key && `${d.source_key} ${d.date} ${d.time}`),
      ].filter(Boolean),
      materials: course_files.map((f) => ({ name: f.name, folder: f.folder, path: f.file_path })),
    })),
    locale: p?.locale ?? "it",
  });
}
