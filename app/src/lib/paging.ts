// The database API returns at most 1,000 rows per request, silently. Anything that must see
// every row (what is still in use, a full export) reads page by page.
const PAGE = 1000;

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Every row of a query. `page` must order by a unique column, so pages don't overlap or skip. */
export async function everyRow<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw new Error(error.message);
    if (!data?.length) return out;
    out.push(...data);
  }
}
