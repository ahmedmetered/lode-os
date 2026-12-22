// A course's cards as an Anki text import: tab separated, HTML allowed, maths as \( \) and \[ \]
// (Anki's MathJax), tags from the course code and lecture.
import { everyRow } from "@/lib/paging";
import { database } from "@/lib/db";

const forAnki = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => `\\[${m}\\]`).replace(/\$([^$\n]+?)\$/g, (_, m) => `\\(${m}\\)`)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\t/g, " ").replace(/\r?\n/g, "<br>");

export async function GET(req: Request) {
  const course = Number(new URL(req.url).searchParams.get("course"));
  const sb = database();
  const { data: c } = await sb.from("courses").select("code").eq("id", course).maybeSingle();
  if (!c) return new Response("Not found", { status: 404 });
  const cards = await everyRow((a, b) => sb.from("flashcards").select("front, back, ref").eq("course_id", course).eq("suspended", false).order("id").range(a, b));
  const lines = ["#separator:tab", "#html:true", "#tags column:3", `#deck:Lode::${c.code}`];
  for (const k of cards) lines.push([forAnki(k.front), forAnki(k.back), `${c.code} ${k.ref.replace(/\s+/g, "_")}`].join("\t"));
  return new Response(lines.join("\n") + "\n", {
    headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${c.code}-anki.txt"` },
  });
}
