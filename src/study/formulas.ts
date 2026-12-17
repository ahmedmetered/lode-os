// A course's formula sheet: every display equation in the notes, with the point it belongs to.

import { parseNotes } from "./notes.ts";

export interface Formula {
  tex: string;
  label: string;
}

export function formulasFromNotes(markdown: string): Formula[] {
  const text = parseNotes(markdown).sections[6];
  const out: Formula[] = [];
  let label = "";
  const re = /\*\*([^*]{2,90}?)\*\*|^#{2,4}\s+(.+)$|\$\$([\s\S]+?)\$\$/gm;
  for (const m of text.matchAll(re)) {
    if (m[1] || m[2]) label = (m[1] ?? m[2]).replace(/[:.\s]+$/, "").trim();
    else if (m[3]?.trim()) out.push({ tex: m[3].trim(), label });
  }
  const seen = new Set<string>();
  return out.filter((f) => !seen.has(f.tex) && seen.add(f.tex));
}
