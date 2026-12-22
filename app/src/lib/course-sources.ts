// What Claude reads for a question about a course: the passages of the notes, slide pages and
// announcements that match it, each with a short id Claude cites and Lode turns into a link.
// Sizes are capped, so an answer fits in what an AI app reads at once.
import type { Db } from "./db.ts";
import { keywords, relevantLectures } from "./course-context.ts";

export const NOTES_CHARS = 56_000, SLIDES_CHARS = 18_000, NEWS_CHARS = 10_000;
const PASSAGE = 2_500;

/** Where an answer comes from. Older answers have only `lecture_id` and `ref`. */
export type SourceRef =
  | { type?: "lecture"; lecture_id: number; ref: string }
  | { type: "page"; file_id: number; page: number; ref: string }
  | { type: "announcement"; id: number; ref: string };
export interface Source { id: string; text: string; ref: SourceRef }

/** Notes cut at headings and blank lines into pieces of about `size` characters. */
export function passages(md: string, size = PASSAGE): string[] {
  const out: string[] = [];
  let now = "";
  for (const part of md.split(/\n(?=#{1,4} )|\n\s*\n/)) {
    for (let i = 0; i < Math.max(1, part.length); i += size * 2) { // one endless paragraph
      const piece = part.slice(i, i + size * 2);
      if (now && (now.length + piece.length > size || /^## /.test(piece))) { out.push(now); now = ""; }
      now = now ? `${now}\n\n${piece}` : piece;
    }
  }
  if (now.trim()) out.push(now);
  return out;
}

const hits = (text: string, words: string[]) => { const low = text.toLowerCase(); return words.filter((w) => low.includes(w)).length; };

/** The best-matching passages of several notes that fit in `max` characters, back in their order. */
export function pickPassages(notes: string[], words: string[], max: number): string[] {
  const all = notes.flatMap((md, lecture) => passages(md).map((text, i) => ({ lecture, i, text, score: hits(text, words) })));
  // Without a match, the start of every lecture says what it is about.
  const ranked = [...all].sort((a, b) => b.score - a.score || a.i - b.i || a.lecture - b.lecture);
  let left = max;
  const chosen = new Set(ranked.filter((p) => { if (p.text.length > left) return false; left -= p.text.length; return true; }));
  return notes.map((_, lecture) => all.filter((p) => p.lecture === lecture && chosen.has(p)).map((p) => p.text).join("\n\n[…]\n\n"));
}

export async function courseSources(sb: Db, courseId: number, question: string, label: (l: { week: number; ord: number }) => string, page: (name: string, n: number) => string): Promise<Source[]> {
  const words = keywords(question);
  const [lectures, pages, news] = await Promise.all([
    relevantLectures(sb, courseId, question, 6, 4),
    words.length ? sb.rpc("search_pdf_pages", { p_query: words.join(" or "), p_course: courseId, p_limit: 12 }) : null,
    sb.from("announcements").select("id, title, body, posted_at").eq("course_id", courseId).order("posted_at", { ascending: false }).limit(60),
  ]);
  const out: Source[] = [];
  const texts = pickPassages(lectures.map((l) => l.notes_md ?? ""), words, NOTES_CHARS);
  lectures.forEach((l, i) => { if (texts[i]) out.push({ id: `L${i + 1}`, text: texts[i], ref: { type: "lecture", lecture_id: l.id, ref: label(l) } }); });

  let left = SLIDES_CHARS;
  for (const [i, p] of (pages?.data ?? []).entries()) {
    const text = p.text.slice(0, Math.min(3_000, left));
    if (text.length < 20) break;
    left -= text.length;
    out.push({ id: `S${i + 1}`, text, ref: { type: "page", file_id: p.file_id, page: p.page, ref: page(p.name, p.page) } });
  }
  left = NEWS_CHARS;
  const ranked = (news.data ?? []).map((a) => ({ ...a, score: hits(`${a.title} ${a.body}`, words) })).sort((a, b) => b.score - a.score); // stable: newest first
  for (const [i, a] of ranked.entries()) {
    const text = `${a.title} (posted ${a.posted_at.slice(0, 10)})\n${a.body}`.slice(0, Math.min(2_500, left));
    if (text.length < 20) break;
    left -= text.length;
    out.push({ id: `A${i + 1}`, text, ref: { type: "announcement", id: a.id, ref: a.title.slice(0, 120) } });
  }
  return out;
}

/** The sources an answer names, once each, in the order they were given. */
export const citedRefs = (sources: Source[], ids: string[]): SourceRef[] => sources.filter((s) => ids.includes(s.id)).map((s) => s.ref);

/** The page a source opens. Numbers only: these rows belong to the student and could hold anything. */
export function sourceHref(courseId: number, r: SourceRef): string {
  if (r.type === "page") return `/api/pdf/${Number(r.file_id)}#page=${Number(r.page)}`;
  if (r.type === "announcement") return `/courses/${courseId}/changes#a${Number(r.id)}`;
  return `/courses/${courseId}/lectures/${Number(r.lecture_id)}`;
}
