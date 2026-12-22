// Signing in to Lode from the student's own AI app (Claude, Le Chat, ChatGPT, any that speaks the
// Model Context Protocol): a small OAuth 2.1 server with PKCE. Any app may ask, and nothing a client
// says about itself when it registers is trusted or stored. What protects the student is the approval
// page: it names the site the access goes to, and nothing leaves before they press Allow. Only hashes
// of codes and tokens are kept. (Files and tables say "claude" because it came first.)
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { database } from "./db.ts";

export const SCOPE = "lode";
const ACCESS_SECONDS = 3600, CODE_SECONDS = 120, REFRESH_DAYS = 90, MAX_CONNECTIONS = 5;

/** The address of this Lode, without a trailing slash. */
export function siteUrl(h: Headers): string {
  return (process.env.SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`).replace(/\/+$/, "");
}
/** The address a student pastes into their AI app. */
export const connectorUrl = (site: string) => `${site}/api/mcp`;

/** Editors that are called back by their own kind of address. next.config.ts lets the approval page go there. */
const EDITORS = /^(cursor|vscode|vscode-insiders|windsurf):\/\/[a-z0-9.-]+\/[\w./-]*$/i;
/**
 * Where a code would be sent: the name of a site, or "computer" for a program on the student's own
 * computer. Null for anything that isn't plainly one of the two.
 */
export function redirectTarget(uri: unknown): string | null {
  if (typeof uri !== "string" || uri.length > 200 || !/^[\x21-\x7e]+$/.test(uri) || /[\\#]/.test(uri)) return null;
  if (EDITORS.test(uri) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/[\w./-]*)?$/.test(uri)) return "computer";
  if (!/^https:\/\/[a-z0-9]/i.test(uri) || !URL.canParse(uri)) return null;
  const u = new URL(uri);
  // A real site's name: no user@, no port, no bare number or local name.
  return u.username || u.password || u.port || u.pathname.startsWith("//") || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(u.hostname) ? null : u.hostname;
}

export const validClient = (id: unknown): id is string => typeof id === "string" && /^lode-[0-9a-f-]{36}$/.test(id);
export const newClient = () => `lode-${randomUUID()}`;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = (kind: string) => `lode_${kind}_${randomBytes(32).toString("base64url")}`;
const later = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

export interface AuthorizeRequest { client: string; redirect: string; challenge: string; state: string; where: string }
/**
 * What the app asks for when it opens the approval page. `redirect` problems are shown to the
 * student and never sent anywhere; the rest is reported back to the app.
 */
export function readAuthorize(q: (name: string) => string | undefined, site: string): AuthorizeRequest | { error: string; redirect?: string; state?: string } {
  const redirect = q("redirect_uri"), where = redirectTarget(redirect), client = q("client_id"), state = (q("state") ?? "").slice(0, 2000);
  if (!where || !redirect || !validClient(client)) return { error: "invalid_client" };
  const bad = (error: string) => ({ error, redirect, state });
  if (q("response_type") !== "code") return bad("unsupported_response_type");
  const challenge = q("code_challenge") ?? "";
  if (q("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return bad("invalid_request");
  const resource = q("resource");
  if (resource && resource.replace(/\/+$/, "") !== connectorUrl(site)) return bad("invalid_target");
  return { client, redirect, challenge, state, where };
}

/** Back to the app, with a code or an error. */
export function backTo(redirect: string, params: Record<string, string>, site: string): string {
  const u = new URL(redirect);
  for (const [k, v] of Object.entries({ ...params, iss: site })) if (v) u.searchParams.set(k, v);
  return u.toString();
}

/** A code, made when the student presses Allow. Works once, for two minutes. */
export async function newAuthCode(userId: string, r: AuthorizeRequest): Promise<string> {
  const db = database(), code = secret("code");
  await db.from("claude_codes").delete().lt("expires_at", new Date().toISOString());
  const { error } = await db.from("claude_codes").insert({ code_hash: hash(code), user_id: userId, client_id: r.client, redirect_uri: r.redirect, challenge: r.challenge, expires_at: later(CODE_SECONDS) });
  if (error) throw new Error(error.message);
  return code;
}

export type Tokens = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };
const pair = () => ({ access: secret("access"), refresh: secret("refresh") });
const answer = (p: { access: string; refresh: string }): Tokens => ({ access_token: p.access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: p.refresh, scope: SCOPE });

export async function exchangeCode(code: string, client: string, redirect: string, verifier: string): Promise<Tokens | null> {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return null;
  const db = database();
  // Deleting is what spends the code: of two requests with the same one, only one gets the row.
  const { data: c } = await db.from("claude_codes").delete().eq("code_hash", hash(code)).select("*").maybeSingle();
  if (!c || Date.parse(c.expires_at) < Date.now() || c.client_id !== client || c.redirect_uri !== redirect) return null;
  if (createHash("sha256").update(verifier).digest("base64url") !== c.challenge) return null;
  const p = pair();
  const { error } = await db.from("claude_connections").insert({
    user_id: c.user_id, client_id: client, access_hash: hash(p.access), access_expires: later(ACCESS_SECONDS), refresh_hash: hash(p.refresh), refresh_expires: later(REFRESH_DAYS * 86400),
  });
  if (error) throw new Error(error.message);
  // Connecting again and again leaves old connections behind: keep the newest few.
  const { data: all } = await db.from("claude_connections").select("id").eq("user_id", c.user_id).order("last_used_at", { ascending: false });
  const old = (all ?? []).slice(MAX_CONNECTIONS).map((x) => x.id);
  if (old.length) await db.from("claude_connections").delete().in("id", old);
  return answer(p);
}

export async function refreshTokens(refresh: string, client: string): Promise<Tokens | null> {
  const p = pair();
  const { data, error } = await database().rpc("rotate_claude_token", {
    p_old: hash(refresh), p_client: client, p_access: hash(p.access), p_refresh: hash(p.refresh), p_access_expires: later(ACCESS_SECONDS), p_refresh_expires: later(REFRESH_DAYS * 86400),
  });
  if (error) throw new Error(error.message);
  return data ? answer(p) : null;
}

/** An app signs itself out with either of its tokens. */
export async function revokeToken(token: string) {
  const h = hash(token);
  await database().from("claude_connections").delete().or(`access_hash.eq.${h},refresh_hash.eq.${h}`);
}

/** The student a request from an AI app acts for, or null. */
export async function claudeUser(req: Request): Promise<string | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer (lode_access_[A-Za-z0-9_-]{43})$/i)?.[1];
  if (!token) return null;
  const db = database();
  const { data } = await db.from("claude_connections").select("id, user_id, access_expires, last_used_at").eq("access_hash", hash(token)).maybeSingle();
  if (!data || Date.parse(data.access_expires) < Date.now()) return null;
  if (Date.now() - Date.parse(data.last_used_at) > 60_000) await db.from("claude_connections").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return data.user_id;
}

/** When the student's AI app was last here, or null when it isn't connected. */
export async function claudeConnected(userId: string): Promise<string | null> {
  const { data } = await database().from("claude_connections").select("last_used_at").eq("user_id", userId).gt("refresh_expires", new Date().toISOString()).order("last_used_at", { ascending: false }).limit(1);
  return data?.[0]?.last_used_at ?? null;
}

export const oauthJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store", pragma: "no-cache" } });
