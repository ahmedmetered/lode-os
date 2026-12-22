// The extension streams a course PDF it fetched in the student's browser (where the student is
// signed in to the course site) into the file store. PUT /api/extension/upload?name=<file name>
import { MAX_PDF_BYTES } from "@/lib/limits";
import { cors, extensionUser, json } from "@/lib/extension-auth";
import { ALLOWED_UPLOAD, TooBig, safeName, saveStream } from "@/lib/files";

const TOO_BIG = `PDFs can be up to ${MAX_PDF_BYTES / 1024 ** 2} MB.`;

export const OPTIONS = () => new Response(null, { status: 204, headers: cors });

export async function PUT(req: Request) {
  const userId = await extensionUser(req);
  if (!userId) return json({ error: "bad_code" }, 401);
  const name = safeName(new URL(req.url).searchParams.get("name") ?? "");
  if (!ALLOWED_UPLOAD.test(name)) return json({ error: "Only PDF files can be sent." }, 400);
  if (!req.body) return json({ error: "Empty upload." }, 400);
  const size = Number(req.headers.get("content-length") ?? 0);
  if (size > MAX_PDF_BYTES) return json({ error: TOO_BIG }, 413);
  try {
    return json({ path: await saveStream(userId, name, req.body), name });
  } catch (e) {
    if (e instanceof TooBig) return json({ error: TOO_BIG }, 413);
    throw e;
  }
}
