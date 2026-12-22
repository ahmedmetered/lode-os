// Reads the text of the PDFs students brought in, so questions can be answered from the slides
// and past exams can be compared. Used by the worker between lectures. Costs nothing: no AI.
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import type { Db } from "../src/lib/db.ts";
import { localCopy } from "../src/lib/files.ts";

const run = promisify(execFile);

export interface PdfText { pages: number; texts: string[] }

/** The pages of a PDF on disk, or null when it can't be opened. */
export async function pdfText(file: string): Promise<PdfText | null> {
  try {
    const { stdout } = await run(process.execPath, ["--no-warnings", "--max-old-space-size=768", path.join(import.meta.dirname, "pdf-text.ts"), file], { timeout: 90_000, maxBuffer: 64 * 1024 * 1024, env: { NODE_ENV: "production" } });
    return JSON.parse(stdout) as PdfText;
  } catch {
    return null;
  }
}

/** Reads up to `limit` PDFs nobody has read yet; returns how many. A file that can't be read isn't tried again. */
export async function readPdfs(db: Db, limit: number): Promise<number> {
  const { data, error } = await db.rpc("unread_pdfs", { p_limit: limit });
  if (error) throw new Error(error.message);
  for (const f of data ?? []) {
    const copy = f.file_path.startsWith(`${f.user_id}/`) ? await localCopy(f.file_path) : null;
    const read = copy ? await pdfText(copy.path) : null;
    await copy?.done().catch(() => {});
    const texts = (read?.texts ?? []).map((text, i) => ({ page: i + 1, text })).filter((p) => p.text.length > 0);
    // A scan has no text, or only a few stray characters.
    const has_text = texts.reduce((a, p) => a + p.text.length, 0) >= 40 * Math.max(1, read?.pages ?? 1);
    const own = { user_id: f.user_id, course_id: f.course_id };
    const { data: row, error: e } = await db.from("pdf_files").insert({ ...own, file_path: f.file_path, name: f.name.replace(/\.pdf$/i, ""), kind: f.kind, pages: read?.pages ?? 0, has_text }).select("id").single();
    if (e) { // deleted, or its course was, while it was being read
      if (/foreign key|duplicate/.test(e.message)) continue;
      throw new Error(e.message);
    }
    for (let i = 0; has_text && i < texts.length; i += 100) {
      const { error: e2 } = await db.from("pdf_pages").insert(texts.slice(i, i + 100).map((p) => ({ ...own, file_id: row.id, ...p })));
      if (e2) { await db.from("pdf_files").delete().eq("id", row.id); throw new Error(e2.message); }
    }
  }
  return data?.length ?? 0;
}
