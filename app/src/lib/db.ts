// The database: one student's courses, in a Postgres container on this computer (../compose.yaml).
// PostgREST answers only requests signed with LODE_DB_SECRET, which stays on the server.
import { createHmac } from "node:crypto";
import { PostgrestClient } from "@supabase/postgrest-js";
import type { Database } from "./database.types.ts";

/** This Lode has one student. Every row and every stored file carries this id (db/schema.sql). */
export const STUDENT = "00000000-0000-4000-8000-000000000001";

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
function key(secret: string) {
  const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role: "lode" })}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

const connect = (secret: string) =>
  new PostgrestClient<Database>(process.env.LODE_DB_URL ?? "http://127.0.0.1:3401", { headers: { authorization: `Bearer ${key(secret)}` } });
export type Db = ReturnType<typeof connect>;

let client: Db | null = null;
export function database(): Db {
  const secret = process.env.LODE_DB_SECRET;
  if (!secret) throw new Error("LODE_DB_SECRET is missing. Run `npm run setup` in the app folder.");
  return (client ??= connect(secret));
}
