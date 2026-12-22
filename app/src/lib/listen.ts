// Runs the transcriber (src/transcribe/worker.ts) from a page, and keeps what it has done in this
// browser, so a closed tab or a crash loses at most half a minute. Shared by the add-a-lecture form.
import type { Say } from "../transcribe/worker.ts";

const PREFIX = "lode-listen:", KEEP_DAYS = 14;
export type Lang = "it" | "en";
export interface Kept { text: string; at: number; total: number; done: boolean; saved: number }
export type ListenError = "gpu" | "audio" | "model" | "failed";

export const clock = (s: number) => {
  const n = Math.max(0, Math.floor(s)), h = Math.floor(n / 3600), p = (x: number) => String(x).padStart(2, "0");
  return h ? `${h}:${p(Math.floor((n % 3600) / 60))}:${p(n % 60)}` : `${Math.floor(n / 60)}:${p(n % 60)}`;
};

export const keyOf = (f: { name: string; size: number; lastModified: number }, lang: Lang) => `${PREFIX}${lang}:${f.size}:${f.lastModified}:${f.name}`;

export function kept(key: string): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(key) ?? "null") as Kept | null;
    return k && typeof k.text === "string" && Number.isFinite(k.at) ? k : null;
  } catch { return null; }
}
const keep = (key: string, k: Kept) => { try { localStorage.setItem(key, JSON.stringify(k)); } catch { /* full or blocked: it only can't be resumed */ } };
export const forget = (key: string) => { try { localStorage.removeItem(key); } catch { /* blocked */ } };
/** Drops transcripts nobody came back for; all of them when the student has signed out. */
export function forgetOld(all = false) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && (all || (kept(k)?.saved ?? 0) < Date.now() - KEEP_DAYS * 86_400_000)) localStorage.removeItem(k);
  } catch { /* blocked */ }
}

/** `null` when it can run here. */
export function cannotListen(): "gpu" | "phone" | null {
  if (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) return "phone";
  return "gpu" in navigator ? null : "gpu";
}

/** Resolves with the transcript; rejects with a ListenError code, or "stopped". */
export function listen(file: File, language: Lang, on: { model(done: number): void; text(at: number, total: number): void }, signal: AbortSignal): Promise<string> {
  const key = keyOf(file, language), before = kept(key);
  if (before?.done) return Promise.resolve(before.text);
  const state: Kept = before ?? { text: "", at: 0, total: 0, done: false, saved: 0 };
  return new Promise((resolve, reject) => {
    const worker = new Worker("/transcribe/worker.js", { type: "module" });
    const awake = (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").catch(() => null);
    const end = (f: () => void) => { worker.terminate(); void awake?.then((l) => l?.release()).catch(() => {}); signal.removeEventListener("abort", stop); f(); };
    const stop = () => end(() => reject(new Error("stopped")));
    signal.addEventListener("abort", stop);
    if (signal.aborted) return stop();
    worker.onerror = () => end(() => reject(new Error("failed")));
    worker.onmessage = ({ data: m }: MessageEvent<Say>) => {
      if (m.type === "model") on.model(m.done);
      else if (m.type === "text") {
        if (m.line) state.text += (state.text ? "\n" : "") + m.line;
        Object.assign(state, { at: m.at, total: m.total, saved: Date.now() });
        keep(key, state);
        on.text(m.at, m.total);
      } else if (m.type === "done") {
        Object.assign(state, { done: true, saved: Date.now() });
        keep(key, state);
        end(() => resolve(state.text));
      } else end(() => reject(new Error(m.code)));
    };
    worker.postMessage({ file, language, from: state.at });
  });
}
