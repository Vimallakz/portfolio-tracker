import { NewsFeedSkeleton } from "@/components/news/news-feed-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function NewsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading news">
      <div className="space-y-2 pb-6">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <NewsFeedSkeleton />
    </div>
  );
}
