/** What went wrong with a form, next to its button. */
export default function Problem({ text }: { text?: string }) {
  return text ? <p role="alert" className="callout callout-bad mt-3 text-[0.92rem] font-semibold">{text}</p> : null;
}
