// The research brief's citation check: a brief may cite only the papers that were retrieved.

/** Removes [n] citation markers that point past the `count` sources retrieved. */
export function keepCites(s: string, count: number): string {
  const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= count;
  // A dropped marker takes the space before it, so "falls [9]." becomes "falls.", not "falls .".
  return s.replace(/(\s?)\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g, (_m, space: string, inner: string) => {
    const kept = inner.split(/\s*,\s*/).filter((x) => x.split(/[–-]/).every((y) => ok(Number(y))));
    return kept.length ? `${space}[${kept.join(", ")}]` : "";
  });
}

/** keepCites on a whole brief, leaving its numbered source list (the "Sources" section) alone. */
export function checkBriefCites(markdown: string, count: number): { text: string; removed: number } {
  const at = markdown.search(/^#+\s*Sources\s*$/im);
  const body = at >= 0 ? markdown.slice(0, at) : markdown;
  const tail = at >= 0 ? markdown.slice(at) : "";
  const fixed = keepCites(body, count);
  const n = (s: string) => [...s.matchAll(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g)].reduce((a, m) => a + m[1].split(",").length, 0);
  return { text: fixed + tail, removed: n(body) - n(fixed) };
}
