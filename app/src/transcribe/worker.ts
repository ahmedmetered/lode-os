// Turns a recording into text on the student's own computer: the file never leaves it. Runs beside
// the page (a Web Worker) and is bundled by scripts/build-public.ts into public/transcribe/.
// The speech model (nano.ts) is downloaded once from Hugging Face and kept by the browser.
import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from "mediabunny";
import { Pieces, RATE, Resampler, clock, loudness, unstick } from "./audio.ts";
import { loadNano } from "./nano.ts";

export type Ask = { file: File; language: "it" | "en"; from: number };
export type Say =
  | { type: "model"; done: number }
  | { type: "text"; line: string; at: number; total: number }
  | { type: "done" }
  | { type: "error"; code: "gpu" | "audio" | "model" | "failed" };

const say = (m: Say) => (self as unknown as Worker).postMessage(m);
class Stop extends Error { constructor(public code: "gpu" | "audio" | "model") { super(code); } }
type Gpu = { requestAdapter(o: object): Promise<unknown> };

async function model() {
  const gpu = (navigator as unknown as { gpu?: Gpu }).gpu;
  if (!(await gpu?.requestAdapter({ powerPreference: "high-performance" }).catch(() => null))) throw new Stop("gpu");
  try {
    return await loadNano((done) => say({ type: "model", done }));
  } catch (e) {
    console.error(e);
    throw new Stop("model");
  }
}

self.onmessage = async (e: MessageEvent<Ask>) => {
  const { file, language, from } = e.data;
  try {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryAudioTrack().catch(() => null);
    if (!track || !(await track.canDecode())) throw new Stop("audio");
    const total = await track.computeDuration(), hear = await model();
    let at = from, resample: Resampler | null = null;
    const pieces = new Pieces();
    const listen = async (piece: Float32Array) => {
      const start = at;
      at += piece.length / RATE;
      // Silence is skipped: speech recognition invents words for it.
      let line = "";
      if (piece.length > RATE / 2 && loudness(piece) > 0.0008) {
        const text = unstick(await hear(piece, language));
        if (/[\p{L}\p{N}]/u.test(text)) line = `${clock(start)} ${text}`;
      }
      say({ type: "text", line, at, total });
    };
    for await (const s of new AudioSampleSink(track).samples(from)) {
      const mono = new Float32Array(s.numberOfFrames), one = new Float32Array(s.numberOfFrames);
      for (let c = 0; c < s.numberOfChannels; c++) {
        s.copyTo(one, { planeIndex: c, format: "f32-planar" });
        for (let i = 0; i < mono.length; i++) mono[i] += one[i] / s.numberOfChannels;
      }
      resample ??= new Resampler(s.sampleRate);
      s.close();
      for (const piece of pieces.push(resample.push(mono))) await listen(piece);
    }
    if (resample) for (const piece of pieces.push(resample.push(new Float32Array(0), true))) await listen(piece);
    await listen(pieces.rest());
    say({ type: "done" });
  } catch (err) {
    if (!(err instanceof Stop)) console.error(err);
    say({ type: "error", code: err instanceof Stop ? err.code : "failed" });
  }
};
