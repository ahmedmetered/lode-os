// Prints pages <from>..<to> of a PDF as a PDF of their own. A program of its own with a time and
// memory limit, like pdf-text.ts: a damaged or hostile PDF stops this, not the app.
import { readFileSync } from "node:fs";
import { PDFDocument } from "@cantoo/pdf-lib";

const [file, from, to] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const src = await PDFDocument.load(readFileSync(file), { updateMetadata: false });
const out = await PDFDocument.create();
const wanted = Array.from({ length: Math.min(to, src.getPageCount()) - from + 1 }, (_, i) => from - 1 + i);
for (const p of await out.copyPages(src, wanted)) out.addPage(p);
process.stdout.write(await out.save(), () => process.exit(0));
