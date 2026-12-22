import path from "node:path";
import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Next writes small inline scripts into every page, so scripts allow 'unsafe-inline'; nothing in
// Lode renders raw HTML from the student or from AI (react-markdown drops it).
// The transcriber (src/transcribe) runs WebAssembly and fetches its speech model from Hugging Face.
const csp = (formAction: string) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self' https://huggingface.co https://*.hf.co${dev ? " ws: wss:" : ""}`,
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${formAction}`.trim(),
  "frame-ancestors 'none'",
].join("; ");

const headers = (formAction: string) => [
  { key: "Content-Security-Policy", value: csp(formAction) },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=()" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  // The notes format, its check and the merge are shared with the command-line tool, one folder up.
  outputFileTracingRoot: path.join(process.cwd(), ".."),
  poweredByHeader: false,
  // A second dev server (e.g. for tests) can build into its own folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Lode has no images to resize; this turns off the public /_next/image endpoint.
  images: { unoptimized: true },
  // A timetable file can be up to 5 MB (readIcs).
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  headers: async () => [
    { source: "/:path*", headers: headers("") },
    // Approving an AI app ends on that app's own site, or on a program on the student's computer (claude-auth.ts).
    { source: "/connect", headers: headers("https: http://localhost:* http://127.0.0.1:* cursor: vscode: vscode-insiders: windsurf:") },
  ],
};

export default nextConfig;
