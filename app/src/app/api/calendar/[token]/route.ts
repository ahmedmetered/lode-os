// The student's calendar as an .ics feed: /api/calendar/<token>.ics. The token is the only
// credential (calendar apps can't sign in), so it is long, random and can be replaced.
import { database } from "@/lib/db";
import { agendaFor, feedEvents } from "@/lib/agenda";
import { buildIcs } from "@/lib/ics";
import { TIMEZONE, todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, "");
  if (!/^[0-9a-f]{36}$/.test(token)) return new Response("Not found", { status: 404 });
  const db = database();
  const { data: p } = await db.from("profiles").select("id").eq("calendar_token", token).maybeSingle();
  if (!p) return new Response("Not found", { status: 404 });
  const a = await agendaFor(db, p.id);
  const body = buildIcs(`Lode`, feedEvents(a, todayISO()), TIMEZONE);
  return new Response(body, {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="lode.ics"', "cache-control": "private, max-age=900" },
  });
}
