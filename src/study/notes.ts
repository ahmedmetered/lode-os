// Read a lecture's Markdown file (the six-section CONTEXT_RULES template).

export interface LectureNotes {
  header: string;
  /** "**Course:** …" line and anything else before section 1 */
  preamble: string;
  sections: Record<1 | 2 | 3 | 4 | 5 | 6, string>;
}

const SECTION_RE = /^## ([1-6])\. .*$/gm;
const SENTINEL_RE = /\n---\s*\n>\s*\*\*\[CONTEXTUALIZATION COMPLETE\]\*\*[\s\S]*$/;

export function parseNotes(markdown: string): LectureNotes {
  const text = markdown.replace(/\r\n?/g, "\n").replace(SENTINEL_RE, "").trim();
  const lines = text.split("\n");
  const header = lines[0] ?? "";
  const matches = [...text.matchAll(SECTION_RE)];
  const sections = { 1: "", 2: "", 3: "", 4: "", 5: "", 6: "" } as LectureNotes["sections"];
  matches.forEach((m, i) => {
    const n = Number(m[1]) as 1 | 2 | 3 | 4 | 5 | 6;
    const start = m.index! + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index! : text.length;
    sections[n] = text.slice(start, end).trim().replace(/\n---$/, "").trim();
  });
  const firstSection = matches[0]?.index ?? text.length;
  const preamble = text.slice(header.length, firstSection).trim();
  return { header, preamble, sections };
}

export function readNotes(markdown: string | null | undefined): LectureNotes | null {
  return markdown ? parseNotes(markdown) : null;
}

/** Top-level bullet items of a section, each with its nested lines. */
export function bullets(section: string): string[] {
  const items: string[] = [];
  for (const line of section.split("\n")) {
    if (/^[-*] /.test(line)) items.push(line.slice(2).trim());
    else if (items.length && (line.startsWith("  ") || line.startsWith("\t")) && line.trim()) {
      items[items.length - 1] += "\n" + line;
    } else if (items.length && line.trim() && !line.startsWith("#")) {
      items[items.length - 1] += "\n" + line;
    }
  }
  return items;
}

const NOTHING = /^(none( discussed)?|n\/a|nothing( new)?)\.?$/i;

/** Section 4 items, without "None discussed." */
export function adminItems(n: LectureNotes): string[] {
  return bullets(n.sections[4]).filter((b) => !NOTHING.test(b.replace(/\*/g, "").trim()));
}

/** A short title for the lecture from section 1. */
export function lectureTitle(n: LectureNotes | null): string {
  if (!n) return "";
  const first = bullets(n.sections[1])[0] ?? n.sections[1].split("\n")[0] ?? "";
  const text = plain(first);
  // Notes open with "Topic: what it covers"; the topic alone is the title.
  const colon = text.indexOf(": ");
  if (colon >= 8 && colon <= 100) return text.slice(0, colon);
  if (text.length <= 120) return text;
  return text.slice(0, 120).replace(/[\s,;:·&–-]+\S*$/, "") + "…";
}

/** Markdown and LaTeX reduced to readable plain text, for one-line previews. */
export function plain(md: string): string {
  return md
    .split("\n")[0]
    .replace(/\*\*|__|`/g, "")
    .replace(/\$+([^$]*)\$+/g, (_, m: string) =>
      m.replace(/\\(text|mathrm|mathbf|operatorname)\{([^}]*)\}/g, "$2").replace(/\\([a-zA-Z]+)/g, "$1").replace(/[{}]/g, "").replace(/_/g, ""),
    )
    .replace(/\s+/g, " ")
    .replace(/[:.]\s*$/, "")
    .trim();
}
