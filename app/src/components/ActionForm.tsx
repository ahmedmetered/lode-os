"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/form-state";
import Problem from "@/components/Problem";

type Props = Omit<React.FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  action: (prev: FormState, f: FormData) => Promise<FormState>;
  /** Said next to the button when it worked. */
  saved?: string;
  /** Empties the fields when it worked, ready for the next one. */
  clear?: boolean;
};

/** A form whose action can come back with a problem: it is shown here, and what was typed stays. */
export default function ActionForm({ action, saved, clear = false, children, ...props }: Props) {
  const [state, run] = useActionState<FormState, FormData>(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && clear) form.current?.reset(); }, [state, clear]);
  return (
    // Without JavaScript the browser sends the form to `action`. With it, onSubmit does: React empties
    // the fields after a form's own action, also when the answer is a problem.
    <form {...props} ref={form} action={run} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      startTransition(() => run(data));
    }}>
      {children}
      {state.error && <div className="col-span-full"><Problem text={state.error} /></div>}
      {state.ok && saved && <p role="status" className="col-span-full font-semibold">{saved}</p>}
    </form>
  );
}
