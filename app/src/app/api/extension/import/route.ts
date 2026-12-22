// What the extension read on a course page or in the student's agenda.
// POST { courseId, announcements?, deadlines?, files? } or { lessons?, exams? } (extension-import.ts)
import { database } from "@/lib/db";
import { cors, extensionUser, json } from "@/lib/extension-auth";
import { importAgenda, importCourse } from "@/lib/extension-import";

export const OPTIONS = () => new Response(null, { status: 204, headers: cors });

export async function POST(req: Request) {
  const userId = await extensionUser(req);
  if (!userId) return json({ error: "bad_code" }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) return json({ error: "Too much at once." }, 413);
  const db = database();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return json({ error: "Nothing to import." }, 400);
  if (body.courseId === undefined) return json(await importAgenda(db, userId, body));
  const { data: c } = await db.from("courses").select("id, source_key").eq("id", Number(body.courseId)).eq("user_id", userId).maybeSingle();
  if (!c) return json({ error: "Course not found." }, 404);
  // Remember which page this course is, so the next visit picks it by itself.
  const source = typeof body.source === "string" ? body.source.slice(0, 200) : "";
  if (source && !c.source_key) await db.from("courses").update({ source_key: source }).eq("id", c.id); // taken by another course: stays unset
  return json(await importCourse(db, userId, c.id, body));
}
