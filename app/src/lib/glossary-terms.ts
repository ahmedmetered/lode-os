// The course's glossary from the terms of each lecture: one line per term, with every lecture
// that uses it.
export interface Term { en: string; it: string; meaning: string }
export interface Entry extends Term { lectures: number[] }

const key = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Terms from the database are the server's own, but anything odd in them is dropped. */
export function cleanTerms(raw: unknown, max = 20): Term[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const t = x as Partial<Term> | null;
    const en = String(t?.en ?? "").trim().slice(0, 120), it = String(t?.it ?? "").trim().slice(0, 120);
    return en && it ? [{ en, it, meaning: String(t?.meaning ?? "").trim().slice(0, 400) }] : [];
  }).slice(0, max);
}

export function mergeTerms(rows: { lecture: number; terms: Term[] }[], by: "en" | "it"): Entry[] {
  const all = new Map<string, Entry>();
  for (const r of rows) for (const t of r.terms) {
    const had = all.get(key(t.en));
    if (!had) all.set(key(t.en), { ...t, lectures: [r.lecture] });
    else if (!had.lectures.includes(r.lecture)) had.lectures.push(r.lecture);
  }
  return [...all.values()].sort((a, b) => a[by].localeCompare(b[by], by));
}
