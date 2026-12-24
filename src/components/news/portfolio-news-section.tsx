import { AlertTriangle, KeyRound, Newspaper, Tags, Upload } from "lucide-react";
import Link from "next/link";

import { NewsFeed } from "@/components/news/news-feed";
import { RetryNewsButton } from "@/components/news/retry-news-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getPortfolioNews } from "@/lib/portfolio/news/queries";

const MAX_NAMES = 5;

/** "A, B, and C", or "A, B, C, D, E, and 15 more". */
function names(securities: { name: string }[]) {
  const shown = securities.slice(0, MAX_NAMES).map((security) => security.name);
  const rest = securities.length - shown.length;
  return new Intl.ListFormat("en-US").format(rest > 0 ? [...shown, `${rest} more`] : shown);
}

/** Fetches news for every holding, so it streams in behind a Suspense boundary. */
export async function PortfolioNewsSection({ profileId }: { profileId: string }) {
  const news = await getPortfolioNews(profileId);

  if (news.state === "no-holdings") {
    return (
      <EmptyState
        icon={Upload}
        title="No holdings yet"
        description="Import a Tickertape CSV to see news for the securities you hold."
        action={{ label: "Import CSV", href: "/import" }}
      />
    );
  }

  if (news.state === "no-key") {
    return (
      <EmptyState
        icon={KeyRound}
        title="News is not set up"
        description="Add a free FINNHUB_API_KEY to the server environment to see company news."
      />
    );
  }

  const { items, loaded, withoutTicker, delayed, failed, readAt } = news;
  const notLoaded = [...delayed, ...failed];

  if (loaded.length === 0 && notLoaded.length === 0) {
    return (
      <EmptyState
        icon={Tags}
        title="No tickers yet"
        description="News is looked up by ticker, and none of your holdings has one."
        action={{ label: "Add tickers", href: "/securities/mapping" }}
      />
    );
  }

  return (
    <div className="grid gap-4">
      {notLoaded.length > 0 ? (
        <Alert className="border-warning/50">
          <AlertTriangle className="text-warning" />
          <AlertTitle>
            News for {notLoaded.length} {notLoaded.length === 1 ? "security" : "securities"} did not load
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {delayed.length > 0 ? `Finnhub's limit per minute was reached for ${names(delayed)}. Try again in a minute. ` : ""}
              {failed.length > 0 ? `Finnhub did not answer for ${names(failed)}.` : ""}
            </span>
            <RetryNewsButton />
          </AlertDescription>
        </Alert>
      ) : null}

      {withoutTicker.length > 0 ? (
        <Alert className="border-warning/50">
          <AlertTriangle className="text-warning" />
          <AlertTitle>
            {withoutTicker.length} {withoutTicker.length === 1 ? "security" : "securities"} skipped: no ticker
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>News is looked up by ticker. Add one for {names(withoutTicker)}.</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/securities/mapping">Add tickers</Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {items.length > 0 ? (
        <NewsFeed items={items} securities={loaded} readAt={readAt} />
      ) : loaded.length > 0 ? (
        <EmptyState
          icon={Newspaper}
          title="No news"
          description="Finnhub has no headlines from the last two weeks for the securities it answered for."
        />
      ) : null}
    </div>
  );
}
