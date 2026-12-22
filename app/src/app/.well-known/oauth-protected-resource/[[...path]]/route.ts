// Tells an AI app who guards the connector (RFC 9728), with or without the connector's path.
import { SCOPE, connectorUrl, siteUrl } from "@/lib/claude-auth";

export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const path = (await params).path?.join("/");
  if (path && path !== "api/mcp") return new Response(null, { status: 404 });
  const site = siteUrl(req.headers);
  return Response.json({ resource: connectorUrl(site), authorization_servers: [site], scopes_supported: [SCOPE], bearer_methods_supported: ["header"], resource_name: "Lode" });
}
