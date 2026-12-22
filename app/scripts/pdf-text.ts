// Prints a PDF's text, page by page, as JSON. Run by the worker as a program of its own, with a
// time and memory limit: a damaged or hostile PDF stops this, not the worker.
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";

const MAX_PAGES = 600, PAGE_CHARS = 20_000;
const pdf = await getDocumentProxy(new Uint8Array(readFileSync(process.argv[2])), { verbosity: 0 });
const pages = pdf.numPages;
const texts = pages > MAX_PAGES ? [] : (await extractText(pdf, { mergePages: false })).text
  .map((t) => t.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").replace(/\uFFFD/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, PAGE_CHARS));
process.stdout.write(JSON.stringify({ pages, texts }), () => process.exit(0));
