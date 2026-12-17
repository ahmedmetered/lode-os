// One Claude request that must come back as JSON matching a schema. Used by every study tool.
// The course notes go first and are cached, so asking about the same course again is cheaper.

import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_PRICES, claudeCostUsd } from "../pipeline/cost.ts";

export const STUDY_MODEL = process.env.LODE_MODEL ?? "claude-opus-5-5";

export type Block = Anthropic.Beta.Messages.BetaContentBlockParam;

let client: Anthropic | null = null;
/** Tests can swap the client. */
export function setClient(c: Anthropic | null) {
  client = c;
}
function anthropic(): Anthropic {
  if (client) return client;
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set (put it in .env).");
  return (client = new Anthropic());
}

/** Running total of what the study tools spent in this process, in USD. */
export const spent = { usd: 0 };

export async function askJson<T>(opts: {
  system: string;
  context: Block[];
  prompt: string;
  schema: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<T> {
  const context = opts.context.map((b, i) => (i === opts.context.length - 1 ? { ...b, cache_control: { type: "ephemeral" as const } } : b));
  const response = await anthropic().beta.messages.create({
    model: STUDY_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    // A declined request is re-run on Anthropic's recommended fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: opts.system,
    output_config: { effort: opts.effort ?? "medium", format: { type: "json_schema", schema: opts.schema } },
    messages: [{ role: "user", content: [...context, { type: "text", text: opts.prompt }] as Block[] }],
  } as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming);
  const model = CLAUDE_PRICES[response.model] ? response.model : STUDY_MODEL;
  if (CLAUDE_PRICES[model]) spent.usd += claudeCostUsd(model, response.usage);
  if (response.stop_reason === "refusal") throw new Error("Claude declined this request.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Claude's reply wasn't valid JSON (stop reason: ${response.stop_reason}).`);
  }
}

/** Notes as a text block, labelled so Claude can cite where each answer is. */
export const notesBlock = (ref: string, markdown: string): Block => ({ type: "text", text: `<lecture ref="${ref}">\n${markdown}\n</lecture>` });
