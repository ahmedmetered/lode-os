// Adds the course whose page the student is on. POST { code, title, professor, start, source }
import { database } from "@/lib/db";
import { cors, extensionUser, json } from "@/lib/extension-auth";
import { readJson } from "@/lib/read-json";
import { isDate } from "@/lib/extension-import";
import { LINE_COLORS } from "@/lib/lines";
import { MESSAGES } from "@/lib/messages";

export const OPTIONS = () => new Response(null, { status: 204, headers: cors });

export async function POST(req: Request) {
  const userId = await extensionUser(req);
  if (!userId) return json({ error: "bad_code" }, 401);
  const db = database();
  const sent = await readJson(req, 20_000);
  if (sent === "too_big") return json({ error: "Too much at once." }, 413);
  const b = sent as Record<string, unknown> | null;
  const str = (k: string, max: number) => (typeof b?.[k] === "string" ? (b[k] as string).trim().slice(0, max) : "");
  const { data: p } = await db.from("profiles").select("locale").eq("id", userId).single();
  const t = MESSAGES[p?.locale === "en" ? "en" : "it"];
  const code = str("code", 40).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16), title = str("title", 200);
  if (!code || !title || !isDate(b?.start)) return json({ error: t.courses.errRequired }, 400);
  const { count } = await db.from("courses").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if ((count ?? 0) >= 100) return json({ error: "Too many courses." }, 400);
  const { data, error } = await db.from("courses").insert({
    user_id: userId, code, title, professor: str("professor", 200), start_date: b!.start as string,
    source_key: str("source", 200) || null, color: LINE_COLORS[(count ?? 0) % LINE_COLORS.length],
  }).select("id").single();
  if (error) return json({ error: error.code === "23505" ? t.courses.errCodeTaken : t.upload.errFailed(500) }, 400);
  return json({ id: data.id });
}
