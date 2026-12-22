// Makes the files the browser downloads that aren't pages: the transcriber (public/transcribe/,
// and extension/transcribe/ for the browser extension) and the Claude skill (public/lode-skill.zip). Runs before `npm run dev` and `npm run build`; not in git.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import JSZip from "jszip";

const app = path.join(import.meta.dirname, ".."), out = path.join(app, "public", "transcribe");
mkdirSync(out, { recursive: true });
await build({ entryPoints: [path.join(app, "src", "transcribe", "worker.ts")], outfile: path.join(out, "worker.js"), bundle: true, minify: true, format: "esm", platform: "browser", target: "es2022", legalComments: "linked", logLevel: "warning" });
for (const f of ["ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm"]) cpSync(path.join(app, "node_modules", "onnxruntime-web", "dist", f), path.join(out, f));
if (existsSync(path.join(app, "..", "extension", "manifest.json"))) cpSync(out, path.join(app, "..", "extension", "transcribe"), { recursive: true });

const zip = new JSZip(), skill = path.join(app, "skill");
for (const f of readdirSync(skill, { recursive: true, withFileTypes: true }))
  if (f.isFile()) zip.file(path.relative(skill, path.join(f.parentPath, f.name)).replaceAll("\\", "/"), readFileSync(path.join(f.parentPath, f.name)), { date: new Date("2026-01-01") });
writeFileSync(path.join(app, "public", "lode-skill.zip"), await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log("Transcriber and skill built.");
