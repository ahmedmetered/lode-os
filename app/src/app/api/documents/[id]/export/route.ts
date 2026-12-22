import { database } from "@/lib/db";
import { toDocx, toLatex, toMarkdown, toPptx } from "@/lib/export-doc";
import { slug, type Doc } from "@/lib/writing";

export const runtime = "nodejs";

const TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  md: "text/markdown; charset=utf-8",
  tex: "application/x-tex; charset=utf-8",
} as const;

/** Downloads a report or presentation as Word, PowerPoint, Markdown or LaTeX. Only its owner can (RLS). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const format = new URL(req.url).searchParams.get("format") as keyof typeof TYPES | null;
  if (!format || !(format in TYPES)) return new Response("Unknown format", { status: 400 });
  const sb = database();
  const { data } = await sb.from("documents").select("*").eq("id", Number((await params).id)).single();
  if (!data) return new Response("Not found", { status: 404 });
  const doc = data as unknown as Doc;
  const color = doc.course_id ? (await sb.from("courses").select("color").eq("id", doc.course_id).single()).data?.color : undefined;

  const body =
    format === "docx" ? await toDocx(doc)
    : format === "pptx" ? await toPptx(doc, color ?? undefined)
    : format === "md" ? toMarkdown(doc)
    : toLatex(doc);
  return new Response(typeof body === "string" ? body : new Uint8Array(body), {
    headers: {
      "content-type": TYPES[format],
      "content-disposition": `attachment; filename="${slug(doc.title)}.${format}"`,
      "cache-control": "private, no-store",
    },
  });
}
