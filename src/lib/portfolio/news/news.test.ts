import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { FINNHUB_API_KEY: "test" } }));
vi.mock("@/lib/portfolio/securities/queries", () => ({ listHeldSecurities: vi.fn() }));

const { mapWithConcurrency, mergeNews } = await import("@/lib/portfolio/news/news-feed");
const { createRequestBudget } = await import("@/lib/portfolio/news/request-budget");
const { getPortfolioNews } = await import("@/lib/portfolio/news/queries");
const { listHeldSecurities } = await import("@/lib/portfolio/securities/queries");

const security = (ticker: string) => ({ id: ticker.toLowerCase(), name: `${ticker} Inc`, ticker });
const article = (id: string, minute: number, headline = `Headline ${id}`) => ({
  id,
  headline,
  source: "Reuters",
  url: `https://example.com/${id}`,
  summary: null,
  publishedAt: new Date(Date.UTC(2026, 11, 1, 0, minute)).toISOString(),
});

describe("mergeNews", () => {
  it("combines securities into one feed, newest first", () => {
    const feed = mergeNews([
      { security: security("AAA"), news: [article("1", 30), article("2", 10)] },
      { security: security("BBB"), news: [article("3", 20)] },
    ]);

    expect(feed.map((item) => item.id)).toEqual(["1", "3", "2"]);
  });

  it("shows a shared article once, labelled with every security", () => {
    const feed = mergeNews([
      { security: security("AAA"), news: [article("1", 30)] },
      { security: security("BBB"), news: [article("1", 30), article("2", 10)] },
    ]);

    expect(feed.map((item) => [item.id, item.securities.map((s) => s.ticker)])).toEqual([
      ["1", ["AAA", "BBB"]],
      ["2", ["BBB"]],
    ]);
  });

  it("keeps different articles that share a headline", () => {
    const feed = mergeNews([
      { security: security("AAA"), news: [article("1", 30, "Top gainers today")] },
      { security: security("BBB"), news: [article("2", 10, "Top gainers today")] },
    ]);

    expect(feed).toHaveLength(2);
  });

  it("limits each security, but keeps every label on an article another security needs", () => {
    const feed = mergeNews(
      [
        { security: security("BIG"), news: [article("1", 50), article("2", 40), article("3", 30)] },
        { security: security("TINY"), news: [article("3", 30)] },
      ],
      1,
    );

    expect(feed.map((item) => [item.id, item.securities.map((s) => s.ticker)])).toEqual([
      ["1", ["BIG"]],
      ["3", ["BIG", "TINY"]],
    ]);
  });

  it("returns an empty feed for no news", () => {
    expect(mergeNews([])).toEqual([]);
    expect(mergeNews([{ security: security("AAA"), news: [] }])).toEqual([]);
  });
});

describe("mapWithConcurrency", () => {
  it("keeps the order and never exceeds the limit", async () => {
    let running = 0;
    let most = 0;
    const results = await mapWithConcurrency([5, 1, 3, 2, 4], 2, async (n) => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, n));
      running -= 1;
      return n * 10;
    });

    expect(results).toEqual([50, 10, 30, 20, 40]);
    expect(most).toBe(2);
  });
});

describe("createRequestBudget", () => {
  const create = () => createRequestBudget({ limit: 2, windowMs: 1000, freshMs: 10_000 });

  it("stops at the limit until the window has passed", () => {
    const budget = create();

    expect([budget.take("a", 0), budget.take("b", 10), budget.take("c", 20)]).toEqual([true, true, false]);
    expect(budget.take("c", 1001)).toBe(true);
  });

  it("does not charge for answers that are still cached", () => {
    const budget = create();
    budget.take("a", 0);
    budget.answered("a", 0);

    expect([budget.take("a", 1), budget.take("a", 2), budget.take("b", 3), budget.take("c", 4)]).toEqual([true, true, true, false]);
    expect(budget.take("a", 5)).toBe(true);
  });

  it("holds new requests after a 429 but still allows cached ones", () => {
    const budget = create();
    budget.take("a", 0);
    budget.answered("a", 0);
    budget.pause(10);

    expect([budget.take("a", 20), budget.take("b", 20), budget.take("b", 1010)]).toEqual([true, false, true]);
  });
});

describe("getPortfolioNews", () => {
  afterEach(() => vi.unstubAllGlobals());

  const hold = (...tickers: (string | null)[]) =>
    vi.mocked(listHeldSecurities).mockResolvedValue(
      tickers.map((ticker, i) => ({ id: `s${i}`, name: `Security ${i}`, ticker, type: "STOCK" as const })),
    );

  it("reports a profile with no holdings", async () => {
    hold();
    expect(await getPortfolioNews("p1")).toEqual({ state: "no-holdings" });
  });

  it("survives a failing security, reports a limited one, and skips one with no ticker", async () => {
    hold("GOOD", "DOWN", null, "BUSY");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: URL) => {
        const symbol = url.searchParams.get("symbol");
        if (symbol === "DOWN") throw new Error("network");
        if (symbol === "BUSY") return new Response("", { status: 429 });
        return Response.json([{ id: 1, headline: "Good news", source: "Reuters", url: "https://example.com/1", datetime: 1_798_000_000 }]);
      }),
    );

    expect(await getPortfolioNews("p1")).toMatchObject({
      state: "ok",
      items: [{ headline: "Good news", securities: [{ ticker: "GOOD" }] }],
      loaded: [{ id: "s0" }],
      failed: [{ id: "s1" }],
      withoutTicker: [{ id: "s2" }],
      delayed: [{ id: "s3" }],
    });
  });
});
