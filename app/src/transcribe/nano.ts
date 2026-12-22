// The speech model: Cohere Transcribe 2 Nano (Cohere, Apache 2.0), converted for the browser by ryusei-46 on
// Hugging Face. Transformers.js prepares the sound and reads the words back, but can't run this model
// yet, so the decoding loop is here. Chosen over Whisper large-v3-turbo on 22 Dec 2026 (see README).
import { AutoTokenizer, CohereAsrFeatureExtractor, env } from "@huggingface/transformers";
import * as ort from "onnxruntime-web/webgpu";

const REPO = "ryusei-46/cohere-transcribe-2-nano-ONNX", REVISION = "6166e6d4a54f07f5d8a3524961d9edbc5cfc8502"; // fixed: a changed file there changes nothing here
const FILES = { encoder: ["onnx/encoder_q4.onnx", 240_120_365], decoder: ["onnx/decoder_q4.onnx", 114_459_183] } as const;
const SIZE = FILES.encoder[1] + FILES.decoder[1], END = 3, LONGEST = 448, LAYERS = [0, 1, 2, 3];
const SOUND = { feature_size: 128, sampling_rate: 16_000, n_fft: 512, win_length: 400, hop_length: 160, preemphasis: 0.97, padding_value: 0, dither: 1e-5, max_audio_clip_s: 35, return_attention_mask: true };

env.allowLocalModels = false;
env.useWasmCache = false; // it would run the program from a blob: address, which Lode's security policy refuses
env.backends.onnx.wasm!.wasmPaths = ort.env.wasm.wasmPaths = "/transcribe/";
env.backends.onnx.wasm!.numThreads = ort.env.wasm.numThreads = 1;

/** One model file, from this browser's own store after the first time. */
async function file([path, size]: readonly [string, number], onBytes: (n: number) => void) {
  const url = `https://huggingface.co/${REPO}/resolve/${REVISION}/${path}`, store = await caches.open("lode-speech");
  const kept = await store.match(url);
  if (kept) { const b = new Uint8Array(await kept.arrayBuffer()); if (b.length === size) return b; await store.delete(url); }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${path}: ${res.status}`);
  const all = new Uint8Array(size);
  let n = 0;
  for (let r, reader = res.body.getReader(); !(r = await reader.read()).done;) { all.set(r.value, n); n += r.value.length; onBytes(r.value.length); }
  if (n !== size) throw new Error(`${path}: ${n} of ${size} bytes`);
  await store.put(url, new Response(all)).catch(() => {}); // no room: it is fetched again next time
  return all;
}

const onGpu = (names: string[]) => ({ executionProviders: ["webgpu"], logSeverityLevel: 3 as const, preferredOutputLocation: Object.fromEntries(LAYERS.flatMap((i) => names.map((n) => [`${n}_${i}`, "gpu-buffer" as const]))) });

/** Loads the model; the function it gives back turns up to 30 seconds of sound into text. */
export async function loadNano(onProgress: (done: number) => void) {
  let got = 0;
  const count = (n: number) => onProgress((got += n) / SIZE);
  const [tokenizer, e, d] = await Promise.all([AutoTokenizer.from_pretrained(REPO, { revision: REVISION }), file(FILES.encoder, count), file(FILES.decoder, count)]);
  const encoder = await ort.InferenceSession.create(e, onGpu(["cross_k", "cross_v"]));
  const decoder = await ort.InferenceSession.create(d, onGpu(["present_k", "present_v"]));
  const features = new CohereAsrFeatureExtractor(SOUND);

  return async (sound: Float32Array, language: "it" | "en"): Promise<string> => {
    const { input_features: f } = await features(sound);
    const heard = await encoder.run({ input_features: new ort.Tensor("float32", f.data as Float32Array, f.dims) });
    const cross = Object.fromEntries(Object.entries(heard).filter(([k]) => k.startsWith("cross_")));
    let past: Record<string, ort.Tensor> = Object.fromEntries(LAYERS.flatMap((i) => ["k", "v"].map((x) => [`past_${x}_${i}`, new ort.Tensor("float32", new Float32Array(0), [1, 4, 0, 128])])));
    let ids = tokenizer.convert_tokens_to_ids(["▁", "<|startofcontext|>", "<|startoftranscript|>", "<|pnc|>", "<|verbatim|>", `<|${language}|>`]) as number[];
    const words: number[] = [];
    try {
      while (words.length < LONGEST) {
        const { logits, ...rest } = await decoder.run({ input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]), ...past, ...cross });
        for (const t of Object.values(past)) t.dispose();
        past = Object.fromEntries(Object.entries(rest).map(([k, t]) => [k.replace("present", "past"), t]));
        const score = logits.data as Float32Array;
        let best = 0;
        for (let i = 1; i < score.length; i++) if (score[i] > score[best]) best = i;
        if (best === END) break;
        words.push(best);
        ids = [best];
      }
    } finally {
      for (const t of [...Object.values(past), ...Object.values(heard)]) t.dispose();
    }
    return tokenizer.decode(words, { skip_special_tokens: true });
  };
}
