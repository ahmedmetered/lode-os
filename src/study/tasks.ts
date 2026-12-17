// The AI study tools, as tasks for your own agent. Each command writes one Markdown task
// file: what to do, which files to read, the rules to follow and where to save the result.
// lode-os never calls an AI model itself.

import type { Lecture } from "./course.ts";
import { PASS_SCORE } from "./grading.ts";

export interface CourseInfo { code: string; title: string; language: string }

const files = (ls: Lecture[]) => ls.map((l) => `- \`${l.path}\` (${l.ref}: ${l.title})`).join("\n");

/** How a 0–100 score becomes an Italian grade. The same rules as src/study/grading.ts. */
export const GRADING = `**Grading** (Italian 18–30 scale):
- Score each answer 0–100. Below ${PASS_SCORE} is a fail; ${PASS_SCORE} is a bare pass; 100 is complete, correct and precise.
- A passing score becomes a grade with grade = round(18 + (score − 60) × 0.3). So 60 → 18, 80 → 24, 100 → 30.
- Written answer: "30 e lode" needs a score of 95 or more and a grade of 30.
- Oral exam: average the final score of each question. "30 e lode" needs an average of 95 or more and no follow-up questions.
- \`npm run lode -- grade <score>…\` does this arithmetic for you.`;

const header = (title: string, intro: string) => `# Task: ${title}\n\n${intro}\n\nThis task was written by lode-os for your AI agent. Agent: do it as described, using only the files named here unless it says otherwise.\n`;

// ------------------------------------------------------------------ practice

export function practiceTask(c: CourseInfo, lectures: Lecture[], o: { count: number; pastPapers: string[]; out: string }): string {
  return `${header(`practice questions for ${c.code} — ${c.title}`, `Write ${o.count} exam practice questions with model answers.`)}
## Read

${files(lectures)}
${o.pastPapers.length ? `\nPast exam papers (match their style, length and difficulty):\n${o.pastPapers.map((p) => `- \`${p}\``).join("\n")}\n` : ""}
## Rules

- Use only the lecture notes above.
- Prefer questions that test understanding (explain, derive, compare, compute) over recall of a single word.
- For each question, write a model answer a professor would accept for full marks, and a reference: the lecture ref plus the slide or section where the answer is (for example "${lectures[0]?.ref ?? "SIG W3 L1"} · Slide 12").
- Write in ${c.language}. Keep formulas in LaTeX with $...$.

## Save

Save the questions to \`${o.out}\` in this format:

\`\`\`markdown
# ${c.code} practice

## 1. <question>

<details><summary>Model answer (<reference>)</summary>

<answer>

</details>
\`\`\`

## Then, if the student wants a quiz

Ask the questions one at a time in the chat, without showing the model answers. Mark each answer against its model answer like a fair but demanding professor: give the score, the grade, and 2–4 sentences on what was right, what was missing and where to look.

${GRADING}
`;
}

// ------------------------------------------------------------------ ask

export function askTask(c: CourseInfo, question: string, relevant: Lecture[], all: Lecture[]): string {
  const others = all.filter((l) => !relevant.includes(l));
  return `${header(`answer a question about ${c.code} — ${c.title}`, `The student asks:\n\n> ${question.replace(/\n/g, "\n> ")}`)}
## Read

These lectures mention the question's words most, so start with them:

${files(relevant)}
${others.length ? `\nThe other lectures, if those don't cover it:\n\n${files(others)}\n` : ""}
## Rules

- Answer using only the lecture notes. Don't answer from general knowledge.
- If the notes don't cover the question, say so in one sentence.
- Otherwise answer clearly and briefly, as a good teaching assistant would. End with the refs of every lecture you used (for example "Sources: ${relevant[0]?.ref ?? "SIG W3 L1"}").
- Answer in ${c.language}, in the chat. Formulas in LaTeX with $...$.
`;
}

// ------------------------------------------------------------------ oral exam (from Interrogami)

const PROF: Record<"it" | "en", string> = {
  en: `You are "the Professor", a theatrical old-school Italian university professor who examines in English with Italian seasoning ("Allora...", "Guarda..."). Dry, affectionately sarcastic, never mean.`,
  it: `Sei "il Professore", un professore universitario italiano di vecchia scuola, teatrale, che interroga in italiano. Asciutto, affettuosamente sarcastico, mai cattivo.`,
};

export const oralLang = (language: string): "it" | "en" => (/ital/i.test(language) ? "it" : "en");

export function oralTask(c: CourseInfo, lectures: Lecture[], o: { count: number; out: string }): string {
  const lang = oralLang(c.language);
  return `${header(`oral exam for ${c.code} — ${c.title}`, "Run an oral exam with the student in the chat.")}
## Read

${files(lectures)}

## Prepare (don't show the student)

Write ${o.count} open questions answerable from these notes, from broad ("explain…", "why…", "compare…") to specific. For each one, keep a hidden list of 3–5 key points a complete answer must cover, and the lecture ref it comes from.

## Run the exam

Play this character: ${PROF[lang]}

Speak ${lang === "it" ? "Italian" : "English"} throughout.

Ask one question at a time and wait for the answer. For each answer:

1. Mark it strictly against the hidden key points. The score (0–100) reflects how many key points are covered and how deeply, plus accuracy and clarity. An empty or off-topic answer scores under 20.
2. If the student typed or dictated the answer, ignore filler words and small transcription slips.
3. Reply in character with a comment of at most 15 words, then one concrete tip.
4. If the score is under 55 or the answer is very short, ask ONE probing follow-up question about the missing points, without revealing them. Mark the follow-up the same way: its score replaces the first one. A follow-up never gets a follow-up.

At the end, give each question's final score, which key points were missed, the average and the grade.

${GRADING}

## Save

When the exam is over, save the questions, answers, scores and final grade to \`${o.out}\`.
`;
}

// ------------------------------------------------------------------ research (STORM's angles, PaperQA's citation rule)

export type WorkKind = "report" | "thesis" | "paper" | "presentation";

export function researchTask(question: string, o: { kind: WorkKind; language: string; out: string }): string {
  const sources = o.out.replace(/\.md$/, "") + ".sources.json";
  const what = o.kind === "thesis" ? "a thesis" : o.kind === "paper" ? "a paper" : o.kind === "presentation" ? "a presentation" : "a report or project";
  return `${header("research brief", `Help a university student start ${what} on this question:\n\n> ${question.replace(/\n/g, "\n> ")}`)}
## 1. Plan the searches

Think of the perspectives a researcher, a practitioner and a critic would bring to the question. Then write 3–4 short keyword searches (3–7 words each, in English, using the field's own terms) that together cover it. If the topic moves fast and older work would mislead, also pick a first publication year.

## 2. Find the papers

Run the searches on OpenAlex with lode-os:

\`\`\`sh
npm run lode -- sources "first search" "second search" "third search" --out ${sources} [--from-year 2018]
\`\`\`

This saves up to 20 papers, numbered, with their abstracts. Read that file.

## 3. Write the brief

- Use only the numbered sources: no outside facts, and no sources that aren't listed.
- Cite with [n] after each claim. If the sources don't cover part of the question, say so plainly instead of filling the gap.
- Abstracts are summaries. Report findings as the authors do, not as settled fact, and say when a source is old, a preprint or a single study.
- Write in ${o.language}, and keep paper titles as they are.

Save it to \`${o.out}\` with these sections:

- **Summary:** what is known, in 4–6 sentences.
- **Themes:** 3–5 strands of the literature.
- **Debates:** where findings or approaches disagree.
- **Gaps:** what the sources leave open.
- **Research questions:** 3–5 the student could realistically investigate.
- **Suggested outline:** a structure for the student's work, with the points each section would make.
- **Read first:** the 5 sources to read first, and why.
- **Sources:** the numbered list.

## 4. Check the citations

\`\`\`sh
npm run lode -- cites ${o.out} --sources ${sources}
\`\`\`

This removes any [n] that points to a paper that wasn't retrieved.
`;
}

// ------------------------------------------------------------------ writing review

// A checklist in our own words, after the principles taught in "Writing in the Sciences".
const WRITING_CHECKLIST = `Check, in order of impact:

1. **Structure:** does each paragraph make one point, stated in its first sentence? Does the section do the job its kind of section should? An introduction moves from known to unknown to "what we did"; methods let someone repeat the work; results report without interpreting; a discussion interprets, admits limits and says what it means.
2. **Claims and evidence:** every factual claim that isn't common knowledge in the field, every number and every "studies show" needs a source or the student's own data. Vague quantities ("significant", "much better") need a figure.
3. **Clarity:** cut clutter (empty openers, "it is important to note that", doubled words). Turn nominalisations back into verbs ("performed an analysis of" → "analysed"). Prefer the active voice when the actor matters. Put the subject and verb close together and early. Keep one term for one thing, and define acronyms once.
4. **Flow:** old information before new, so each sentence links to the last. Use transitions that state the logic (because, however, therefore), not ones that decorate.

Never invent data, results or sources. Keep the student's meaning and voice: edits make the same claim more clearly.`;

export function reviewTask(draft: string, o: { sources?: string; out: string }): string {
  return `${header("writing feedback", "Review a piece of the student's own writing, as a demanding but kind writing tutor.")}
## Read

- The draft: \`${draft}\`${o.sources ? `\n- Sources the student may cite (numbered): \`${o.sources}\`` : ""}

## Rules

${WRITING_CHECKLIST}

## Save

Save the feedback to \`${o.out}\`, in the language the draft is written in, with these sections:

- **Overall:** 2–3 sentences on the state of the text.
- **Keep:** what works.
- **Fix:** the 3–6 most important problems. For each, say where it is (quote a few words), what is wrong and how to fix it.
- **Needs a source:** sentences that make claims needing a citation${o.sources ? ", with the numbers of the listed sources that could support them, only where a source clearly does" : ""}.
- **Tighter sentences:** up to 6 of the student's own sentences rewritten, each with the reason.
`;
}

// ------------------------------------------------------------------ outline

export function outlineTask(o: {
  kind: "report" | "presentation"; title: string; assignment?: string; size: number; language: string;
  lectures: Lecture[]; sources?: string; out: string;
}): string {
  return `${header(`outline for "${o.title}"`, o.kind === "presentation"
    ? `Plan a university student's presentation of about ${o.size} slides.`
    : `Plan a university student's report of about ${o.size} words.`)}
## The assignment

${o.assignment ? `> ${o.assignment.replace(/\n/g, "\n> ")}` : "(No brief given.)"}

## Read

${o.lectures.length ? files(o.lectures) : "- (No course notes given.)"}${o.sources ? `\n- Sources (numbered): \`${o.sources}\`` : ""}

## Rules

${o.kind === "presentation"
    ? "- Plan the content slides only, ending with a conclusion slide. For each slide, give a short title, its one purpose, and the 2–4 things it should show."
    : "- Give the sections a report of this kind needs (for example introduction, background, method, results or analysis, discussion, conclusion, as the assignment requires). For each section, give its heading, its purpose in one sentence, 3–5 points it should cover, and its share of the word count."}
- Base the plan on the assignment and the material above. Where the material is thin for a part, say so in that part's purpose.
- When a point rests on the material, cite it: the lecture ref for notes, [n] for sources.
- Write in ${o.language}.

## Save

Save the outline to \`${o.out}\` as Markdown, with one \`##\` heading per ${o.kind === "presentation" ? "slide" : "section"}.
`;
}
