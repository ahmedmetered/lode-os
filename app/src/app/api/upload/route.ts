// Streams one PDF into the file store (never held in memory; the middleware
// skips this route, because it would copy the whole body). Recordings are never uploaded.
// PUT /api/upload?name=<original file name>  body: the raw file

import { STUDENT } from "@/lib/db";
import { MAX_PDF_BYTES } from "@/lib/limits";
import { getT } from "@/lib/i18n";
import { knownHost, sameOrigin } from "@/lib/same-origin";
import { ALLOWED_UPLOAD, TooBig, safeName, saveStream } from "@/lib/files";

export async function PUT(req: Request) {
  if (!knownHost(req.headers.get("host")) || !sameOrigin(req.headers)) return Response.json({ error: "cross_site" }, { status: 403 });
  const e = (await getT()).t.upload;
  const name = safeName(new URL(req.url).searchParams.get("name") ?? "");
  if (!ALLOWED_UPLOAD.test(name)) return Response.json({ error: e.errType }, { status: 400 });
  if (!req.body) return Response.json({ error: e.errNoFile }, { status: 400 });
  const size = Number(req.headers.get("content-length") ?? 0);
  if (!(size > 0 && size <= MAX_PDF_BYTES)) return Response.json({ error: e.errPdfBig(MAX_PDF_BYTES / 1024 ** 2) }, { status: 413 });
  try {
    const key = await saveStream(STUDENT, name, req.body);
    return Response.json({ path: key, name });
  } catch (err) {
    if (err instanceof TooBig) return Response.json({ error: e.errPdfBig(MAX_PDF_BYTES / 1024 ** 2) }, { status: 413 });
    throw err;
  }
}
