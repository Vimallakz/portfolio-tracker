import type { NewsItem } from "@/lib/market-data/finnhub";

/** Keeps a heavily covered company from drowning out the rest of the portfolio. */
export const NEWS_PER_SECURITY = 10;

export type NewsSecurity = { id: string; name: string; ticker: string };

export type FeedItem = Pick<NewsItem, "id" | "headline" | "source" | "url" | "publishedAt"> & {
  /** Every held security the article was returned for, in portfolio order. */
  securities: NewsSecurity[];
};

/**
 * One feed, newest first. An article returned for several securities appears
 * once with all of them; Finnhub gives it the same id for each. The limit is
 * applied after merging, so an article kept for one security still names the
 * others: it stays if it is among the newest `perSecurity` of any of them.
 */
export function mergeNews(
  results: { security: NewsSecurity; news: NewsItem[] }[],
  perSecurity = NEWS_PER_SECURITY,
): FeedItem[] {
  const byId = new Map<string, FeedItem>();

  for (const { security, news } of results) {
    for (const { id, headline, source, url, publishedAt } of news) {
      const existing = byId.get(id);

      if (!existing) {
        byId.set(id, { id, headline, source, url, publishedAt, securities: [security] });
      } else if (!existing.securities.some((s) => s.id === security.id)) {
        existing.securities.push(security);
      }
    }
  }

  const seen = new Map<string, number>();

  return [...byId.values()]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
    .filter((item) => {
      const ranks = item.securities.map((security) => {
        const rank = (seen.get(security.id) ?? 0) + 1;
        seen.set(security.id, rank);
        return rank;
      });
      return ranks.some((rank) => rank <= perSecurity);
    });
}

/** Runs `task` over the items, at most `concurrency` at a time, keeping their order. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}
