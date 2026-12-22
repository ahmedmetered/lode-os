// Research brief shape and the citation check, kept apart from the server actions so it can be tested.

export interface Brief {
  summary: string;
  themes: { title: string; text: string; cites: number[] }[];
  debates: { text: string; cites: number[] }[];
  gaps: { text: string; cites: number[] }[];
  questions: string[];
  outline: { heading: string; points: string[] }[];
  reading: { n: number; why: string }[];
}

/** Removes [n] citation markers that point past the `count` sources retrieved. */
export function keepCites(s: string, count: number): string {
  const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= count;
  // A dropped marker takes the space before it, so "falls [9]." becomes "falls.", not "falls .".
  return s.replace(/(\s?)\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g, (_m, space: string, inner: string) => {
    const kept = inner.split(/\s*,\s*/).filter((x) => x.split(/[–-]/).every((y) => ok(Number(y))));
    return kept.length ? `${space}[${kept.join(", ")}]` : "";
  });
}

/** Keeps only citations to sources that exist: [n] markers in text and cite lists alike. */
export function cleanCites(b: Brief, count: number): Brief {
  const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= count;
  const text = (s: string) => keepCites(s, count);
  const item = <T extends { text: string; cites: number[] }>(x: T) => ({ ...x, text: text(x.text), cites: x.cites.filter(ok) });
  return {
    summary: text(b.summary),
    themes: b.themes.map(item),
    debates: b.debates.map(item),
    gaps: b.gaps.map(item),
    questions: b.questions.map(text),
    outline: b.outline.map((o) => ({ heading: o.heading, points: o.points.map(text) })),
    reading: b.reading.filter((r) => ok(r.n)),
  };
}

export interface Review {
  overall: string; strengths: string[];
  issues: { where: string; problem: string; fix: string }[];
  needs_source: { quote: string; why: string; could_cite: number[] }[];
  edits: { before: string; after: string; why: string }[];
}
