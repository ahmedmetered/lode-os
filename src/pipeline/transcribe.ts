// Step 2: speech to text with AssemblyAI (EU endpoint: audio and transcripts are
// processed in the EU). REST flow from AssemblyAI's docs: upload -> transcript -> poll.

import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export interface Utterance {
  speaker: string;
  text: string;
  /** milliseconds */
  start: number;
  end: number;
}

export interface Transcript {
  id: string;
  text: string;
  utterances: Utterance[] | null;
  language_code: string | null;
  /** seconds */
  audio_duration: number | null;
  speech_model_used?: string | null;
}

export interface TranscribeOptions {
  apiKey: string;
  /** Default https://api.eu.assemblyai.com */
  baseUrl?: string;
  /** "it", "en"… Omit to let AssemblyAI detect the language. */
  languageCode?: string;
  pollSeconds?: number;
  /** Give up after this long (default 90 minutes). */
  timeoutMinutes?: number;
  onStatus?: (status: string) => void;
}

const SPEECH_MODEL = "assemblyai-stt-3-7";

async function call<T>(url: string, init: RequestInit, apiKey: string): Promise<T> {
  const res = await fetch(url, { ...init, headers: { authorization: apiKey, ...init.headers } });
  const body = await res.text();
  if (!res.ok) throw new Error(`AssemblyAI ${init.method ?? "GET"} ${new URL(url).pathname} → ${res.status}: ${body.slice(0, 500)}`);
  return JSON.parse(body) as T;
}

export async function transcribe(audioFile: string, o: TranscribeOptions): Promise<Transcript> {
  const base = (o.baseUrl ?? "https://api.eu.assemblyai.com").replace(/\/$/, "");

  o.onStatus?.("uploading audio");
  const bytes = await readFile(audioFile);
  const { upload_url } = await call<{ upload_url: string }>(
    `${base}/v2/upload`,
    { method: "POST", headers: { "content-type": "application/octet-stream" }, body: bytes },
    o.apiKey,
  );

  const request: Record<string, unknown> = {
    audio_url: upload_url,
    speech_models: [SPEECH_MODEL],
    speaker_labels: true,
    punctuate: true,
    format_text: true,
  };
  if (o.languageCode) request.language_code = o.languageCode;
  else request.language_detection = true;

  const created = await call<{ id: string }>(
    `${base}/v2/transcript`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request) },
    o.apiKey,
  );

  const deadline = Date.now() + (o.timeoutMinutes ?? 90) * 60_000;
  let last = "";
  for (;;) {
    const t = await call<Transcript & { status: string; error?: string }>(
      `${base}/v2/transcript/${created.id}`,
      { method: "GET" },
      o.apiKey,
    );
    if (t.status !== last) o.onStatus?.(`transcription ${t.status}`);
    last = t.status;
    if (t.status === "completed") return t;
    if (t.status === "error") throw new Error(`Transcription failed: ${t.error ?? "no reason given"}`);
    if (Date.now() > deadline) throw new Error(`Transcription still "${t.status}" after the time limit (id ${created.id})`);
    await new Promise((r) => setTimeout(r, (o.pollSeconds ?? 5) * 1000));
  }
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return [hh, mm, ss].map((n) => String(n).padStart(2, "0")).join(":");
};

/**
 * Transcript as Claude reads it: one paragraph per speaker turn with a timestamp,
 * so the notes can follow the lecture in order and tell the professor from questions.
 */
export function transcriptForNotes(t: Transcript): string {
  if (t.utterances?.length) {
    const speakers = new Set(t.utterances.map((u) => u.speaker)).size > 1;
    return t.utterances
      .map((u) => `[${clock(u.start)}] ${speakers ? `Speaker ${u.speaker}: ` : ""}${u.text}`)
      .join(speakers ? "\n\n" : "\n");
  }
  return t.text;
}

export interface LocalOptions {
  /** "it", "en"…; omit to detect. */
  languageCode?: string;
  /** Course words that help Whisper spell technical terms. */
  prompt?: string;
  onProgress?: (doneSeconds: number, totalSeconds: number) => void;
}

/** Free transcription on this computer with faster-whisper (scripts/transcribe_local.py). */
export function transcribeLocal(audioFile: string, outJson: string, o: LocalOptions = {}): Promise<Transcript> {
  const script = fileURLToPath(new URL("../../scripts/transcribe_local.py", import.meta.url));
  const args = ["-I", script, audioFile, outJson];
  if (o.languageCode) args.push("--language", o.languageCode);
  if (o.prompt) args.push("--prompt", o.prompt);
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.LODE_PYTHON ?? "python", args, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    let buf = "";
    let err = "";
    child.stdout.on("data", (d: Buffer) => {
      buf += d.toString();
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        try {
          const m = JSON.parse(line) as { progress?: number; duration?: number };
          if (m.progress != null && m.duration) o.onProgress?.(m.progress, m.duration);
        } catch {
          /* not a progress line */
        }
      }
    });
    child.stderr.on("data", (d: Buffer) => (err += d.toString()));
    child.on("error", (e) => reject(new Error(`Could not start Python for local transcription: ${e.message}`)));
    child.on("close", async (code) => {
      if (code !== 0) return reject(new Error(`Local transcription failed (${code}): ${err.trim().slice(-800)}`));
      try {
        resolve(JSON.parse(await readFile(outJson, "utf8")) as Transcript);
      } catch (e) {
        reject(e as Error);
      }
    });
  });
}
