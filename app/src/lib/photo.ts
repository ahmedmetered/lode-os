// A solution on paper, marked step by step by the student's AI from a photo in its own chat. Lode never gets the photo.
export type Verdict = "right" | "wrong" | "carried" | "unclear";
export interface SolutionStep { what: string; verdict: Verdict; note: string }
const VERDICTS: Verdict[] = ["right", "wrong", "carried", "unclear"];

/** The marked steps, as the AI sent them or from the database: capped, and only known verdicts. */
export function cleanSteps(raw: unknown): SolutionStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 24).flatMap((x) => {
    const s = x as Partial<SolutionStep> | null, what = String(s?.what ?? "").trim().slice(0, 600);
    return what ? [{ what, verdict: VERDICTS.includes(s?.verdict as Verdict) ? s!.verdict as Verdict : "unclear", note: String(s?.note ?? "").trim().slice(0, 600) }] : [];
  });
}

/** Where it goes wrong: the first wrong step, or -1. */
export const firstWrong = (steps: SolutionStep[]) => steps.findIndex((s) => s.verdict === "wrong");
