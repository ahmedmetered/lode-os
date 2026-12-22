// A solution marked from photos, step by step, with the first mistake standing out.
import { cleanSteps, firstWrong } from "@/lib/photo";
import type { Messages } from "@/lib/messages";
import { Markdown } from "@/components/ui";

const LOOK = { right: "tag-ok", wrong: "tag-bad", carried: "tag-wait", unclear: "tag-work" } as const;

export default function Solution({ steps: raw, t }: { steps: unknown; t: Messages }) {
  const steps = cleanSteps(raw), at = firstWrong(steps), p = t.photo;
  if (!steps.length) return null;
  return (
    <section aria-label={p.steps} className="mt-3 rounded-[14px] border-2 border-[var(--rule)] p-4">
      <p className="t-title">{at >= 0 ? p.wrongAt(at + 1) : p.allRight}</p>
      <p className="t-meta mb-2">{p.fromPhoto}. {p.check}</p>
      <ol>
        {steps.map((s, i) => (
          <li key={i} className={`grid grid-cols-[1.75rem_1fr] gap-x-2 border-t border-[var(--rule)] py-3 ${i === at ? "-mx-2 rounded-[10px] bg-[var(--panel)] px-2" : ""}`}>
            <span className="num font-extrabold">{i + 1}.</span>
            <div className="min-w-0">
              <Markdown compact>{s.what}</Markdown>
              <p className="mt-1.5"><span className={`tag !whitespace-normal ${LOOK[s.verdict]}`}>{p.verdict[s.verdict]}</span></p>
              {s.note && <div className="mt-1.5"><Markdown compact>{s.note}</Markdown></div>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
