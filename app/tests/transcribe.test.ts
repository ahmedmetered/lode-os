import { test } from "node:test";
import assert from "node:assert/strict";
import { Pieces, RATE, Resampler, clock, loudness, unstick } from "../src/transcribe/audio.ts";

const tone = (hz: number, rate: number, seconds: number) => Float32Array.from({ length: rate * seconds }, (_, i) => Math.sin((2 * Math.PI * hz * i) / rate));
function convert(a: Float32Array, rate: number, chunk = 1024) {
  const r = new Resampler(rate), out: number[] = [];
  for (let i = 0; i < a.length; i += chunk) out.push(...r.push(a.subarray(i, i + chunk)));
  out.push(...r.push(new Float32Array(0), true));
  return Float32Array.from(out);
}

test("the sample rate changes, the length and the speech don't", () => {
  for (const rate of [8000, 16000, 22050, 44100, 48000]) {
    const out = convert(tone(440, rate, 2), rate);
    assert.ok(Math.abs(out.length - 2 * RATE) <= 2, `${rate}: ${out.length}`);
    const want = tone(440, RATE, 2);
    let worst = 0;
    for (let i = 200; i < out.length - 200; i++) worst = Math.max(worst, Math.abs(out[i] - want[i]));
    assert.ok(worst < 0.03, `${rate}: off by ${worst}`);
  }
});
test("sounds too high for speech recognition are removed, not folded back", () => {
  assert.ok(loudness(convert(tone(11000, 48000, 1), 48000).subarray(200, 15000)) < 0.05);
});
test("pieces are 18 to 28 seconds, end in the pause, and lose nothing", () => {
  const a = tone(300, RATE, 60);
  a.fill(0, 22 * RATE, 22.5 * RATE);
  const p = new Pieces(), got = [...p.push(a)], rest = p.rest();
  assert.equal(got.reduce((n, x) => n + x.length, rest.length), a.length);
  for (const x of got) assert.ok(x.length >= 18 * RATE && x.length <= 28 * RATE);
  assert.ok(got[0].length > 22 * RATE && got[0].length < 22.5 * RATE);
});
test("times look like Lode's, and stuck phrases are cut", () => {
  assert.equal(clock(75), "01:15");
  assert.equal(clock(3661), "01:01:01");
  assert.equal(unstick("So we go. Thank you. Thank you. Thank you. Thank you. Next"), "So we go. Thank you. Next");
  assert.equal(unstick("very very good"), "very very good");
});
