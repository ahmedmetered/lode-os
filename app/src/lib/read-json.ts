/** A request's JSON, read only up to `max` bytes, whatever its content-length says: "too_big" past that, null when it isn't JSON. */
export async function readJson(req: Request, max: number): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return "too_big";
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const part of (req.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
      if ((size += part.length) > max) return "too_big"; // leaving the loop also stops the upload
      parts.push(part);
    }
    const body: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"));
    return typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}
