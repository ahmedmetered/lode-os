// Scholarly search through OpenAlex (https://openalex.org, data CC0): published works with their
// DOI, venue, citation count and abstract. Without OPENALEX_API_KEY requests share a small free
// daily budget per IP address; a free key (openalex.org/settings/api) gives you your own.

export interface Source {
  n: number; title: string; authors: string; year: number | null; venue: string;
  doi: string | null; url: string | null; cited_by: number; open_access: boolean; abstract: string;
}

interface Work {
  id: string; doi: string | null; title: string | null; publication_year: number | null; cited_by_count: number;
  abstract_inverted_index: Record<string, number[]> | null;
  authorships: { author: { display_name: string } }[];
  primary_location: { source: { display_name: string } | null; landing_page_url: string | null } | null;
  open_access: { is_oa: boolean; oa_url: string | null } | null;
}

/** OpenAlex stores abstracts as word → positions; put the words back in order. */
export function abstractText(index: Record<string, number[]> | null): string {
  if (!index) return "";
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) for (const p of positions) words[p] = word;
  return words.filter(Boolean).join(" ");
}

const authorsOf = (w: Work) => {
  const names = w.authorships.map((a) => a.author.display_name);
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} et al.` : names.join(", ");
};

/** Works matching each query, most relevant first, without duplicates; only ones with an abstract. */
export async function searchWorks(queries: string[], perQuery = 8, fromYear?: number): Promise<Omit<Source, "n">[]> {
  const seen = new Set<string>();
  const out: Omit<Source, "n">[] = [];
  const key = process.env.OPENALEX_API_KEY;
  for (const q of queries.slice(0, 5)) {
    const url = new URL("https://api.openalex.org/works");
    url.searchParams.set("search", q.slice(0, 200));
    url.searchParams.set("per-page", String(perQuery));
    url.searchParams.set("filter", ["has_abstract:true", "type:article|review|book-chapter|preprint|dissertation", fromYear ? `from_publication_date:${fromYear}-01-01` : ""].filter(Boolean).join(","));
    url.searchParams.set("select", "id,doi,title,publication_year,cited_by_count,abstract_inverted_index,authorships,primary_location,open_access");
    if (key) url.searchParams.set("api_key", key);
    const res = await fetch(url, { headers: { "user-agent": "lode-os (https://github.com/ahmedmetered/lode-os)" }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) {
      if (res.status === 429) throw new Error("openalex_rate");
      continue;
    }
    const body = (await res.json()) as { results: Work[] };
    for (const w of body.results) {
      if (!w.title || seen.has(w.id)) continue;
      seen.add(w.id);
      const abstract = abstractText(w.abstract_inverted_index);
      if (abstract.length < 200) continue;
      out.push({
        title: w.title, authors: authorsOf(w), year: w.publication_year, venue: w.primary_location?.source?.display_name ?? "",
        doi: w.doi, url: w.doi ?? w.primary_location?.landing_page_url ?? null, cited_by: w.cited_by_count,
        open_access: Boolean(w.open_access?.is_oa), abstract: abstract.slice(0, 2500),
      });
    }
  }
  return out;
}
