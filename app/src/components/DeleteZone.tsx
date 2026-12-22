// The "delete this" box at the bottom of a lecture or course page: a tick box to confirm,
// then a button that asks once more.
import { ConfirmSubmit } from "@/components/WriteForms";

export default function DeleteZone({ action, name, value, title, body, confirm, button, sure, busy }: {
  action: (f: FormData) => Promise<void>; name: string; value: number;
  title: string; body: string; confirm: string; button: string; sure: string; busy?: string;
}) {
  return (
    <section aria-labelledby={`delete-${name}`} className="no-print mt-16 max-w-[44rem] border-t-4 border-[var(--rule-strong)] pt-6">
      <h2 id={`delete-${name}`} className="t-title">{title}</h2>
      <p className="muted mt-2 max-w-[62ch] text-[0.95rem]">{body}</p>
      {busy && <p role="alert" className="mt-3 font-semibold text-[var(--stop-ink)]">{busy}</p>}
      <form action={action} className="mt-4 flex flex-col items-start gap-4">
        <input type="hidden" name={name} value={value} />
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" name="confirm" value="yes" required />
          {confirm}
        </label>
        <ConfirmSubmit label={button} confirm={sure} className="btn border-[var(--stop-ink)] text-[var(--stop-ink)]" />
      </form>
    </section>
  );
}
