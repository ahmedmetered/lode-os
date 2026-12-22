// Turns the topics Claude names into counted ones: only papers and lectures that exist, each
// once, the most asked first.
export interface RawTopic { name: string; about: string; papers: string[]; lectures: string[]; search: string }

export function tallyTopics<P, L>(raw: RawTopic[], papers: Map<string, P>, lectures: Map<string, L>) {
  const known = <T>(ids: string[], all: Map<string, T>) => [...new Set(ids)].flatMap((id) => { const x = all.get(id); return x ? [x] : []; });
  return raw
    .map((t) => ({ name: t.name.trim().slice(0, 200), about: t.about.slice(0, 1000), search: t.search, papers: known(t.papers, papers), lectures: known(t.lectures, lectures) }))
    .filter((t) => t.name && t.papers.length > 0)
    .sort((a, b) => b.papers.length - a.papers.length)
    .slice(0, 20);
}
