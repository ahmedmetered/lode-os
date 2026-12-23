// Exports for the writing builder: Word (.docx), PowerPoint (.pptx), Markdown and LaTeX.
// Every export ends with the AI-use note, in the document's language.
import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from "docx";
import PptxGenJS from "pptxgenjs";
import { MESSAGES } from "./messages.ts";
import { formulaText, isFormula, wordFormula } from "./formula.ts";
import { aiUseNote, blocks, citation, lineRuns, type Block, type Doc, type Run } from "./writing.ts";

const words = (doc: Doc) => MESSAGES[doc.language].write;

// ------------------------------------------------------------------------------ Markdown

export function toMarkdown(doc: Doc): string {
  const tx = words(doc);
  const out: string[] = [`# ${doc.title}`, ""];
  for (const s of doc.sections) {
    out.push(`## ${s.heading}`, "");
    if (s.body.trim()) out.push(s.body.trim(), "");
    if (doc.kind === "presentation" && s.notes.trim()) out.push(`> ${tx.notes}: ${s.notes.trim().replace(/\n+/g, " ")}`, "");
  }
  if (doc.sources.length) {
    out.push(`## ${tx.references}`, "");
    for (const s of doc.sources) out.push(`${s.n}. ${citation(s)}`);
    out.push("");
  }
  out.push("---", "", `*${aiUseNote(doc.sections, doc.language, doc.kind)}*`, "");
  return out.join("\n");
}

// ------------------------------------------------------------------------------ LaTeX

export function texEscape(s: string): string {
  const words: Record<string, string> = { "\\": "\\textbackslash{}", "~": "\\textasciitilde{}", "^": "\\textasciicircum{}" };
  return s.replace(/[\\~^#$%&_{}]/g, (c) => words[c] ?? `\\${c}`);
}

/** A formula as it was written. One that isn't valid would stop the whole document, so it stays as text. */
function texFormula(tex: string, block: boolean): string {
  if (!isFormula(tex)) return `\\texttt{${texEscape(tex)}}`;
  const one = tex.replace(/\n\s*(?=\n)/g, ""); // an empty line ends a formula in LaTeX
  if (!block) return `$${one}$`;
  return /^\\begin\{(equation|align|gather|alignat|multline)\*?\}/.test(one) ? one : `\\[\n${one}\n\\]`;
}

/** Runs to LaTeX; [n] citations become \cite{sn} when n is a source. */
function texRuns(runs: Run[], count: number): string {
  return runs.map((r) => {
    if (r.math) return texFormula(r.text, r.math === "block");
    let s = texEscape(r.text).replace(/\[(\d+(?:,\s*\d+)*)\]/g, (m, inner: string) => {
      const ns = inner.split(/,\s*/).map(Number);
      return ns.every((n) => n >= 1 && n <= count) ? `\\cite{${ns.map((n) => `s${n}`).join(",")}}` : m;
    });
    if (r.code) s = `\\texttt{${s}}`;
    if (r.i) s = `\\emph{${s}}`;
    if (r.b) s = `\\textbf{${s}}`;
    return s;
  }).join("");
}

function texBlocks(bs: Block[], count: number): string {
  const out: string[] = [];
  const open: ("itemize" | "enumerate")[] = [];
  const close = (to: number) => { while (open.length > to) out.push(`\\end{${open.pop()}}`); };
  for (const b of bs) {
    if (b.type === "li") {
      const env = b.ordered ? "enumerate" : "itemize";
      close(b.depth + 1);
      if (open.length === b.depth + 1 && open[b.depth] !== env) close(b.depth);
      while (open.length < b.depth + 1) { open.push(env); out.push(`\\begin{${env}}`); }
      out.push(`  \\item ${texRuns(b.runs, count)}`);
    } else {
      close(0);
      out.push(b.type === "h" ? `\\subsection*{${texRuns(b.runs, count)}}` : `${texRuns(b.runs, count)}\n`);
    }
  }
  close(0);
  return out.join("\n");
}

export function toLatex(doc: Doc): string {
  const tx = words(doc);
  const n = doc.sources.length;
  const babel = doc.language === "it" ? "italian" : "english";
  const bib = n
    ? `\\begin{thebibliography}{${n}}\n${doc.sources.map((s) => `\\bibitem{s${s.n}} ${texEscape(citation(s))}`).join("\n")}\n\\end{thebibliography}\n`
    : "";
  const note = `\\noindent\\rule{\\linewidth}{0.4pt}\n\\textit{\\small ${texEscape(aiUseNote(doc.sections, doc.language, doc.kind))}}\n`;
  if (doc.kind === "presentation") {
    const frames = doc.sections.map((s) =>
      `\\begin{frame}{${texRuns(lineRuns(s.heading), 0)}}\n${texBlocks(blocks(s.body), n)}\n${s.notes.trim() ? `\\note{${texRuns(lineRuns(s.notes.trim()), 0)}}\n` : ""}\\end{frame}`).join("\n\n");
    return `\\documentclass{beamer}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage[${babel}]{babel}\n\\usepackage{amsmath,amssymb}\n\\title{${texRuns(lineRuns(doc.title), 0)}}\n\\date{\\today}\n\n\\begin{document}\n\\frame{\\titlepage}\n\n${frames}\n\n` +
      (n ? `\\begin{frame}[allowframebreaks]{${texEscape(tx.references)}}\n\\footnotesize\n${bib}\\end{frame}\n\n` : "") +
      `\\begin{frame}\n${note}\\end{frame}\n\\end{document}\n`;
  }
  const body = doc.sections.map((s) => `\\section{${texRuns(lineRuns(s.heading), 0)}}\n${texBlocks(blocks(s.body), n)}`).join("\n\n");
  return `\\documentclass[11pt,a4paper]{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage[${babel}]{babel}\n\\usepackage{amsmath,amssymb}\n\\usepackage[margin=2.5cm]{geometry}\n\\title{${texRuns(lineRuns(doc.title), 0)}}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n${body}\n\n` +
    (n ? `\\renewcommand{\\refname}{${texEscape(tx.references)}}\n${bib}\n` : "") + `${note}\\end{document}\n`;
}

// ------------------------------------------------------------------------------ Word

const docxRuns = (runs: Run[]) => runs.map((r) => (r.math && wordFormula(r.text)) || new TextRun({ text: r.text, bold: r.b, italics: r.i, font: r.code ? "Consolas" : undefined }));

export async function toDocx(doc: Doc): Promise<Buffer> {
  const tx = words(doc);
  const children: Paragraph[] = [new Paragraph({ children: docxRuns(lineRuns(doc.title)), heading: HeadingLevel.TITLE })];
  for (const s of doc.sections) {
    children.push(new Paragraph({ children: docxRuns(lineRuns(s.heading)), heading: HeadingLevel.HEADING_1 }));
    for (const b of blocks(s.body)) {
      if (b.type === "h") children.push(new Paragraph({ children: docxRuns(b.runs), heading: HeadingLevel.HEADING_2 }));
      else if (b.type === "li") children.push(new Paragraph({ children: docxRuns(b.runs), numbering: { reference: b.ordered ? "numbers" : "bullets", level: Math.min(b.depth, 2) } }));
      else children.push(new Paragraph({ children: docxRuns(b.runs), spacing: { after: 160 } }));
    }
  }
  if (doc.sources.length) {
    children.push(new Paragraph({ text: tx.references, heading: HeadingLevel.HEADING_1 }));
    for (const s of doc.sources) children.push(new Paragraph({ children: [new TextRun(`[${s.n}] ${citation(s)}`)], spacing: { after: 100 } }));
  }
  children.push(new Paragraph({ children: [new TextRun({ text: aiUseNote(doc.sections, doc.language, doc.kind), italics: true, size: 18 })], spacing: { before: 400 } }));
  const level = (format: (typeof LevelFormat)[keyof typeof LevelFormat], text: (l: number) => string) =>
    [0, 1, 2].map((l) => ({ level: l, format, text: text(l), alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360 * (l + 1), hanging: 260 } } } }));
  const d = new Document({
    creator: "Lode", title: doc.title,
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    numbering: {
      config: [
        { reference: "bullets", levels: level(LevelFormat.BULLET, (l) => ["•", "–", "▪"][l]) },
        { reference: "numbers", levels: level(LevelFormat.DECIMAL, (l) => `%${l + 1}.`) },
      ],
    },
    sections: [{ properties: {}, children }],
  });
  return Packer.toBuffer(d);
}

// ------------------------------------------------------------------------------ PowerPoint

/** Text boxes here can't hold equations: formulas become text, such as P = V²/R. */
const plain = (runs: Run[]) => runs.map((r) => (r.math ? formulaText(r.text) : r.text)).join("");

/** A 16:9 deck: a band in the course colour, black on white. */
export async function toPptx(doc: Doc, color = "#111111"): Promise<Buffer> {
  const tx = words(doc);
  const line = color.replace("#", "").toUpperCase();
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 in
  pptx.title = doc.title;
  pptx.author = "Lode";
  const band = (s: PptxGenJS.Slide) => s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.22, fill: { color: line }, line: { color: line } });

  const title = pptx.addSlide();
  band(title);
  title.addText(plain(lineRuns(doc.title)), { x: 0.8, y: 2.4, w: 11.7, h: 2, fontSize: 40, bold: true, color: "111111", fontFace: "Arial", valign: "bottom" });

  doc.sections.forEach((s, i) => {
    const slide = pptx.addSlide();
    band(slide);
    slide.addText(plain(lineRuns(s.heading)), { x: 0.8, y: 0.55, w: 11.7, h: 1, fontSize: 30, bold: true, color: "111111", fontFace: "Arial", valign: "top" });
    const items = blocks(s.body).map((b) => ({
      text: plain(b.runs),
      options: { bullet: b.type === "li" ? (b.ordered ? { type: "number" as const } : { code: "25AA" }) : false, indentLevel: b.type === "li" ? b.depth : 0, breakLine: true },
    }));
    if (items.length) slide.addText(items, { x: 0.8, y: 1.75, w: 11.7, h: 5, fontSize: 20, color: "222222", fontFace: "Arial", valign: "top", paraSpaceAfter: 8 });
    slide.addText(String(i + 2), { x: 12.2, y: 6.85, w: 0.8, h: 0.4, fontSize: 12, color: "555555", align: "right" });
    if (s.notes.trim()) slide.addNotes(plain(lineRuns(s.notes.trim())));
  });

  const last = pptx.addSlide();
  band(last);
  if (doc.sources.length) {
    last.addText(tx.references, { x: 0.8, y: 0.55, w: 11.7, h: 0.8, fontSize: 26, bold: true, color: "111111", fontFace: "Arial" });
    last.addText(doc.sources.map((s) => ({ text: `[${s.n}] ${citation(s)}`, options: { breakLine: true } })),
      { x: 0.8, y: 1.45, w: 11.7, h: 4.9, fontSize: 10, color: "222222", fontFace: "Arial", valign: "top", fit: "shrink" });
  }
  last.addText(aiUseNote(doc.sections, doc.language, doc.kind), { x: 0.8, y: 6.45, w: 11.7, h: 0.7, fontSize: 10, italic: true, color: "444444", fontFace: "Arial" });

  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}
