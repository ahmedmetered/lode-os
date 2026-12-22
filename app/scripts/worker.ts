// Background worker: reads the text of new PDFs (slides, past exams), so they can be searched and
// the student's AI app can read them. Once a day it also deletes uploads nothing uses. No AI.
// `npm start` runs it next to the app.
import "./env.ts";
import { removeUnused } from "../src/lib/cleanup.ts";
import { database } from "../src/lib/db.ts";
import { readPdfs } from "./read-pdfs.ts";

const db = database(), once = process.argv.includes("--once");
const log = (s: string) => console.log(`[${new Date().toLocaleTimeString()}] ${s}`);

let cleaned = 0;
for (;;) {
  if (Date.now() - cleaned > 86_400_000) {
    cleaned = Date.now();
    await removeUnused(db).then((n) => n && log(`${n} unused upload(s) deleted`), (e) => log(`Clean-up failed: ${(e as Error).message}`));
  }
  const read = await readPdfs(db, 5).catch((e) => { log(`PDFs not read: ${(e as Error).message}`); return 0; });
  if (read) log(`${read} PDF(s) read`);
  else if (once) break;
  else await new Promise((r) => setTimeout(r, 3000));
}
