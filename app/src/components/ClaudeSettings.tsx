// Settings: connecting the student's own AI app, sending it away, and the skill for Claude Code.
import CopyField from "@/components/CopyField";
import { ConfirmSubmit } from "@/components/WriteForms";
import { SectionHead } from "@/components/ui";
import { disconnectClaude } from "@/lib/claude-actions";
import type { Messages } from "@/lib/messages";

export default function ClaudeSettings({ t, address, lastUsed }: { t: Messages; address: string; lastUsed: string | null }) {
  const o = t.ownClaude;
  const how = (
    <>
      <ol className="mb-5 flex max-w-[62ch] list-decimal flex-col gap-1.5 pl-5">{o.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <CopyField value={address} label={o.address} copy={t.ics.copy} copied={t.ics.copied} />
      <h3 className="mt-6 font-extrabold">{o.whereTitle}</h3>
      <dl className="mt-2 flex max-w-[62ch] flex-col gap-3">{o.apps.map((a) => <div key={a.name}><dt className="font-bold">{a.name}</dt><dd className="muted text-[0.95rem]">{a.body}</dd></div>)}</dl>
    </>
  );
  return (
    <section aria-labelledby="ai">
      <SectionHead id="ai">{o.title}</SectionHead>
      <p className="muted mb-3 max-w-[62ch] text-[0.95rem]">{o.intro}</p>
      <p className="muted mb-5 max-w-[62ch] text-[0.95rem]">{o.limits}</p>
      {lastUsed ? (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <p className="font-bold">{o.connected(lastUsed)}</p>
            <form action={disconnectClaude}><ConfirmSubmit label={o.disconnect} confirm={o.disconnectSure} /></form>
          </div>
          <details className="mt-3"><summary className="cursor-pointer py-2.5 font-bold">{o.how}</summary><div className="mt-2">{how}</div></details>
        </>
      ) : how}
      <details className="mt-6">
        <summary className="cursor-pointer py-2.5 font-bold">{o.skillTitle}</summary>
        <p className="muted mt-1 mb-4 max-w-[62ch] text-[0.95rem]">{o.skillIntro}</p>
        <a className="btn btn-small" href="/lode-skill.zip" download>{o.skillGet}</a>
        <ol className="my-5 flex max-w-[62ch] list-decimal flex-col gap-1.5 pl-5">{o.skillSteps.map((s) => <li key={s}>{s}</li>)}</ol>
        <CopyField value={`claude mcp add --transport http --scope user lode ${address}`} label={o.skillCommand} copy={t.ics.copy} copied={t.ics.copied} />
      </details>
    </section>
  );
}
