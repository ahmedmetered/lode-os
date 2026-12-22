// Slide pages as pictures, for the student's own Claude. Each request runs a separate program with
// a time and memory limit, and only a few run at once.
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { localCopy } from "./files.ts";

const run = promisify(execFile);
const AT_ONCE = 2;
let busy = 0;
const queue: (() => void)[] = [];

/** One base64 JPEG per page, null for a page that can't be drawn; an empty list when the file can't be read. */
export async function pagePictures(key: string, from: number, to: number): Promise<(string | null)[]> {
  if (busy >= AT_ONCE) await new Promise<void>((r) => queue.push(r));
  else busy++;
  try {
    const copy = await localCopy(key);
    if (!copy) return [];
    try {
      const { stdout } = await run(process.execPath, ["--no-warnings", "--max-old-space-size=768", path.join(process.cwd(), "scripts", "pdf-pictures.ts"), copy.path, String(from), String(to)], { timeout: 60_000, maxBuffer: 32 * 1024 * 1024, env: { NODE_ENV: "production" } });
      return JSON.parse(stdout) as (string | null)[];
    } finally {
      await copy.done().catch(() => {});
    }
  } catch (e) {
    console.error("slide pictures not made", (e as Error).message.slice(0, 200));
    return [];
  } finally {
    const next = queue.shift(); // the place passes on, or is given back
    if (next) next(); else busy--;
  }
}
