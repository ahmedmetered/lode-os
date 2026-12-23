// Shows one of the student's own PDFs in the browser. The caller has read the row as the student.
import "server-only";
import { Readable } from "node:stream";
import { openStored } from "./files.ts";

export async function servePdf(userId: string, row: { name: string; file_path: string } | null): Promise<Response> {
  const file = row?.file_path.startsWith(`${userId}/`) ? await openStored(row.file_path) : null;
  if (!row || !file) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(file.body) as ReadableStream, { headers: {
    "content-type": "application/pdf", "content-length": String(file.size), "x-content-type-options": "nosniff", "cache-control": "private, no-store",
    "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(row.name)}`,
  } });
}
