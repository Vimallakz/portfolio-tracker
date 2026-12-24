import { Suspense } from "react";

import { NewsFeedSkeleton } from "@/components/news/news-feed-skeleton";
import { PortfolioNewsSection } from "@/components/news/portfolio-news-section";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { getProfileContext } from "@/lib/profiles/profile-context";

export const metadata = { title: "News | Portfolio Intelligence" };

export default async function NewsPage() {
  const { activeProfile } = await getProfileContext();

  if (!activeProfile) {
    return (
      <>
        <PageHeader title="News" />
        <EmptyState
          title="No profile yet"
          description="Create a profile to start tracking a portfolio."
          action={{ label: "Create profile", href: "/settings/profile" }}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="News"
        description={`Headlines from the last two weeks for the securities ${activeProfile.name} holds, via Finnhub.`}
      />
      <Suspense key={activeProfile.id} fallback={<NewsFeedSkeleton />}>
        <PortfolioNewsSection profileId={activeProfile.id} />
      </Suspense>
    </>
  );
}
