// A code or a refresh token in, a fresh pair of tokens out.
import { connectorUrl, exchangeCode, oauthJson, refreshTokens, siteUrl, validClient } from "@/lib/claude-auth";

export async function POST(req: Request) {
  if (!/^application\/x-www-form-urlencoded/i.test(req.headers.get("content-type") ?? "")) return oauthJson({ error: "invalid_request" }, 400);
  const f = new URLSearchParams((await req.text()).slice(0, 10_000)), get = (k: string) => f.get(k) ?? "";
  if (!validClient(get("client_id"))) return oauthJson({ error: "invalid_client" }, 401);
  if (get("resource") && get("resource").replace(/\/+$/, "") !== connectorUrl(siteUrl(req.headers))) return oauthJson({ error: "invalid_target" }, 400);
  const grant = get("grant_type");
  if (grant !== "authorization_code" && grant !== "refresh_token") return oauthJson({ error: "unsupported_grant_type" }, 400);
  const tokens = grant === "refresh_token"
    ? await refreshTokens(get("refresh_token"), get("client_id"))
    : await exchangeCode(get("code"), get("client_id"), get("redirect_uri"), get("code_verifier"));
  return tokens ? oauthJson(tokens) : oauthJson({ error: "invalid_grant" }, 400);
}
