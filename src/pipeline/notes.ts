// Step 3: Claude writes the lecture notes, following rules/CONTEXT_RULES.md,
// with the slides, the transcript and the light log of earlier lectures.

import Anthropic from "@anthropic-ai/sdk";
import { type LectureTag, tagString } from "./lecture.ts";
import { type ClaudeUsage } from "./cost.ts";

export interface Slides {
  name: string;
  data: Buffer;
}

export interface NotesInput {
  rules: string;
  courseCode: string;
  courseTitle: string;
  /** Language the notes are written in, e.g. "English". */
  language: string;
  tag: LectureTag;
  transcript: string;
  slides: Slides[];
  /** Light log of the lectures before this one, or null for the first lecture. */
  priorLog: string | null;
  /** Check failures from the previous attempt, to fix on this one. */
  fixProblems?: string[];
}

export interface NotesResult {
  markdown: string;
  usage: ClaudeUsage;
  model: string;
  stopReason: string | null;
  /** Text the model wrote before the header line, removed. */
  trimmedPreamble: boolean;
}

export const DEFAULT_MODEL = "claude-opus-5-5";

export function buildUserText(i: NotesInput): string {
  const parts = [
    `CONTEXT ${tagString(i.tag)}`,
    "",
    `Course name: ${i.courseTitle}`,
    `CourseName for the filename and template: ${i.courseCode}`,
    `Write the notes in ${i.language}. Keep the six section headings exactly in English as the rules give them, and line 1 and the completion line exactly as the rules give them.`,
    "",
    i.slides.length
      ? `The attached PDF document(s) are the slide deck(s) for this lecture, in this order: ${i.slides.map((s) => s.name).join(", ")}. Use these file names when you list decks and slide ranges.`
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
    "Reply with the complete Markdown file and nothing else: no preamble, no code fence around it. Line 1 is the header line.",
  ];
  if (i.fixProblems?.length) {
    parts.push(
      "",
      "A previous attempt at this file failed these automatic checks. Write the whole file again and make sure none of them happen:",
      ...i.fixProblems.map((p) => `- ${p}`),
    );
  }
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

export async function writeNotes(
  client: Anthropic,
  i: NotesInput,
  opts: { model?: string; effort?: "low" | "medium" | "high" | "xhigh" | "max" } = {},
): Promise<NotesResult> {
  const model = opts.model ?? DEFAULT_MODEL;
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...i.slides.map(
      (s): Anthropic.Beta.BetaContentBlockParam => ({
        type: "document",
        title: s.name,
        source: { type: "base64", media_type: "application/pdf", data: s.data.toString("base64") },
      }),
    ),
    { type: "text", text: buildUserText(i) },
  ];

  const stream = client.beta.messages.stream({
    model,
    max_tokens: 64000,
    // A declined request is re-run on Anthropic's recommended fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "medium" },
    system: i.rules,
    messages: [{ role: "user", content }],
  } as Anthropic.Beta.Messages.MessageCreateParamsStreaming);
  const message = await stream.finalMessage();

  if (message.stop_reason === "refusal") {
    throw new Error("Claude declined to write these notes (refusal). The lecture is marked for review.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new Error("The notes hit the output limit and were cut off.");
  }
  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const { markdown, trimmed } = cleanOutput(text);
  return {
    markdown,
    usage: message.usage,
    model: message.model,
    stopReason: message.stop_reason,
    trimmedPreamble: trimmed,
  };
}
