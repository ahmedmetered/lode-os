// What transcription costs. Notes and study tasks are done by your own agent, so they
// cost nothing here. List price fetched 16 Dec 2026 (assemblyai.com/pricing).

/** AssemblyAI STT-3.7 $0.21/h + speaker labels $0.02/h. */
export const SPEECH_USD_PER_HOUR = 0.21 + 0.02;

export const speechCostUsd = (seconds: number) => (seconds / 3600) * SPEECH_USD_PER_HOUR;
