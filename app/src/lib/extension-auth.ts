// The browser extension signs in with a connection code made in Settings. Only its SHA-256 is
// stored, so a database leak doesn't leak working codes; a new code replaces the old one.
import { createHash, randomBytes } from "node:crypto";
import { database } from "./db.ts";

export const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");
export const newCode = () => `lode_${randomBytes(24).toString("base64url")}`;

/** The student a request's `Authorization: Bearer lode_…` belongs to, or null. */
export async function extensionUser(req: Request): Promise<string | null> {
  const code = req.headers.get("authorization")?.match(/^Bearer (lode_[A-Za-z0-9_-]{32})$/)?.[1];
  if (!code) return null;
  const { data } = await database().from("profiles").select("id").eq("extension_token_hash", hashCode(code)).maybeSingle();
  return data?.id ?? null;
}

/** The extension calls from its own origin; let it read the answers. */
export const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
};

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...cors, "cache-control": "no-store" } });
