"use client";

import { useFormStatus } from "react-dom";

/** A form's submit button that shows it is working while the server action runs. */
export default function SubmitButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return <button {...props} disabled={pending || props.disabled} aria-busy={pending || undefined} data-pending={pending || undefined} />;
}
