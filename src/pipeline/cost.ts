// What each lecture really cost, from the API's token counts and list prices.
// List prices fetched 16 Dec 2026 (platform.claude.com pricing, assemblyai.com/pricing).

/** USD per million tokens. */
export const CLAUDE_PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

/** AssemblyAI STT-3.7 $0.21/h + speaker labels $0.02/h. */
export const SPEECH_USD_PER_HOUR = 0.21 + 0.02;

export interface ClaudeUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export function claudeCostUsd(model: string, u: ClaudeUsage): number {
  const p = CLAUDE_PRICES[model];
  if (!p) throw new Error(`No price for model ${model}; add it to CLAUDE_PRICES`);
  return (
    (u.input_tokens * p.input +
      u.output_tokens * p.output +
      (u.cache_read_input_tokens ?? 0) * p.cacheRead +
      (u.cache_creation_input_tokens ?? 0) * p.cacheWrite) /
    1_000_000
  );
}

export const speechCostUsd = (seconds: number) => (seconds / 3600) * SPEECH_USD_PER_HOUR;

