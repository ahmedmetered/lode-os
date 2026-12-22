// Tells an AI app where to sign the student in (RFC 8414).
import { SCOPE, siteUrl } from "@/lib/claude-auth";

export const dynamic = "force-dynamic";
export function GET(req: Request) {
  const site = siteUrl(req.headers);
  return Response.json({
    issuer: site,
    authorization_endpoint: `${site}/connect`,
    token_endpoint: `${site}/api/oauth/token`,
    registration_endpoint: `${site}/api/oauth/register`,
    revocation_endpoint: `${site}/api/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: [SCOPE],
    authorization_response_iss_parameter_supported: true,
  });
}
