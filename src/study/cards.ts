// Flashcards made from the notes themselves, no AI: each bold-labelled point of the
// technical deep-dive (section 6) and of the exam tips (section 5) becomes a card.

import { parseNotes } from "./notes.ts";

export interface NoteCard {
  front: string;
  back: string;
  ref: string;
}

const META = /^(deck|slide|demo|video|youtube|skipped|next lecture|recap|spoken-only|unuploaded|remaining slides)/i;

function blocks(section: string): { label: string; body: string }[] {
  const out: { label: string; body: string }[] = [];
  const lines = section.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*)[-*]\s+\*\*([^*]{3,90}?)\*\*:?\s*(.*)$/);
    if (!m) continue;
    const indent = m[1].length;
    const body = [m[3]];
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j];
      if (!next.trim()) continue;
      const ind = next.match(/^(\s*)/)![1].length;
      if (ind <= indent && /^\s*[-*]\s/.test(next)) break;
      if (/^#/.test(next)) break;
      body.push(next.trim());
    }
    out.push({ label: m[2].replace(/:$/, "").trim(), body: body.join("\n").trim() });
  }
  return out;
}

export function cardsFromNotes(markdown: string, ref: string, max = 20): NoteCard[] {
  const n = parseNotes(markdown);
  const cards: NoteCard[] = [];
  for (const [sec, tag] of [[6, ""], [5, "Exam tip · "]] as const) {
    for (const b of blocks(n.sections[sec])) {
      if (META.test(b.label) || b.body.length < 30) continue;
      const back = b.body.length > 900 ? b.body.slice(0, 900).replace(/\s+\S*$/, "") + " …" : b.body;
      cards.push({ front: tag + b.label, back, ref });
    }
  }
  const seen = new Set<string>();
  return cards.filter((c) => !seen.has(c.front) && seen.add(c.front)).slice(0, max);
}
