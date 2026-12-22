// The approval page an AI app opens: the student says yes or no. The address carries the
// request (OAuth 2.1 with PKCE); claude-auth.ts decides what is acceptable.
import { headers } from "next/headers";
import SubmitButton from "@/components/SubmitButton";
import { Spark } from "@/components/Mark";
import { answerClaude } from "@/lib/claude-actions";
import { readAuthorize, siteUrl } from "@/lib/claude-auth";
import { getT } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: (await getT()).t.ownClaude.title, robots: { index: false }, referrer: "no-referrer" as const };
}

const FIELDS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "resource"];

export default async function ConnectClaude({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { t } = await getT();
  const o = t.ownClaude, q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  const r = readAuthorize(one, siteUrl(await headers()));
  if ("error" in r) return <div className="sticker max-w-xl p-6 sm:p-8"><h1 className="t-title">{o.title}</h1><p role="alert" className="callout callout-warn mt-4">{o.badRequest}</p></div>;
  const list = (title: string, items: string[], tone: string) => (
    <div>
      <h2 className="font-extrabold">{title}</h2>
      <ul className="mt-2 flex flex-col gap-1.5">{items.map((x) => <li key={x} className="flex gap-3"><Spark className={`mt-1 h-4 w-4 shrink-0 ${tone}`} outline /><span>{x}</span></li>)}</ul>
    </div>
  );
  return (
    <div className="sticker max-w-xl p-6 sm:p-8">
      <h1 className="t-title">{o.consentTitle}</h1>
      <p className="callout callout-warn mt-4 break-words font-semibold">{r.where === "computer" ? o.toComputer : o.toSite(r.where)}</p>
      <div className="mt-6 flex flex-col gap-5">
        {list(o.canTitle, o.can, "text-[var(--gold)]")}
        {list(o.cannotTitle, o.cannot, "text-[var(--pink)]")}
      </div>
      <p className="muted mt-6 text-[0.95rem]">{o.limits}</p>
      <p className="mt-3 text-[0.95rem] font-semibold">{o.onlyIf}</p>
      <form action={answerClaude} className="mt-6 flex flex-wrap gap-3">
        {FIELDS.map((k) => { const v = one(k); return v === undefined ? null : <input key={k} type="hidden" name={k} value={v} />; })}
        <SubmitButton className="btn btn-pop" name="answer" value="allow">{o.allow}</SubmitButton>
        <SubmitButton className="btn" name="answer" value="deny">{o.cancel}</SubmitButton>
      </form>
    </div>
  );
}
