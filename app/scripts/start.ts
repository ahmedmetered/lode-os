// npm start (or npm run dev): the database, the app and the worker that reads PDFs, together.
// Ctrl+C stops the app and the worker; the database keeps running in Docker.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { APP, startDatabase } from "./run.ts";

const dev = process.argv.includes("--dev"), port = process.env.PORT ?? "3400";
if (!existsSync(path.join(APP, ".env")) || (!dev && !existsSync(path.join(APP, ".next", "BUILD_ID")))) {
  console.error("Run `npm run setup` first.");
  process.exit(1);
}
startDatabase();
const node = (...args: string[]) => spawn(process.execPath, args, { cwd: APP, stdio: "inherit" });
const parts = [
  node(path.join("node_modules", "next", "dist", "bin", "next"), dev ? "dev" : "start", "-H", "127.0.0.1", "-p", port),
  node("--no-warnings", path.join("scripts", "worker.ts")),
];
let ending = false;
const end = (code: number) => {
  if (ending) return;
  ending = true;
  for (const p of parts) p.kill();
  process.exitCode = code;
};
for (const p of parts) p.on("exit", (code) => end(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => end(0));
