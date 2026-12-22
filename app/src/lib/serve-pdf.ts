// Shows one of the student's own PDFs in the browser. The caller has read the row as the student.
import "server-only";
import { readStored } from "./files.ts";

export async function servePdf(userId: string, row: { name: string; file_path: string } | null): Promise<Response> {
  const file = row?.file_path.startsWith(`${userId}/`) ? await readStored(row.file_path) : null;
  if (!row || !file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file), { headers: {
    "content-type": "application/pdf", "x-content-type-options": "nosniff", "cache-control": "private, no-store",
    "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(row.name)}`,
  } });
}
