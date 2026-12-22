// Claude signs out: the connection its token belongs to ends (RFC 7009 always answers 200).
import { revokeToken } from "@/lib/claude-auth";

export async function POST(req: Request) {
  const token = new URLSearchParams((await req.text()).slice(0, 10_000)).get("token");
  if (token) await revokeToken(token);
  return new Response(null, { status: 200, headers: { "cache-control": "no-store" } });
}
