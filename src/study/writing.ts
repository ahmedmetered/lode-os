// Research and writing help: a cited literature brief from OpenAlex, feedback on a draft,
// and an outline for a report or presentation built from the notes and sources.
// The approach follows permissively licensed projects: STORM (MIT) for asking from several
// angles, PaperQA (Apache-2.0) for citing only what was retrieved.

import { askJson, notesBlock, type Block } from "./claude.ts";
import type { Lecture } from "./course.ts";
import { searchWorks, type Source } from "./openalex.ts";
import { cleanCites, type Brief, type Review } from "./research.ts";

const str = { type: "string" };
const strs = { type: "array", items: str };
const cited = { type: "array", items: { type: "integer" } };
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (properties: Record<string, unknown>) => ({ type: "array", items: obj(properties) });

export type WorkKind = "report" | "thesis" | "paper" | "presentation";

const sourcesText = (sources: Source[], abstractChars = 2500) =>
  sources.map((s) => `<source n="${s.n}">\n${s.title}\n${s.authors} (${s.year ?? "n.d."}) ${s.venue}\nCited by ${s.cited_by}\n${s.abstract.slice(0, abstractChars)}\n</source>`).join("\n");

/** Finds papers on the question and writes a brief from them, citing only those papers. */
export async function researchBrief(question: string, o: { kind?: WorkKind; language?: string; log?: (s: string) => void } = {}): Promise<{ sources: Source[]; brief: Brief }> {
  const kind = o.kind ?? "report";
  const log = o.log ?? (() => {});
  // 1. Ask the question from several angles, as searches for the literature.
  const plan = await askJson<{ queries: string[]; from_year: number | null }>({
    system:
      "You plan a literature search in a scholarly index (titles and abstracts, mostly English). " +
      "Think of the perspectives a researcher, a practitioner and a critic would bring to the question, then write 3–4 short keyword searches (3–7 words each, in English, the field's own terms) that together cover it. " +
      "from_year: a first publication year if the topic moves fast and older work would mislead, else null.",
    context: [{ type: "text", text: `<question>${question}</question>` }],
    prompt: "Plan the searches.",
    schema: obj({ queries: strs, from_year: { type: ["integer", "null"] } }),
    effort: "low",
    maxTokens: 2000,
  });
  log(`Searching OpenAlex: ${plan.queries.join(" · ")}`);
  // 2. Search, keep the first 20 distinct works with abstracts.
  const found = (await searchWorks(plan.queries, 8, plan.from_year ?? undefined)).slice(0, 20);
  if (found.length < 3) throw new Error("OpenAlex found fewer than 3 papers with abstracts. Try a broader question.");
  const sources: Source[] = found.map((s, i) => ({ ...s, n: i + 1 }));
  log(`Reading ${sources.length} abstracts…`);
  // 3. Read them and write the brief, citing only what was retrieved.
  const what = kind === "thesis" ? "a thesis" : kind === "paper" ? "a paper" : kind === "presentation" ? "a presentation" : "a report or project";
  const brief = await askJson<Brief>({
    system:
      `You help a university student start ${what}. ` +
      "You have only the numbered sources given (title, authors, year, venue, abstract). Use nothing else: no outside facts, no sources that are not listed. " +
      "Cite with [n] after each claim, using the source numbers. If the sources don't cover part of the question, say so plainly instead of filling the gap. " +
      "Abstracts are summaries: phrase findings as the authors report them, not as settled fact, and note when a source is old, a preprint or a single study. " +
      "summary: what is known, 4–6 sentences. themes: 3–5 strands of the literature. debates: where findings or approaches disagree. gaps: what the sources leave open. " +
      "questions: 3–5 research questions the student could realistically investigate. outline: a structure for the student's work with the points each section would make. " +
      `reading: the 5 sources to read first and why. Write in ${o.language ?? "English"}; keep paper titles as they are.`,
    context: [{ type: "text", text: sourcesText(sources) }],
    prompt: `<question>${question}</question>`,
    schema: obj({
      summary: str,
      themes: list({ title: str, text: str, cites: cited }),
      debates: list({ text: str, cites: cited }),
      gaps: list({ text: str, cites: cited }),
      questions: strs,
      outline: list({ heading: str, points: strs }),
      reading: list({ n: { type: "integer" }, why: str }),
    }),
    effort: "medium",
    maxTokens: 12000,
  });
  return { sources, brief: cleanCites(brief, sources.length) };
}

// A checklist in our own words, after the principles taught in "Writing in the Sciences".
const WRITING_CHECKLIST = `Check, in order of impact:
1. Structure: does each paragraph make one point, stated in its first sentence? Does the section do the job its kind of section should (an introduction moves from known to unknown to "what we did"; methods let someone repeat the work; results report without interpreting; a discussion interprets, admits limits and says what it means)?
2. Claims and evidence: every factual claim that is not common knowledge in the field, every number and every "studies show" needs a source or the student's own data. Vague quantities ("significant", "much better") need a figure.
3. Clarity: cut clutter (empty openers, "it is important to note that", doubled words), turn nominalisations back into verbs ("performed an analysis of" → "analysed"), prefer the active voice when the actor matters, put the subject and verb close together and early, keep one term for one thing, define acronyms once.
4. Flow: old information before new, so each sentence links to the last; transitions that state the logic (because, however, therefore) rather than decorate.
Never invent data, results or sources. Keep the student's meaning and voice; edits make the same claim more clearly.`;

/** Feedback on a piece of the student's own writing; with sources, it suggests which could back a claim. */
export async function reviewWriting(draft: string, o: { title?: string; sources?: Source[] } = {}): Promise<Review> {
  const sources = o.sources ?? [];
  const review = await askJson<Review>({
    system:
      "You are a demanding, kind writing tutor for university students. You review a section of the student's own draft. " +
      `${WRITING_CHECKLIST}\n` +
      "overall: 2–3 sentences on the state of the text. strengths: what to keep. issues: the 3–6 most important problems with where they are (quote a few words), what is wrong and how to fix it. " +
      "needs_source: sentences that make claims needing a citation" + (sources.length ? ", with the numbers of listed sources that could support them (only if they clearly do), else an empty list" : ", with an empty could_cite") + ". " +
      "edits: up to 6 of the student's own sentences rewritten tighter, each with why. Answer in the language the draft is written in.",
    context: [{ type: "text", text: (sources.length ? `<sources>\n${sources.map((s) => `[${s.n}] ${s.title} (${s.authors}, ${s.year ?? "n.d."})`).join("\n")}\n</sources>\n` : "") + `<draft title="${(o.title ?? "").replace(/"/g, "'")}">\n${draft}\n</draft>` }],
    prompt: "Review the draft.",
    schema: obj({
      overall: str,
      strengths: strs,
      issues: list({ where: str, problem: str, fix: str }),
      needs_source: list({ quote: str, why: str, could_cite: cited }),
      edits: list({ before: str, after: str, why: str }),
    }),
    effort: "medium",
    maxTokens: 10000,
  });
  review.needs_source = review.needs_source.map((x) => ({ ...x, could_cite: x.could_cite.filter((n) => n >= 1 && n <= sources.length) }));
  return review;
}

export interface OutlineSection { heading: string; goal: string; points: string[]; words: number }

/** Plans a report (by words) or a presentation (by slides) from the assignment, notes and sources. */
export async function outline(o: {
  kind: "report" | "presentation"; title: string; assignment?: string; size?: number; language?: string;
  lectures?: Lecture[]; sources?: Source[];
}): Promise<OutlineSection[]> {
  const size = o.size ?? (o.kind === "presentation" ? 10 : 2500);
  const context: Block[] = [
    ...(o.lectures ?? []).map((l) => notesBlock(l.ref, l.markdown)),
    ...(o.sources?.length ? [{ type: "text" as const, text: sourcesText(o.sources, 500) }] : []),
  ];
  if (!context.length) context.push({ type: "text", text: "(No notes or sources given.)" });
  const out = await askJson<{ sections: OutlineSection[] }>({
    system:
      (o.kind === "presentation"
        ? `You plan a university student's presentation of about ${size} slides: plan the content slides only, ending with a conclusion slide. ` +
          "For each slide: a short slide title (heading), its one purpose (goal), and the 2–4 things it should show (points). words = 0. "
        : `You plan a university student's report of about ${size} words. Give the sections a report of this kind needs (for example introduction, background, method, results or analysis, discussion, conclusion, as the assignment requires). ` +
          "For each: heading, its purpose in one sentence (goal), 3–5 points it should cover, and words (its share of the total length). ") +
      "Base the plan on the assignment and on the material given; where the material is thin for a part, say so in that part's goal. " +
      "When a point rests on the material, cite it: (lecture ref) for notes, [n] for sources. " +
      `Write in ${o.language ?? "English"}.`,
    context,
    prompt: `<title>${o.title}</title>\n<assignment>${o.assignment || "(no brief given)"}</assignment>`,
    schema: obj({ sections: list({ heading: str, goal: str, points: strs, words: { type: "integer" } }) }),
    effort: "medium",
    maxTokens: 6000,
  });
  return out.sections;
}

// ------------------------------------------------------------------ Markdown output

const cites = (ns: number[]) => (ns.length ? ` [${ns.join(", ")}]` : "");

export function briefMarkdown(question: string, sources: Source[], b: Brief): string {
  const out = [`# ${question}`, "", "## Summary", "", b.summary, "", "## Themes", ""];
  for (const t of b.themes) out.push(`### ${t.title}`, "", t.text + cites(t.cites), "");
  out.push("## Debates", "", ...b.debates.map((d) => `- ${d.text}${cites(d.cites)}`), "", "## Gaps", "", ...b.gaps.map((g) => `- ${g.text}${cites(g.cites)}`), "");
  out.push("## Research questions", "", ...b.questions.map((q) => `- ${q}`), "", "## Suggested outline", "");
  for (const o of b.outline) out.push(`**${o.heading}**`, ...o.points.map((p) => `- ${p}`), "");
  out.push("## Read first", "");
  for (const r of b.reading) {
    const s = sources[r.n - 1];
    if (s) out.push(`- [${r.n}] ${s.title}: ${r.why}`);
  }
  out.push("", "## Sources", "", ...sources.map((s) => `${s.n}. ${s.authors} (${s.year ?? "n.d."}). ${s.title}.${s.venue ? ` ${s.venue}.` : ""}${s.url ? ` ${s.url}` : ""}`), "");
  return out.join("\n");
}

export function reviewMarkdown(r: Review, sources: Source[] = []): string {
  const out = ["# Writing feedback", "", r.overall, "", "## Keep", "", ...r.strengths.map((s) => `- ${s}`), "", "## Fix", ""];
  for (const i of r.issues) out.push(`- **${i.where}**: ${i.problem}\n  - Fix: ${i.fix}`);
  out.push("", "## Needs a source", "");
  for (const n of r.needs_source) {
    const could = n.could_cite.map((k) => `[${k}] ${sources[k - 1]?.title ?? ""}`).join("; ");
    out.push(`- "${n.quote}": ${n.why}${could ? `\n  - Could cite: ${could}` : ""}`);
  }
  out.push("", "## Tighter sentences", "");
  for (const e of r.edits) out.push(`- Before: ${e.before}\n  - After: ${e.after}\n  - Why: ${e.why}`);
  return out.join("\n") + "\n";
}

export function outlineMarkdown(title: string, kind: "report" | "presentation", sections: OutlineSection[]): string {
  const out = [`# ${title}`, ""];
  sections.forEach((s, i) => {
    out.push(`## ${kind === "presentation" ? `Slide ${i + 1}: ` : ""}${s.heading}${kind === "report" && s.words ? ` (~${s.words} words)` : ""}`, "", `_${s.goal}_`, "", ...s.points.map((p) => `- ${p}`), "");
  });
  return out.join("\n");
}
