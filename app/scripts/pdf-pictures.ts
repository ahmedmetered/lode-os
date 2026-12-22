// Prints pages <from>..<to> of a PDF as JPEG pictures, in JSON. A program of its own with a time
// and memory limit, like pdf-text.ts: a damaged or hostile PDF stops this, not the app.
import { readFileSync } from "node:fs";
import { getDocumentProxy, renderPageAsImage } from "unpdf";

const LONG_SIDE = 1100, MAX_RATIO = 6;
const [file, from, to] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)), { verbosity: 0 });
const out: (string | null)[] = [];
for (let n = from; n <= Math.min(to, pdf.numPages); n++) {
  try {
    const { width, height } = (await pdf.getPage(n)).getViewport({ scale: 1 });
    const long = Math.max(width, height), short = Math.min(width, height);
    if (!(short > 0) || long / short > MAX_RATIO) throw new Error("odd page size");
    const image = await renderPageAsImage(pdf, n, { canvasImport: () => import("@napi-rs/canvas"), scale: LONG_SIDE / long, format: "jpeg", quality: 0.72 });
    out.push(Buffer.from(image).toString("base64"));
  } catch {
    out.push(null); // this page has no picture; its text may still be there
  }
}
process.stdout.write(JSON.stringify(out), () => process.exit(0));
