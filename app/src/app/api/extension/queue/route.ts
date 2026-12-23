// Add a lecture from the extension. POST { courseId, date, transcript, slides? }: the extension turned the
// recording into text in the student's browser; with `check` it only asks whether it would be accepted. A day that already has a lecture
// is refused unless `sameDay` says what to do: "add" keeps both, a lecture's id replaces that one.
import { database } from "@/lib/db";
import { cors, extensionUser, json } from "@/lib/extension-auth";
import { readJson } from "@/lib/read-json";
import { queueFor } from "@/lib/queue";
import { MESSAGES } from "@/lib/messages";

export const OPTIONS = () => new Response(null, { status: 204, headers: cors });

export async function POST(req: Request) {
  const userId = await extensionUser(req);
  if (!userId) return json({ error: "bad_code" }, 401);
  const sent = await readJson(req, 2_000_000);
  if (sent === "too_big") return json({ error: "Too much at once." }, 413);
  const body = sent as { courseId?: number; date?: string; transcript?: string; check?: boolean; sameDay?: unknown; slides?: string[] } | null;
  if (!body?.courseId || !body.date || !(body.transcript || body.check)) return json({ error: "courseId, date and a transcript are needed." }, 400);
  const { data: p } = await database().from("profiles").select("locale").eq("id", userId).single();
  const t = MESSAGES[p?.locale === "en" ? "en" : "it"];
  const sameDay = body.sameDay === "add" ? "add" as const : Number.isInteger(body.sameDay) ? Number(body.sameDay) : undefined;
  const r = await queueFor(userId, { courseId: Number(body.courseId), date: body.date, transcript: body.transcript, source: "recording", check: body.check === true, slides: body.slides ?? [], sameDay }, t);
  if ("error" in r) return json(r, r.taken ? 409 : 400);
  const site = process.env.SITE_URL ?? new URL(req.url).origin;
  return json({ id: r.id, url: `${site}/courses/${body.courseId}/lectures/${r.id}` });
}
