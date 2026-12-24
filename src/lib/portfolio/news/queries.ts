import { fetchAllCompanyNews, isFinnhubEnabled, NEWS_REVALIDATE_SECONDS, type NewsFetchResult } from "@/lib/market-data/finnhub";
import { type FeedItem, mapWithConcurrency, mergeNews, type NewsSecurity } from "@/lib/portfolio/news/news-feed";
import { createRequestBudget } from "@/lib/portfolio/news/request-budget";
import { listHeldSecurities } from "@/lib/portfolio/securities/queries";

const CONCURRENCY = 5;

/** Finnhub's free plan allows 60 calls a minute; the rest is left for quotes and ratings. */
const budget = createRequestBudget({ limit: 40, windowMs: 60 * 1000, freshMs: NEWS_REVALIDATE_SECONDS * 1000 });

type SecurityName = { id: string; name: string };

export type PortfolioNews =
  | { state: "no-holdings" }
  | { state: "no-key" }
  | {
      state: "ok";
      items: FeedItem[];
      /** Securities whose news was read, in portfolio order. */
      loaded: NewsSecurity[];
      withoutTicker: SecurityName[];
      /** Held back by the rate limit; a reload in a minute picks them up. */
      delayed: SecurityName[];
      failed: SecurityName[];
      /** ISO timestamp the relative times are measured from. */
      readAt: string;
    };

async function readNews(ticker: string, now: Date): Promise<NewsFetchResult> {
  // The request holds the date, so a new day is a new cache entry.
  const key = `${ticker}:${now.toISOString().slice(0, 10)}`;

  if (!budget.take(key)) return { status: "rate-limited" };

  const result = await fetchAllCompanyNews(ticker, now);
  if (result.status === "ok") budget.answered(key);
  if (result.status === "rate-limited") budget.pause();
  return result;
}

/** News for every security in the profile's latest snapshot. A failed security never throws. */
export async function getPortfolioNews(profileId: string): Promise<PortfolioNews> {
  const held = await listHeldSecurities(profileId);

  if (held.length === 0) return { state: "no-holdings" };
  if (!isFinnhubEnabled()) return { state: "no-key" };

  const now = new Date();
  const withTicker = held.flatMap(({ id, name, ticker }) => (ticker ? [{ id, name, ticker }] : []));
  const results = await mapWithConcurrency(withTicker, CONCURRENCY, async (security) => ({
    security,
    result: await readNews(security.ticker, now),
  }));

  const loaded = results.flatMap(({ security, result }) => (result.status === "ok" ? [{ security, news: result.news }] : []));
  const withStatus = (status: NewsFetchResult["status"]) =>
    results.filter(({ result }) => result.status === status).map(({ security }) => security);

  return {
    state: "ok",
    items: mergeNews(loaded),
    loaded: loaded.map(({ security }) => security),
    withoutTicker: held.filter((security) => !security.ticker).map(({ id, name }) => ({ id, name })),
    delayed: withStatus("rate-limited"),
    failed: withStatus("failed"),
    readAt: now.toISOString(),
  };
}
