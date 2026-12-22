// The full course guide (<CODE>_context.md), ready for NotebookLM or printing: every lecture's
// notes merged by the pipeline's own merge, from the database.

import { course, lecturesWithNotes } from "@/lib/data";
import { toDMY } from "@/lib/dates";
import { lectureFileName } from "../../../../../../../src/pipeline/lecture";
import { mergeTexts } from "../../../../../../../src/pipeline/merge";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await course(Number((await params).id));
  if (!c) return new Response("Course not found", { status: 404 });
  const ls = await lecturesWithNotes(c.id);
  if (!ls.length) return new Response("No notes yet", { status: 404 });
  const merged = mergeTexts(c.code, ls.map((l) => ({ name: lectureFileName(c.code, { week: l.week, order: l.ord, date: toDMY(l.date) }), text: l.notes_md ?? "" })));
  return new Response(merged.fullText, {
    headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${c.code}_context.md"` },
  });
}
