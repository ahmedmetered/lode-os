// Sound as speech recognition wants it: one channel at 16,000 samples a second, in pieces that end
// where the speaker pauses, so no word is cut in two. No browser code here, so it can be tested.
export const RATE = 16_000;
const LONGEST = 28 * RATE, SHORTEST = 18 * RATE, WINDOW = RATE / 10;

/** Changes the sample rate of a stream, with a short low-pass filter so high sounds don't fold back into speech. */
export class Resampler {
  private step: number; private half: number; private cut: number;
  private buf = new Float32Array(0); private at = 0;
  constructor(from: number) {
    this.step = from / RATE;
    this.cut = Math.min(1, 1 / this.step) * 0.95;
    this.half = Math.ceil(8 * Math.max(1, this.step));
  }
  push(chunk: Float32Array, last = false): Float32Array {
    const b = new Float32Array(this.buf.length + chunk.length + (last ? this.half : 0));
    b.set(this.buf); b.set(chunk, this.buf.length);
    const out = new Float32Array(Math.max(0, Math.ceil((b.length - this.half - this.at) / this.step)));
    let n = 0;
    for (; this.at + this.half < b.length; this.at += this.step) {
      const mid = Math.floor(this.at);
      let sum = 0, weight = 0;
      for (let i = Math.max(0, mid - this.half + 1); i <= mid + this.half; i++) {
        const x = i - this.at, a = Math.PI * x * this.cut;
        const w = (Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a) * (0.5 + 0.5 * Math.cos((Math.PI * x) / (this.half + 1)));
        sum += b[i] * w; weight += w;
      }
      out[n++] = weight ? sum / weight : 0;
    }
    const drop = Math.max(0, Math.floor(this.at) - this.half);
    this.buf = b.slice(drop); this.at -= drop;
    return out.subarray(0, n);
  }
}

export const loudness = (a: Float32Array) => { let s = 0; for (const x of a) s += x * x; return Math.sqrt(s / Math.max(1, a.length)); };

/** Collects samples and gives them back in pieces of 18 to 28 seconds, each ending at the quietest moment. */
export class Pieces {
  private buf = new Float32Array(LONGEST * 2); private n = 0;
  *push(chunk: Float32Array): Generator<Float32Array> {
    for (let i = 0; i < chunk.length;) {
      const take = Math.min(chunk.length - i, this.buf.length - this.n);
      this.buf.set(chunk.subarray(i, i + take), this.n); this.n += take; i += take;
      while (this.n >= LONGEST) yield this.cut();
    }
  }
  private cut(): Float32Array {
    let best = LONGEST, quiet = Infinity;
    for (let s = SHORTEST; s + WINDOW <= LONGEST; s += WINDOW / 2) {
      const l = loudness(this.buf.subarray(s, s + WINDOW));
      if (l <= quiet) { quiet = l; best = s + WINDOW / 2; }
    }
    const piece = this.buf.slice(0, best);
    this.buf.copyWithin(0, best, this.n); this.n -= best;
    return piece;
  }
  rest(): Float32Array { const r = this.buf.slice(0, this.n); this.n = 0; return r; }
}

/** 75 seconds is "01:15", like every transcript in Lode. */
export function clock(seconds: number): string {
  const s = Math.floor(seconds), two = (n: number) => String(n).padStart(2, "0"), h = Math.floor(s / 3600);
  return `${h ? `${two(h)}:` : ""}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** Speech recognition sometimes gets stuck on a phrase: three or more in a row become one. */
export const unstick = (s: string) => s.replace(/\s+/g, " ").trim().replace(/(\b.{2,80}?[\s,.!?]+)(?:\1){2,}/giu, "$1").trim();
