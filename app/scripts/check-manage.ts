// Part of check:connector: running Lode from chat (claude-manage-tools.ts). It uses the test course and
// removes what it adds outside it. `other` is a second student, where there is one.
import type { Client as Db } from "../src/lib/plan.ts";
import { addDays, todayISO } from "../src/lib/dates.ts";

type Reply = { bad: boolean; text: string };
export type Call = (name: string, args?: Record<string, unknown>) => Promise<Reply>;
interface Ctx { db: Db; user: string; course: number; lecture: number; paper: number; document: number; a: Call; other?: Call; ok: (name: string, yes: unknown) => void }

/** The JSON inside a reply, with or without the material tag around it. */
export const data = (r: Reply) => JSON.parse(/<material [^>]*>\n([\s\S]*)\n<\/material>/.exec(r.text)?.[1] ?? r.text);
export const codeIn = (r: Reply) => /confirm "([0-9a-f]{8})"/.exec(r.text)?.[1];

export async function checkManage({ db, user, course, lecture, paper, document, a, other, ok }: Ctx) {
  const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as NonNullable<T>; };
  const good = async (name: string, args: Record<string, unknown> = {}) => { const r = await a(name, args); if (r.bad) throw new Error(`${name}: ${r.text}`); return r; };
  /** Deletes in two calls, after checking that the first deletes nothing and a wrong code is refused. */
  const remove = async (what: string, name: string, args: Record<string, unknown>, still: () => Promise<boolean>) => {
    const first = await good(name, args), code = codeIn(first), wrong = await a(name, { ...args, confirm: "00000000" });
    const kept = await still(), done = await a(name, { ...args, confirm: code });
    ok(`${what}: shown first, a wrong code is refused, the right one deletes`, code && wrong.bad && kept && !done.bad && !(await still()));
  };
  const today = todayISO(), examDay = addDays(today, 10), before = data(await good("get_settings"));
  const row = async (table: "courses" | "exams" | "slots" | "libretto" | "documents" | "lectures" | "past_papers", rowId: number) => must(await db.from(table).select("id").eq("id", rowId).eq("user_id", user)).length === 1;

  console.log("Running Lode from chat: courses and notes");
  const made = data(await good("create_course", { code: "ab c-1", title: "  Second   course ", start_date: "2026-09-14", cfu: 6, notes_language: "Italian" }));
  const c2 = must(await db.from("courses").select("*").eq("id", made.course_id).single());
  ok("a course is created, tidied up, and belongs to the student", c2.code === "ABC-1" && c2.title === "Second course" && c2.user_id === user && c2.language === "Italian" && c2.professor === "");
  ok("the same code twice, or dates that don't exist or run backwards, are refused", (await a("create_course", { code: "ABC-1", title: "x", start_date: "2026-09-14" })).bad && (await a("create_course", { code: "Z", title: "x", start_date: "2026-02-30" })).bad && (await a("create_course", { code: "Z", title: "x", start_date: "2026-09-14", end_date: "2026-09-01" })).bad);
  await good("update_course", { course_id: c2.id, professor: "Rossi" });
  const c3 = must(await db.from("courses").select("*").eq("id", c2.id).single());
  ok("a change leaves the rest as it was", c3.professor === "Rossi" && c3.title === "Second course" && Number(c3.cfu) === 6 && (await a("update_course", { course_id: c2.id })).bad);
  const l3 = must(await db.from("lectures").insert({ user_id: user, course_id: c2.id, week: 1, ord: 1, date: "2026-09-15", state: "ready", notes_md: "# === week#1,1 15/09/2026 ===\n" }).select("id").single()).id;
  must(await db.from("flashcards").insert({ user_id: user, course_id: c2.id, lecture_id: l3, front: "f", back: "b", ref: "ABC-1 W1 L1" }).select("id").single());
  const placed = async () => { const l = must(await db.from("lectures").select("week, ord, notes_md").eq("id", l3).single()), f = must(await db.from("flashcards").select("ref").eq("lecture_id", l3).single()); return `${l.week},${l.ord} ${/week#\d+,\d+/.exec(l.notes_md!)?.[0]} ${f.ref}`; };
  await good("update_course", { course_id: c2.id, start_date: "2026-08-31" });
  ok("an earlier start renumbers the lectures, in their notes and flashcards too", (await placed()) === "3,1 week#3,1 ABC-1 W3 L1");
  ok("a course can't start after its first lecture", (await a("update_course", { course_id: c2.id, start_date: "2026-09-16" })).bad && (await placed()).startsWith("3,1"));
  const notesNow = async () => must(await db.from("lectures").select("notes_md, notes_original, rewrite").eq("id", lecture).single()), was = (await notesNow()).notes_md!;
  await db.from("lectures").update({ rewrite: false }).eq("id", lecture);
  await good("edit_notes", { lecture_id: lecture, section: 5, text: "- Corrected exam tip." });
  const edited = await notesNow();
  ok("one section of the notes changes, and the original is kept", edited.notes_md!.includes("Corrected exam tip.") && edited.notes_original === was && edited.notes_md!.split("## 6.")[1] === was.split("## 6.")[1]);
  ok("a section can't bring its own headings", (await a("edit_notes", { lecture_id: lecture, section: 5, text: "x\n## 6. Other\n" })).bad);
  const back = await good("restore_notes", { lecture_id: lecture });
  ok("the original comes back after a yes", (await notesNow()).notes_md === edited.notes_md && !(await a("restore_notes", { lecture_id: lecture, confirm: codeIn(back) })).bad && (await notesNow()).notes_md === was && (await notesNow()).notes_original === null);
  await good("rewrite_notes", { lecture_id: lecture });
  const asked = (await notesNow()).rewrite; await good("rewrite_notes", { lecture_id: lecture, undo: true });
  ok("new notes can be asked for, and that taken back", asked && !(await notesNow()).rewrite);

  console.log("Running Lode from chat: calendar and plan");
  const exam = data(await good("save_exam", { course_id: course, date: examDay, kind: "written", registration_closes: addDays(today, 3) }));
  const tasks = async () => must(await db.from("study_tasks").select("*").eq("exam_id", exam.exam_id).order("id"));
  ok("an exam is added and the plan follows", (await tasks()).length > 0 && (await tasks()).every((t) => t.user_id === user));
  await good("save_exam", { exam_id: exam.exam_id, room: "B2", enrolled: true });
  const e2 = must(await db.from("exams").select("*").eq("id", exam.exam_id).single());
  ok("changing it leaves its date and course", e2.room === "B2" && e2.enrolled === true && e2.date === examDay && e2.course_id === course && e2.kind === "written");
  ok("an exam without a date is refused", (await a("save_exam", { title: "x" })).bad);
  ok("a blank title is refused, not ignored", (await a("save_exam", { exam_id: exam.exam_id, title: "  " })).bad);
  const lesson = { course_id: course, weekday: 2, start: "09:15", end: "11:00", room: "T1" };
  await good("add_lessons", { lessons: [lesson, lesson] }); const again = await good("add_lessons", { lessons: [lesson] });
  const slots = must(await db.from("slots").select("*").eq("course_id", course));
  ok("a weekly lesson is added once", slots.length === 1 && slots[0].user_id === user && again.text.includes("Added 0") && (await a("add_lessons", { lessons: [{ ...lesson, end: "08:00" }] })).bad);
  const dl = data(await good("save_deadline", { course_id: course, title: "Hand in the project", date: examDay }));
  await good("save_deadline", { deadline_id: dl.deadline_id, time: "23:59" });
  ok("the same deadline sent twice stays one, and a blank title is refused", data(await good("save_deadline", { course_id: course, title: "hand in the project", date: examDay })).deadline_id === dl.deadline_id && (await a("save_deadline", { deadline_id: dl.deadline_id, title: " " })).bad);
  const cal = data(await good("get_calendar", { days: 30 }));
  ok("the calendar shows it all", cal.exams.length === 1 && cal.timetable[0].lesson_id === slots[0].id && cal.deadlines.some((d: { title: string; time: string }) => d.title === "Hand in the project" && d.time === "23:59") && cal.tasks.length > 0);
  await good("save_deadline", { deadline_id: dl.deadline_id, answer: "dismiss" });
  ok("a dismissed deadline leaves it", !(await good("get_calendar", { days: 30 })).text.includes("Hand in the project"));
  const first = (await tasks())[0]; await good("mark_done", { task_ids: [first.id] }); await good("rebuild_plan");
  ok("what is done stays done when the plan is made again", (await tasks()).some((t) => t.id === first.id && t.done));
  await good("mark_done", { lecture_ids: [lecture], done: false });
  ok("a lecture's first study can be ticked too", (await tasks()).filter((t) => t.kind === "first_pass" && t.lecture_id === lecture).every((t) => !t.done) && (await a("mark_done", { task_ids: [999999] })).bad);
  await remove("a lesson", "delete_from_calendar", { what: "lesson", id: slots[0].id }, () => row("slots", slots[0].id));
  await remove("an exam", "delete_from_calendar", { what: "exam", id: exam.exam_id }, () => row("exams", exam.exam_id));
  ok("its study tasks went with it", !(await tasks()).length);

  console.log("Running Lode from chat: cards, libretto, files, documents, settings");
  const cards = data(await good("list_cards", { lecture_id: lecture })), card = cards.cards[0].card_id;
  const seen = data(await good("review_card", { card_id: card, remembered: "good" })), kept = must(await db.from("flashcards").select("reps, due").eq("id", card).single());
  ok("a review sets when the card comes back", kept.reps === 1 && Date.parse(kept.due) > Date.now() && Date.parse(seen.comes_back) === Date.parse(kept.due));
  await good("pause_cards", { card_ids: [card] }); const paused = data(await good("list_cards", { lecture_id: lecture, paused: true })); await good("pause_cards", { card_ids: [card], paused: false });
  ok("a card is paused and brought back", paused.cards[0].card_id === card && data(await good("list_cards", { lecture_id: lecture, paused: true })).cards.length === 0);
  const name = `Check ${Date.now()}`, result = data(await good("add_result", { name, cfu: 6, grade: 30, lode: true, date: today }));
  ok("a result is added once, and lode needs a 30", (await good("get_libretto")).text.includes(name) && (await a("add_result", { name, cfu: 6, grade: 20 })).bad && (await a("add_result", { name: "y", cfu: 6, grade: 28, lode: true })).bad);
  await remove("a result", "delete_result", { result_id: result.result_id }, () => row("libretto", result.result_id));
  const pp = must(await db.from("past_papers").select("id").eq("course_id", course))[0].id;
  await remove("a past exam", "delete_file", { file_id: paper }, () => row("past_papers", pp));
  const doc = data(await good("get_document", { document_id: document })), order = doc.sections.map((q: { section_id: string }) => q.section_id).reverse();
  const outline = data(await good("update_document", { document_id: document, title: "New title", order, rename: [{ section_id: order[0], heading: "First now" }], add_sections: [{ heading: "Extra" }] }));
  const doc2 = data(await good("get_document", { document_id: document }));
  ok("a document is renamed and reordered, and its text stays", doc2.title === "New title" && doc2.sections[0].section_id === order[0] && doc2.sections[0].heading === "First now" && doc2.sections[0].text === doc.sections.at(-1).text && outline.sections.length === doc.sections.length + 1);
  ok("an order that leaves a section out is refused", (await a("update_document", { document_id: document, order: [order[0]] })).bad);
  await remove("one section", "delete_document", { document_id: document, section_id: outline.sections.at(-1).section_id }, async () => data(await good("get_document", { document_id: document })).sections.length === outline.sections.length);
  const set = data(await good("update_settings", { study_minutes_a_day: 95, study_days: [3, 1] }));
  ok("settings change one by one", set.study_minutes_a_day === 95 && set.study_days.join() === "1,3" && set.writing_language === before.writing_language && (await a("update_settings", {})).bad);
  await good("update_settings", { study_minutes_a_day: before.study_minutes_a_day, study_days: before.study_days });

  if (other) {
    console.log("Running Lode from chat: another student");
    const ex = data(await good("save_exam", { course_id: course, date: examDay })), res = data(await good("add_result", { name, cfu: 6 })), task = (must(await db.from("study_tasks").select("id").eq("exam_id", ex.exam_id)))[0].id;
    await good("add_lessons", { lessons: [lesson] }); const slot = must(await db.from("slots").select("id").eq("course_id", course))[0].id, due = data(await good("save_deadline", { course_id: course, title: "Mine", date: examDay })).deadline_id;
    const snapshot = async () => JSON.stringify([must(await db.from("courses").select("*").eq("user_id", user).order("id")), must(await db.from("lectures").select("*").eq("user_id", user).order("id")), must(await db.from("exams").select("*").eq("user_id", user).order("id")), must(await db.from("slots").select("*").eq("user_id", user).order("id")), must(await db.from("deadlines").select("*").eq("user_id", user).order("id")), must(await db.from("study_tasks").select("*").eq("user_id", user).order("id")), must(await db.from("flashcards").select("*").eq("user_id", user).order("id")), must(await db.from("libretto").select("*").eq("user_id", user).order("id")), must(await db.from("documents").select("*").eq("user_id", user).order("id")), must(await db.from("profiles").select("*").eq("id", user))]);
    const was = await snapshot();
    const slides = must(await db.from("pdf_files").select("id").eq("user_id", user).limit(1))[0].id;
    for (const [n, args] of [["update_course", { course_id: course, title: "evil" }], ["delete_course", { course_id: course }], ["delete_lecture", { lecture_id: lecture }], ["rewrite_notes", { lecture_id: lecture }], ["edit_notes", { lecture_id: lecture, section: 5, text: "evil" }], ["restore_notes", { lecture_id: lecture }],
      ["save_exam", { exam_id: ex.exam_id, room: "evil" }], ["save_exam", { course_id: course, date: examDay }], ["add_lessons", { lessons: [lesson] }], ["save_deadline", { deadline_id: due, title: "evil" }], ["save_deadline", { course_id: course, title: "evil", date: examDay }], ["delete_from_calendar", { what: "exam", id: ex.exam_id }], ["delete_from_calendar", { what: "lesson", id: slot }],
      ["mark_done", { task_ids: [task] }], ["mark_done", { lecture_ids: [lecture] }], ["review_card", { card_id: card, remembered: "again" }], ["pause_cards", { card_ids: [card] }], ["add_result", { name: "x", cfu: 6, course_id: course }], ["delete_result", { result_id: res.result_id }], ["delete_file", { file_id: slides }], ["update_document", { document_id: document, title: "evil" }], ["delete_document", { document_id: document }]] as [string, Record<string, unknown>][]) {
      const r = await other(n, args);
      ok(`${n} can't reach another student`, r.bad && !/braking|Mine|Rossi/i.test(r.text));
    }
    ok("and nothing of theirs shows or changed", (await snapshot()) === was && !new RegExp(`${name}|Mine|Regenerative`).test((await other("get_calendar", { days: 60 })).text + (await other("get_libretto")).text + (await other("list_cards", { course_id: course })).text));
    await good("delete_result", { result_id: res.result_id, confirm: codeIn(await good("delete_result", { result_id: res.result_id })) });
  }

  await remove("a document", "delete_document", { document_id: document }, () => row("documents", document));
  await remove("a lecture", "delete_lecture", { lecture_id: lecture }, () => row("lectures", lecture));
  await remove("a course", "delete_course", { course_id: c2.id }, () => row("courses", c2.id));
  ok("the other course is still there", await row("courses", course));
}
