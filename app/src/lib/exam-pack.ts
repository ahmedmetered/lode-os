// The exam pack: which topics the course's past exams ask about, where each one is in the
// student's lectures and slides, and a mock exam in the same style. The counts are ours: Claude
// says which papers ask about a topic, this file counts them.
import "server-only";
import type { Json } from "./database.types.ts";
import type { Db } from "./db.ts";
import { keywords } from "./course-context.ts";
import { tallyTopics, type RawTopic } from "./exam-topics.ts";

export interface PackPaper { id: number; name: string }
export interface PackTopic { name: string; about: string; papers: PackPaper[]; lectures: { id: number; ref: string }[]; slides: { file_id: number; page: number; name: string }[] }
export interface PackMock { minutes: number; instructions: string }

/** The course's past papers the worker has read, newest first, and how many it still has to read. */
export async function readablePapers(db: Db, courseId: number) {
  const [{ data: papers }, { data: files }] = await Promise.all([
    db.from("past_papers").select("id, name, file_path").eq("course_id", courseId).order("created_at", { ascending: false }),
    db.from("pdf_files").select("id, file_path, pages, has_text").eq("course_id", courseId),
  ]);
  const byPath = new Map((files ?? []).map((f) => [f.file_path, f]));
  const all = (papers ?? []).map((p) => ({ name: p.name, paperId: p.id, file_path: p.file_path, file: byPath.get(p.file_path) }));
  return {
    ready: all.flatMap((p) => (p.file && p.file.pages > 0 ? [{ ...p, file: p.file }] : [])),
    waiting: all.filter((p) => !p.file).length,
    unreadable: all.filter((p) => p.file?.pages === 0).map((p) => p.name),
  };
}

export interface PackDraft { topics: RawTopic[]; mock: { minutes: number; instructions: string; questions: { prompt: string; answer: string; points: number; lecture: string }[] } }

/** Counts the topics, links them to slides and saves the pack with its mock exam. `papers` and `lectures` are known by the ids the draft uses. */
export async function storePack(db: Db, userId: string, courseId: number, packId: number, papers: Map<string, PackPaper>, lectures: Map<string, { id: number; ref: string }>, out: PackDraft) {
  const topics: PackTopic[] = [];
  for (const x of tallyTopics(out.topics, papers, lectures)) {
    const words = keywords(x.search, 6);
    const { data: pages } = words.length ? await db.rpc("search_pdf_pages", { p_query: words.join(" or "), p_course: courseId, p_limit: 20 }) : { data: [] };
    topics.push({ name: x.name, about: x.about, papers: x.papers, lectures: x.lectures, slides: (pages ?? []).filter((p) => p.kind === "slides").slice(0, 3).map((p) => ({ file_id: p.file_id, page: p.page, name: p.name })) });
  }
  const questions = out.mock.questions.filter((q) => q.prompt.trim()).slice(0, 20);
  if (!topics.length || !questions.length) throw new Error("the pack has no topic with a paper, or no question");

  const { error } = await db.from("questions").insert(questions.map((q) => {
    const l = lectures.get(q.lecture), points = Math.round(q.points * 10) / 10;
    return { user_id: userId, course_id: courseId, lecture_id: l?.id ?? null, exam_pack_id: packId, ref: l?.ref ?? "", prompt: `${q.prompt.slice(0, 4000)}${points > 0 ? ` **[${points}]**` : ""}`, answer: q.answer.slice(0, 8000) };
  }));
  if (error) throw new Error(error.message);
  const mock: PackMock = { minutes: Math.max(0, Math.min(600, Math.round(out.mock.minutes))), instructions: out.mock.instructions.slice(0, 2000) };
  const { data: saved, error: e2 } = await db.from("exam_packs").update({ state: "ready", papers: [...papers.values()] as unknown as NonNullable<Json>, topics: topics as unknown as NonNullable<Json>, mock: mock as unknown as NonNullable<Json> })
    .eq("id", packId).eq("state", "working").select("id");
  if (e2 || !saved?.length) throw new Error(e2?.message ?? "the exam pack was given up on");
}
