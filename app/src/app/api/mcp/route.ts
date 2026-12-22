// The connector: where the student's own Claude talks to Lode (Model Context Protocol). Each request
// stands alone and carries an access token from the sign-in (claude-auth.ts).
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { claudeUser, siteUrl } from "@/lib/claude-auth";
import { claudeServer } from "@/lib/claude-tools";
import { database } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 230;
const MAX_BODY = 2_000_000;

const refuse = (code: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }, { status: code, headers: { "cache-control": "no-store", ...headers } });

const signIn = (req: Request) => {
  const had = req.headers.has("authorization") ? 'error="invalid_token", ' : "";
  return refuse(401, "Sign in to Lode.", { "www-authenticate": `Bearer ${had}resource_metadata="${siteUrl(req.headers)}/.well-known/oauth-protected-resource/api/mcp"` });
};

/** The body as text, or null when it is larger than any real request. */
async function body(req: Request): Promise<string | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  for (let r; reader && !(r = await reader.read()).done;) {
    if ((size += r.value.length) > MAX_BODY) { await reader.cancel(); return null; }
    chunks.push(r.value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(req: Request) {
  const userId = await claudeUser(req);
  if (!userId) return signIn(req);
  const raw = await body(req);
  if (raw === null) return refuse(413, "Too large.");
  let parsedBody: unknown;
  try { parsedBody = JSON.parse(raw); } catch { return refuse(400, "Not JSON."); }
  if (Array.isArray(parsedBody)) return refuse(400, "One message at a time.");
  const server = claudeServer(database(), userId, siteUrl(req.headers));
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    const res = await transport.handleRequest(new Request(req.url, { method: "POST", headers: req.headers }), { parsedBody });
    const out = await res.text(); // complete before the server closes
    return new Response(res.status === 202 || res.status === 204 ? null : out, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": "no-store" } });
  } finally {
    await server.close().catch(() => {});
  }
}

/** No long-lived stream and no session to end; still says how to sign in. */
export async function GET(req: Request) {
  return (await claudeUser(req)) ? refuse(405, "Use POST.", { allow: "POST" }) : signIn(req);
}
export const DELETE = GET;
