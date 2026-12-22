"use server";
// The student's own AI app: allowing it in, sending it away, and what it is asked to do.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { database, STUDENT } from "./db.ts";
import { backTo, newAuthCode, readAuthorize, siteUrl } from "./claude-auth.ts";
import { lecture as getLecture } from "./data.ts";

/** Allow or Cancel on the approval page. The request is checked again: the form came from the browser. */
export async function answerClaude(f: FormData) {
  const userId = STUDENT;
  const site = siteUrl(await headers());
  const r = readAuthorize((k) => f.get(k)?.toString(), site);
  if ("error" in r) redirect("/settings#ai");
  const back: Record<string, string> = f.get("answer") === "allow" ? { code: await newAuthCode(userId, r), state: r.state } : { error: "access_denied", state: r.state };
  redirect(backTo(r.redirect, back, site));
}

/** Every connection ends at once. */
export async function disconnectClaude() {
  const userId = STUDENT, db = database();
  const { error } = await db.from("claude_connections").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
  await db.from("claude_codes").delete().eq("user_id", userId);
  revalidatePath("/", "layout");
}

/** Asks the student's Claude to write a lecture's notes again, or takes that back. The notes stay until new ones pass the check. */
export async function askClaudeAgain(f: FormData) {
  const userId = STUDENT;
  const l = await getLecture(Number(f.get("id")));
  if (!l || !l.notes_md) return;
  const { error } = await database().from("lectures").update({ writer: "own", rewrite: !f.get("undo"), message: "", updated_at: new Date().toISOString() }).eq("id", l.id).eq("user_id", userId).eq("state", "ready");
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/** Keeps a written answer for the student's Claude to mark. */
export async function leaveForClaude(f: FormData) {
  const question_id = Number(f.get("question")), answer = String(f.get("answer") ?? "").trim().slice(0, 6000);
  if (!answer) return;
  const sb = database();
  const { data: q } = await sb.from("questions").select("id, course_id").eq("id", question_id).maybeSingle();
  if (!q) return;
  const { error } = await sb.from("answers_waiting").upsert({ question_id, answer, created_at: new Date().toISOString() }, { onConflict: "question_id" });
  if (error) throw new Error(error.message);
  revalidatePath(`/courses/${q.course_id}`, "layout");
}
