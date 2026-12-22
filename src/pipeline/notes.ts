// Step 3: the request your agent writes the notes from (rules/CONTEXT_RULES.md, the
// slides, the transcript and the light log of earlier lectures), and the cleanup of its reply.

import { type LectureTag, tagString } from "./lecture.ts";

export interface NotesInput {
  rules: string;
  courseCode: string;
  courseTitle: string;
  /** Language the notes are written in, e.g. "English". */
  language: string;
  tag: LectureTag;
  transcript: string;
  /** File names of the slide decks, in the request's slides/ folder. */
  slides: string[];
  /** Light log of the lectures before this one, or null for the first lecture. */
  priorLog: string | null;
}

export function buildUserText(i: NotesInput): string {
  const parts = [
    `CONTEXT ${tagString(i.tag)}`,
    "",
    `Course name: ${i.courseTitle}`,
    `CourseName for the filename and template: ${i.courseCode}`,
    `Write the notes in ${i.language}. Keep the six section headings exactly in English as the rules give them, and line 1 and the completion line exactly as the rules give them.`,
    "",
    i.slides.length
      ? `The slide deck(s) for this lecture are the PDF files in the slides/ folder next to this file, in this order: ${i.slides.join(", ")}. Read them all, and use these file names when you list decks and slide ranges.`
      : "No slides were uploaded for this lecture. Write `None.` where the template asks for decks, and work from the transcript alone.",
    "",
    i.priorLog
      ? `<prior_context>\nThis is the course's non-scientific context log for the earlier lectures (the CourseName_non_scientific_context.md the rules mention):\n\n${i.priorLog}\n</prior_context>`
      : "This is the first lecture of the course: there is no prior context log.",
    "",
    "<transcript>",
    "Automatic transcript of the lecture recording, one line or paragraph per segment with its time (mm:ss or hh:mm:ss). When speaker labels appear they are automatic: the professor is usually the speaker who talks most. Expect speech-to-text errors on technical terms; correct them from the slides as the rules ask.",
    "",
    i.transcript,
    "</transcript>",
    "",
    "Write the complete Markdown file and nothing else: no preamble, no code fence around it. Line 1 is the header line. Save it as notes.md in this folder.",
  ];
  return parts.join("\n");
}

/** Drop anything before line 1 and a fence wrapped around the whole document. */
export function cleanOutput(text: string): { markdown: string; trimmed: boolean } {
  let t = text.replace(/\r\n?/g, "\n").trim();
  let trimmed = false;
  const fence = /^```(?:markdown|md)?\n([\s\S]*?)\n```$/.exec(t);
  if (fence) {
    t = fence[1].trim();
    trimmed = true;
  }
  const at = t.search(/^# === week#/m);
  if (at > 0) {
    t = t.slice(at);
    trimmed = true;
  }
  return { markdown: t + "\n", trimmed };
}

/** The extra rules when the notes come from the slides alone. */
export const NO_RECORDING = [
  "There is no recording and no transcript of this lecture: write the notes from the slides alone.",
  "- Explain what the slides show: definitions, equations, derivations, figures, worked examples, in slide order with slide numbers. Fill in the steps a student needs to follow them, and mark every explanation that isn't on the slides with \"(not on the slides)\".",
  "- Never write what the professor said, stressed or announced: nobody recorded it. No \"Spoken-Only Insights\".",
  "- Section 3 starts with: Written from the slides only; there was no recording.",
  "- Sections 4 and 5 hold only what the slides themselves say about logistics, the exam or projects; otherwise write `None discussed.`",
].join("\n");
