// Everything a student has practised in one course, read once for "Am I ready?" and "Study now".
import "server-only";
import type { Db } from "./db.ts";
import { database } from "./db.ts";
import { lectureRef } from "./after-notes.ts";
import { everyRow } from "./paging.ts";
import type { PackTopic } from "./exam-pack.ts";
import type { OralAnswer, OralQuestion } from "./oral.ts";
import { latestMarks, readiness, topicsOf, type Mark } from "./readiness.ts";

/** `client` only for a group member who shares their progress (groups.ts); otherwise the student's own access. */
export async function courseProgress(course: { id: number; code: string }, client?: Db) {
  const sb = client ?? database();
  const [lectures, cards, questions, packs, orals] = await Promise.all([
    everyRow((a, b) => sb.from("lectures").select("id, week, ord, title").eq("course_id", course.id).eq("state", "ready").order("week").order("ord").order("id").range(a, b)),
    everyRow((a, b) => sb.from("flashcards").select("id, lecture_id, reps, state, due, last_review").eq("course_id", course.id).eq("suspended", false).order("id").range(a, b)),
    everyRow((a, b) => sb.from("questions").select("id, lecture_id, exam_pack_id, question_attempts(score, created_at)").eq("course_id", course.id).order("id").range(a, b)),
    sb.from("exam_packs").select("topics").eq("course_id", course.id).eq("state", "ready").order("created_at", { ascending: false }).limit(1),
    sb.from("oral_sessions").select("id, lecture_id, questions, answers, created_at").eq("course_id", course.id).order("created_at", { ascending: false }).limit(50),
  ]);
  for (const r of [packs, orals]) if (r.error) throw new Error(r.error.message);
  const byRef = new Map(lectures.map((l) => [lectureRef(course.code, l.week, l.ord), l.id]));
  const refs = [...byRef.keys()].sort((a, b) => b.length - a.length); // "W1 L12" before "W1 L1"
  const marks: Mark[] = questions.flatMap((q) => q.question_attempts.map((a) => ({ key: `q${q.id}`, lecture: q.lecture_id, score: a.score, at: a.created_at })));
  for (const s of orals.data ?? []) {
    const asked = (s.questions ?? []) as unknown as OralQuestion[], answers = (s.answers ?? []) as unknown as OralAnswer[];
    // A follow-up's mark replaces the first answer's, as in the exam itself.
    const last = new Map(answers.map((a) => [a.qi, a.score]));
    for (const [qi, score] of last) {
      const ref = refs.find((r) => String(asked[qi]?.ref ?? "").includes(r));
      if (Number.isFinite(score)) marks.push({ key: `o${s.id}-${qi}`, lecture: s.lecture_id ?? (ref ? byRef.get(ref)! : null), score, at: s.created_at });
    }
  }
  const pack = ((packs.data?.[0]?.topics ?? []) as unknown as PackTopic[]);
  const facts = cards.map((c) => ({ ...c, lecture: c.lecture_id }));
  const topics = readiness(topicsOf(pack, lectures.map((l) => ({ id: l.id, title: l.title || lectureRef(course.code, l.week, l.ord) }))), marks, facts);
  const last = new Map(latestMarks(marks).map((m) => [m.key, m.score]));
  return {
    topics, lectures, hasPack: pack.length > 0, cards: facts,
    questions: questions.map((q) => ({ id: q.id, lecture: q.lecture_id, pack: q.exam_pack_id !== null, last: last.get(`q${q.id}`) ?? null })),
  };
}
