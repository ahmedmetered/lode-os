"use server";
// The report and presentation editor: what the student changes by hand. The outline and the drafts
// come from their own Claude, through the connector (claude-study-tools.ts).
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { database } from "./db.ts";
import type { FormState } from "./form-state.ts";
import { newId, type Doc, type Section } from "./writing.ts";

async function loadDoc(id: number): Promise<Doc | null> {
  const { data } = await database().from("documents").select("*").eq("id", id).single();
  return data ? (data as unknown as Doc) : null;
}

async function saveSections(id: number, sections: Section[]) {
  const { error } = await database().from("documents")
    .update({ sections: sections as never, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/write/${id}`);
}

/** Saves the student's text for one section or slide. */
export async function saveSection(_prev: FormState, f: FormData): Promise<FormState> {
  const id = Number(f.get("doc"));
  const doc = await loadDoc(id);
  const i = doc?.sections.findIndex((s) => s.id === f.get("section")) ?? -1;
  if (!doc || i < 0) return {};
  const s = doc.sections[i];
  doc.sections[i] = {
    ...s,
    heading: String(f.get("heading") ?? s.heading).trim().slice(0, 200) || s.heading,
    body: String(f.get("body") ?? "").slice(0, 20000),
    notes: String(f.get("notes") ?? s.notes).slice(0, 3000),
  };
  await saveSections(id, doc.sections);
  return { ok: true };
}

/** Adds an empty section or slide at the end (free: the student writes it). */
export async function addSection(f: FormData) {
  const id = Number(f.get("doc"));
  const heading = String(f.get("heading") ?? "").trim().slice(0, 200);
  const doc = await loadDoc(id);
  if (!doc || !heading || doc.sections.length >= 40) return;
  doc.sections.push({ id: newId(), heading, goal: "", points: [], body: "", ai_body: "", notes: "", words: doc.kind === "report" ? 400 : undefined });
  await saveSections(id, doc.sections);
}

/** Moves a section up or down, or removes it. */
export async function arrangeSection(f: FormData) {
  const id = Number(f.get("doc"));
  const doc = await loadDoc(id);
  const i = doc?.sections.findIndex((s) => s.id === f.get("section")) ?? -1;
  if (!doc || i < 0) return;
  const op = f.get("op");
  const s = doc.sections;
  if (op === "up" && i > 0) [s[i - 1], s[i]] = [s[i], s[i - 1]];
  else if (op === "down" && i < s.length - 1) [s[i + 1], s[i]] = [s[i], s[i + 1]];
  else if (op === "remove") s.splice(i, 1);
  else return;
  await saveSections(id, s);
}

export async function renameDocument(f: FormData) {
  const id = Number(f.get("doc"));
  const title = String(f.get("title") ?? "").trim().slice(0, 300);
  if (!title) return;
  await database().from("documents").update({ title, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath(`/write/${id}`);
}

export async function deleteDocument(f: FormData) {
  await database().from("documents").delete().eq("id", Number(f.get("doc")));
  revalidatePath("/write");
  redirect("/write");
}
