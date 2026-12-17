// Exam practice from the notes: written questions with model answers, marking an answer,
// "ask your course", and an oral exam with a hidden checklist and one follow-up.

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { askJson, notesBlock, type Block } from "./claude.ts";
import type { Lecture } from "./course.ts";
import { isLode, oralOutcome, scoreToGrade, shouldFollowup, type OralOutcome } from "./grading.ts";

export interface CourseInfo { code: string; title: string; language: string }

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };
const strs = { type: "array", items: str };

// ------------------------------------------------------------------ written questions

export interface Question { prompt: string; answer: string; ref: string }

/** Exam-style questions from the given lectures, in the style of any past papers (PDFs). */
export async function practiceQuestions(c: CourseInfo, lectures: Lecture[], o: { count?: number; pastPapers?: string[] } = {}): Promise<Question[]> {
  const count = o.count ?? 5;
  const context: Block[] = lectures.map((l) => notesBlock(l.ref, l.markdown));
  for (const p of o.pastPapers ?? []) {
    const data = (await readFile(p)).toString("base64");
    context.unshift({ type: "document", source: { type: "base64", media_type: "application/pdf", data }, title: `Past exam paper: ${basename(p)}` });
  }
  const out = await askJson<{ questions: Question[] }>({
    system:
      `You write exam practice questions for a university course (${c.code} — ${c.title}). ` +
      `Use only the lecture notes given. ${o.pastPapers?.length ? "Match the style, length and difficulty of the past exam papers given. " : ""}` +
      "Prefer questions that test understanding (explain, derive, compare, compute) over recall of a single word. " +
      "For each question give a model answer a professor would accept for full marks, and `ref`: the lecture ref attribute " +
      `plus the slide or section where the answer is (e.g. "${lectures[0]?.ref ?? "SIG W3 L1"} · Slide 12"). ` +
      `Write questions and answers in ${c.language}. Keep formulas in LaTeX with $...$.`,
    context,
    prompt: `Write ${count} questions.`,
    schema: obj({ questions: { type: "array", items: obj({ prompt: str, answer: str, ref: str }) } }),
    effort: "medium",
  });
  return out.questions.slice(0, count);
}

export interface Mark { score: number; grade: number | null; lode: boolean; feedback: string }

/** Marks an answer against the model answer: score 0–100, then the Italian 18–30 scale. */
export async function markAnswer(q: Question, answer: string, language: string): Promise<Mark> {
  const out = await askJson<{ score: number; feedback: string }>({
    system:
      "You mark a university exam answer like a fair but demanding professor. Compare the student's answer with the model answer. " +
      "score is 0–100: below 60 fails; 60 is a bare pass; 100 is complete, correct and precise. " +
      `feedback: 2–4 sentences in ${language} saying what was right, what was missing or wrong, and where to look (the ref). Formulas in LaTeX with $...$.`,
    context: [{ type: "text", text: `<question ref="${q.ref}">${q.prompt}</question>\n<model_answer>${q.answer}</model_answer>` }],
    prompt: `<student_answer>${answer}</student_answer>`,
    schema: obj({ score: { type: "integer" }, feedback: str }),
    effort: "low",
    maxTokens: 2000,
  });
  const score = Math.max(0, Math.min(100, Math.round(out.score)));
  const grade = scoreToGrade(score);
  return { score, grade, lode: grade === 30 && isLode(score), feedback: out.feedback };
}

// ------------------------------------------------------------------ ask your course

export interface Answer { answer: string; sources: string[]; covered: boolean }

/** Answers from the notes only, citing the lectures used; says so when the notes don't cover it. */
export async function askCourse(c: CourseInfo, lectures: Lecture[], question: string): Promise<Answer> {
  return askJson<Answer>({
    system:
      `You answer a student's question about their course ${c.code} (${c.title}) using only the lecture notes given. ` +
      "If the notes don't cover it, set covered to false and say so in one sentence; don't answer from general knowledge. " +
      "Otherwise answer clearly and briefly, as a good teaching assistant would, and list in sources the ref attribute of every lecture you used. " +
      `Answer in ${c.language}. Formulas in LaTeX with $...$; Markdown lists are fine.`,
    context: lectures.map((l) => notesBlock(l.ref, l.markdown)),
    prompt: question,
    schema: obj({ answer: str, sources: strs, covered: { type: "boolean" } }),
    effort: "medium",
    maxTokens: 4000,
  });
}

// ------------------------------------------------------------------ oral exam (from Interrogami)

export interface OralQuestion { q: string; points: string[]; ref: string }
export interface OralMark { score: number; comment: string; tip: string; missing: string[]; followup: string | null }

const PROF: Record<"it" | "en", string> = {
  en: `You are "the Professor", a theatrical old-school Italian university professor who examines in English with Italian seasoning ("Allora...", "Guarda..."). Dry, affectionately sarcastic, never mean.`,
  it: `Sei "il Professore", un professore universitario italiano di vecchia scuola, teatrale, che interroga in italiano. Asciutto, affettuosamente sarcastico, mai cattivo.`,
};

export const oralLang = (language: string): "it" | "en" => (/ital/i.test(language) ? "it" : "en");

/** Open questions with the key points a full answer must cover (kept from the student). */
export async function oralQuestions(c: CourseInfo, lectures: Lecture[], count = 5): Promise<OralQuestion[]> {
  const out = await askJson<{ questions: OralQuestion[] }>({
    system:
      `You prepare an oral exam for the university course ${c.code} (${c.title}), as a professor would ask it. ` +
      `Write ${count} open questions answerable from the lecture notes given, from broad ("explain…", "why…", "compare…") to specific. ` +
      "For each, list 3–5 short key points a complete answer must cover (the student never sees them), and `ref`: the lecture ref attribute plus the section. " +
      `Write in ${oralLang(c.language) === "it" ? "Italian" : "English"}, plain text a voice can read aloud: no LaTeX, say formulas in words.`,
    context: lectures.map((l) => notesBlock(l.ref, l.markdown)),
    prompt: `Write the ${count} questions.`,
    schema: obj({ questions: { type: "array", items: obj({ q: str, points: strs, ref: str }) } }),
    effort: "medium",
  });
  return out.questions.slice(0, count);
}

/** Marks one oral answer; a thin first answer gets one probing follow-up. */
export async function markOral(q: OralQuestion, asked: string, answer: string, lang: "it" | "en", isFollowup: boolean): Promise<OralMark> {
  const r = await askJson<{ score: number; comment: string; tip: string; missing: string[]; ask_followup: boolean; followup: string }>({
    system:
      `${PROF[lang]}\n` +
      "You mark oral exam answers STRICTLY against the hidden key points. Score 0–100 = proportion and depth of key points covered, accuracy, clarity. Empty or off-topic answers score under 20. " +
      "The answer may have been spoken and transcribed: ignore filler words and small transcription slips. " +
      "comment: at most 15 words, witty, in character, matching the score. tip: one concrete way to improve. missing: the key points not covered, rephrased briefly. " +
      (isFollowup
        ? "This is already a follow-up: ask_followup false, followup empty."
        : "If the score is under 55 or the answer is very short, set ask_followup true and write ONE probing follow-up question that targets the missing points without revealing them; otherwise followup empty.") +
      ` Write in ${lang === "it" ? "Italian" : "English"}.`,
    context: [{ type: "text", text: `<question>${asked}</question>\n<key_points>${JSON.stringify(q.points)}</key_points>` }],
    prompt: `<student_answer>${answer}</student_answer>`,
    schema: obj({ score: { type: "integer" }, comment: str, tip: str, missing: strs, ask_followup: { type: "boolean" }, followup: str }),
    effort: "low",
    maxTokens: 3000,
  });
  const score = Math.max(0, Math.min(100, Math.round(r.score)));
  const followup = !isFollowup && r.followup && shouldFollowup(score, answer, r.ask_followup) ? r.followup : null;
  return { score, comment: r.comment, tip: r.tip, missing: r.missing, followup };
}

/** The final mark: each question's last score (a follow-up replaces the weak first answer). */
export function oralResult(finalScores: number[], anyFollowup: boolean): OralOutcome {
  return oralOutcome(finalScores, anyFollowup);
}
