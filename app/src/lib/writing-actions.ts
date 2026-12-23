"use server";
// The report and presentation editor: what the student changes by hand. The outline and the drafts
// come from their own Claude, through the connector (claude-study-tools.ts).
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { database } from "./db.ts";
import type { FormState } from "./form-state.ts";
import { getT } from "./i18n.ts";
import { sectionVersion } from "./section-version.ts";
import { newId, type Doc, type Section } from "./writing.ts";

const MAX_BODY = 20_000, MAX_NOTES = 3000;

/** `version` is what the section became (sectionVersion), so its editor knows its own save. */
export type SaveState = FormState & { version?: string };

/**
 * Reads the document, lets `change` edit its sections and saves it, unless it was saved in between
 * (the AI app writes the same document): then it starts again from what is there now.
 */
async function changeSections(id: number, change: (sections: Section[], doc: Doc) => boolean): Promise<boolean> {
  const db = database();
  for (let tries = 0; tries < 5; tries++) {
    const { data } = await db.from("documents").select("*").eq("id", id).maybeSingle();
    if (!data) return false;
    const doc = data as unknown as Doc;
    if (!change(doc.sections, doc)) return false;
    const { data: done, error } = await db.from("documents").update({ sections: doc.sections as never, updated_at: new Date().toISOString() })
      .eq("id", id).eq("updated_at", doc.updated_at).select("id");
    if (error) throw new Error(error.message);
    if (done.length) {
      revalidatePath(`/write/${id}`);
      return true;
    }
  }
  throw new Error("the document keeps changing");
}

/** Saves the student's text for one section or slide. */
export async function saveSection(_prev: SaveState, f: FormData): Promise<SaveState> {
  const t = (await getT()).t.write;
  // Forms send line breaks as two characters: counted that way, a text at the limit would lose its end.
  const text = (k: string) => String(f.get(k) ?? "").replace(/\r\n?/g, "\n");
  const body = text("body");
  if (body.length > MAX_BODY) return { error: t.tooLong(MAX_BODY) };
  if (text("notes").length > MAX_NOTES) return { error: t.tooLong(MAX_NOTES) };
  let error = t.gone, version = "";
  const done = await changeSections(Number(f.get("doc")), (sections) => {
    const i = sections.findIndex((s) => s.id === f.get("section")), s = sections[i];
    if (!s) return false;
    if (sectionVersion(s) !== f.get("was")) {
      error = t.changed;
      return false;
    }
    sections[i] = { ...s, heading: text("heading").trim().slice(0, 200) || s.heading, body, notes: f.has("notes") ? text("notes") : s.notes };
    version = sectionVersion(sections[i]);
    return true;
  });
  return done ? { ok: true, version } : { error };
}

/** Adds an empty section or slide at the end (free: the student writes it). */
export async function addSection(f: FormData) {
  const heading = String(f.get("heading") ?? "").trim().slice(0, 200);
  if (!heading) return;
  await changeSections(Number(f.get("doc")), (sections, doc) => {
    if (sections.length >= 40) return false;
    sections.push({ id: newId(), heading, goal: "", points: [], body: "", ai_body: "", notes: "", words: doc.kind === "report" ? 400 : undefined });
    return true;
  });
}

/** Moves a section up or down, or removes it. */
export async function arrangeSection(f: FormData) {
  const op = f.get("op");
  await changeSections(Number(f.get("doc")), (s) => {
    const i = s.findIndex((x) => x.id === f.get("section"));
    if (i < 0) return false;
    if (op === "up" && i > 0) [s[i - 1], s[i]] = [s[i], s[i - 1]];
    else if (op === "down" && i < s.length - 1) [s[i + 1], s[i]] = [s[i], s[i + 1]];
    else if (op === "remove") s.splice(i, 1);
    else return false;
    return true;
  });
}

export async function renameDocument(f: FormData) {
  const id = Number(f.get("doc"));
  const title = String(f.get("title") ?? "").trim().slice(0, 300);
  if (!title) return;
  const { error } = await database().from("documents").update({ title, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/write/${id}`);
}

export async function deleteDocument(f: FormData) {
  const { error } = await database().from("documents").delete().eq("id", Number(f.get("doc")));
  if (error) throw new Error(error.message);
  revalidatePath("/write");
  redirect("/write");
}
