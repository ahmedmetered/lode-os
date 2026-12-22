// Picks the lectures whose notes matter for a piece of text (a question, a section heading),
// through the notes' full-text search. Shared by "Ask your course" and the writing builder.
import type { Db } from "./db.ts";

export const STOP = new Set("about after also because before being between could does doing from have into just more most other over same should such than that their them then there these they this those through under very what when where which while will with would come cosa sono quale quali quando come dove perché perche della delle degli dello nella nelle negli sulla sulle questo questa questi quella quello anche ancora sempre tutto tutti fare essere avere".split(" "));

/** Distinct content words (4+ letters, no stop words) of a text, at most `max`. */
export function keywords(text: string, max = 12): string[] {
  return [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])].filter((w) => !STOP.has(w)).slice(0, max);
}

export interface ContextLecture { id: number; week: number; ord: number; notes_md: string | null }

/** Up to `limit` ready lectures matching any word of `text`; with no match, the latest `fallback`. In course order. */
export async function relevantLectures(sb: Db, courseId: number, text: string, limit: number, fallback: number): Promise<ContextLecture[]> {
  const words = keywords(text);
  let ids: number[] = [];
  if (words.length) {
    const { data: hits } = await sb.rpc("search_notes", { p_query: words.join(" or "), p_course: courseId });
    ids = (hits ?? []).slice(0, limit).map((h) => h.lecture_id);
  }
  let q = sb.from("lectures").select("id, week, ord, notes_md").eq("course_id", courseId).eq("state", "ready");
  q = ids.length ? q.in("id", ids) : q.order("date", { ascending: false }).limit(fallback);
  const { data } = await q;
  return (data ?? []).sort((a, b) => a.week - b.week || a.ord - b.ord);
}
