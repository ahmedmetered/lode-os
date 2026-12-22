// "Ask your AI": the sentence a student pastes into their own AI app, which saves the result in
// Lode. `quiet` is for lists, where a full box each time would be too much.
import CopyField from "@/components/CopyField";
import type { Messages } from "@/lib/messages";

export default function AskClaude({ say, connected, t, className = "", title, hint, quiet = false }: { say: string; connected: boolean; t: Messages; className?: string; title?: string; hint?: string; quiet?: boolean }) {
  const o = t.ownClaude;
  const inside = (
    <>
      <p className="muted mt-1 mb-4 text-[0.95rem]">{hint ?? o.askHint}</p>
      {!connected && <p className="callout callout-warn mb-4 font-semibold">{o.notConnected} <a className="link" href="/settings#ai">{o.connect}</a></p>}
      <CopyField value={say} label={o.prompt} copy={t.ics.copy} copied={t.ics.copied} />
    </>
  );
  if (quiet) return <details className={className}><summary className="cursor-pointer py-2.5 font-bold">{title ?? o.ask}</summary>{inside}</details>;
  return (
    <section aria-label={title ?? o.ask} className={`panel max-w-3xl p-5 ${className}`}>
      <h2 className="t-head">{title ?? o.ask}</h2>
      {inside}
    </section>
  );
}
