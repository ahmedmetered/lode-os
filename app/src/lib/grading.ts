// Italian exam marks from a 0–100 score. Taken from Interrogami's grading rules, unchanged.

export const PASS_SCORE = 60;

/** Map a 0-100 score to an Italian grade (18–30); null = not passed. */
export function scoreToGrade(score: number): number | null {
  const s = Math.max(0, Math.min(100, score));
  if (s < PASS_SCORE) return null;
  return Math.round(18 + (s - 60) * 0.3);
}

/** "30 e lode" for a near-perfect answer (Interrogami: average ≥ 95). */
export const isLode = (score: number) => score >= 95;
/** A mark with honours is stored as a prefix of its feedback. */
export const isLodeFeedback = (f: string) => f.startsWith("[lode] ");
/** A mark out of 100 with its feedback, as `question_attempts` keeps them. */
export function markOf(raw: number, feedback: string) {
  const score = Math.max(0, Math.min(100, Math.round(raw))), grade = scoreToGrade(score);
  return { score, grade, feedback: `${isLode(score) && grade === 30 ? "[lode] " : ""}${feedback}`.slice(0, 4000) };
}
export const plainFeedback = (f: string) => f.replace(/^\[lode\] /, "");

/** Weighted average over CFU, with lode counted as 30; pass/fail exams (no grade) are left out. */
export function weightedAverage(exams: { cfu: number; grade: number | null }[]): number | null {
  const graded = exams.filter((e) => e.grade !== null);
  const cfu = graded.reduce((a, e) => a + e.cfu, 0);
  if (!cfu) return null;
  return graded.reduce((a, e) => a + e.grade! * e.cfu, 0) / cfu;
}

export function arithmeticAverage(exams: { grade: number | null }[]): number | null {
  const graded = exams.filter((e) => e.grade !== null);
  return graded.length ? graded.reduce((a, e) => a + e.grade!, 0) / graded.length : null;
}

/** The graduation base mark: the weighted average scaled from /30 to the degree's scale (110 at PoliMi). */
export const baseMark = (weighted: number, scale = 110) => (weighted * scale) / 30;

// ------------------------------------------------------------------ oral exams (Interrogami)

/** A thin answer earns a follow-up question: low score, very short, or the examiner asks for one. */
export function shouldFollowup(score: number, answer: string, examinerAsks: boolean): boolean {
  return examinerAsks || score < 55 || answer.trim().split(/\s+/).filter(Boolean).length < 6;
}

export interface OralOutcome { average: number; grade: number | null; lode: boolean; passed: boolean }

/** scores = the final score per question (a follow-up's score replaces the weak first answer). */
export function oralOutcome(scores: number[], anyFollowup: boolean): OralOutcome {
  const average = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  const lode = average >= 95 && !anyFollowup;
  // Lode only ever comes with 30. Interrogami's rule gave "29 e lode" for averages of 95–98.
  const grade = lode ? 30 : scoreToGrade(average);
  return { average, grade, passed: grade !== null, lode };
}
