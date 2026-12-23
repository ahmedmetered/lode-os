// An AI app registers itself before the first sign-in (RFC 7591). Nothing is stored: the approval
// page checks and shows where the access goes, whatever is said here.
import { SCOPE, newClient, oauthJson, redirectTarget } from "@/lib/claude-auth";
import { readJson } from "@/lib/read-json";

export async function POST(req: Request) {
  const sent = await readJson(req, 100_000);
  const body = (sent === "too_big" ? null : sent) as { redirect_uris?: unknown; client_name?: unknown } | null;
  const asked = Array.isArray(body?.redirect_uris) ? body.redirect_uris.slice(0, 10) : [], uris = asked.filter((u) => redirectTarget(u)); // some apps send several
  if (!uris.length) return oauthJson({ error: "invalid_redirect_uri", error_description: "redirect_uris needs an https address, or one on this computer." }, 400);
  return oauthJson({
    client_id: newClient(), client_id_issued_at: Math.floor(Date.now() / 1000), client_name: String(body?.client_name ?? "AI app").slice(0, 80), redirect_uris: uris,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: SCOPE,
  }, 201);
}
