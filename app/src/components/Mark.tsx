// The Lode mark: "30" with a four-point sparkle. It is the logo on its own, never beside the word "lode".
import { MARK } from "@/lib/logo";
import { APP_NAME, type Locale } from "@/lib/messages";

/** "30" in the text colour, the sparkle in gold (outlined in ink on light backgrounds). */
export function Mark({ className = "h-7 w-auto", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox={MARK.viewBox} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g fill="currentColor" transform="translate(0 768) scale(1 -1)">
        <path d={MARK.three} />
        <path d={MARK.zero} transform={`translate(${MARK.zeroX} 0)`} />
      </g>
      <path d={MARK.spark} className="mark-spark" strokeWidth="50" strokeLinejoin="round" paintOrder="stroke" />
    </svg>
  );
}

/**
 * The logo: the mark on its own, named "Lode" for screen readers.
 * Brand rule: the mark and the word "lode" never appear side by side
 * (the only exception is the phrase "30 e lode" written out).
 */
export function Logo({ locale, size = "md" }: { locale: Locale; size?: "sm" | "md" | "lg" }) {
  const h = size === "lg" ? "h-10" : size === "sm" ? "h-7" : "h-8";
  return <Mark className={`${h} w-auto`} title={APP_NAME[locale]} />;
}

/** The sparkle on its own, for bullets and decoration. */
export function Spark({ className = "h-4 w-4", outline = false }: { className?: string; outline?: boolean }) {
  return (
    <svg viewBox="-1.15 -1.15 2.3 2.3" className={className} aria-hidden>
      <path
        d="M0 -1 C0.2 -0.2 0.2 -0.2 1 0 C0.2 0.2 0.2 0.2 0 1 C-0.2 0.2 -0.2 0.2 -1 0 C-0.2 -0.2 -0.2 -0.2 0 -1Z"
        fill="currentColor" stroke={outline ? "var(--ink)" : "none"} strokeWidth="0.16" strokeLinejoin="round" paintOrder="stroke"
      />
    </svg>
  );
}
