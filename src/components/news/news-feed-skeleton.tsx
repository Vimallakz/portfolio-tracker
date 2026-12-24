import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function NewsFeedSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-4">
      <Skeleton className="h-10 sm:w-72 md:h-8" />
      <Card>
        <CardContent className="grid gap-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
