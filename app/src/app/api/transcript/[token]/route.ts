// Where the skill's script sends a transcript made on the student's computer. The link itself
// is the permission (start_transcript in claude-study-tools.ts): one lecture, once, for six hours.
import { linkHash } from "@/lib/claude-study-tools";
import { MESSAGES } from "@/lib/messages";
import { queueFor } from "@/lib/queue";
import { database } from "@/lib/db";
import { plainTranscript } from "@/lib/transcript";

const MAX_BODY = 2_000_000;
const no = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function PUT(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, db = database();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let r, reader = req.body?.getReader(); reader && !(r = await reader.read()).done;) {
    if ((size += r.value.length) > MAX_BODY) { await reader.cancel(); return no(413, "The transcript is too long."); }
    chunks.push(r.value);
  }
  // Deleting is what uses the link: of two uploads at once only one gets it.
  const { data: link } = await db.from("transcript_links").delete().eq("token_hash", linkHash(token)).select("*").maybeSingle();
  if (!link || Date.parse(link.expires_at) < Date.now()) return no(410, "This link has been used or has expired. Ask for a new one with start_transcript.");
  const { data: p } = await db.from("profiles").select("locale").eq("id", link.user_id).single();
  const r = await queueFor(link.user_id, {
    courseId: link.course_id, date: link.date, slides: link.slides as string[], transcript: plainTranscript(Buffer.concat(chunks).toString("utf8")), source: "recording", sameDay: link.another ? "add" : undefined,
  }, MESSAGES[p?.locale === "en" ? "en" : "it"]);
  if ("error" in r) {
    await db.from("transcript_links").insert(link); // it can be tried again
    return no(422, r.error);
  }
  return Response.json({ lecture_id: r.id }, { headers: { "cache-control": "no-store" } });
}
