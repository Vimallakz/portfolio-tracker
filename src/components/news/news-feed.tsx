"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { formatRelativeTime } from "@/lib/format/date";
import type { FeedItem, NewsSecurity } from "@/lib/portfolio/news/news-feed";

const PAGE_SIZE = 30;

export function NewsFeed({
  items,
  securities,
  readAt,
}: {
  items: FeedItem[];
  securities: NewsSecurity[];
  /** Relative times are measured from here, so the server and browser agree. */
  readAt: string;
}) {
  const id = useId();
  const [securityId, setSecurityId] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);

  // A security can leave the list when the page refreshes; fall back to all.
  const selected = securities.find((security) => security.id === securityId);
  const matching = selected ? items.filter((item) => item.securities.some((s) => s.id === selected.id)) : items;
  const visible = matching.slice(0, limit);
  const now = new Date(readAt);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-72">
          <Label htmlFor={id} className="sr-only">
            Filter by security
          </Label>
          <NativeSelect
            id={id}
            value={selected?.id ?? ""}
            onChange={(event) => {
              setSecurityId(event.target.value);
              setLimit(PAGE_SIZE);
            }}
          >
            <option value="">All securities</option>
            {securities
              .toSorted((a, b) => a.name.localeCompare(b.name))
              .map((security) => (
                <option key={security.id} value={security.id}>
                  {security.name} ({security.ticker})
                </option>
              ))}
          </NativeSelect>
        </div>
        <p className="text-muted-foreground text-xs" aria-live="polite">
          {matching.length} {matching.length === 1 ? "headline" : "headlines"}
        </p>
      </div>

      <Card>
        <CardContent>
          {visible.length === 0 ? (
            <p className="text-muted-foreground text-sm">No headlines for {selected?.name} in the last two weeks.</p>
          ) : (
            <ul className="divide-y">
              {visible.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group hover:text-primary flex items-start gap-1.5 text-sm font-medium"
                  >
                    <span className="line-clamp-2">{item.headline}</span>
                    <ExternalLink
                      className="text-muted-foreground mt-0.5 size-3 shrink-0 opacity-0 group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </a>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {item.securities.map((security) => (
                      <Badge key={security.id} asChild variant="secondary">
                        <Link href={`/securities/${security.id}`} title={security.name} prefetch={false}>
                          {security.ticker}
                        </Link>
                      </Badge>
                    ))}
                    <p className="text-muted-foreground text-xs">
                      {item.source ? `${item.source} · ` : ""}
                      <time dateTime={item.publishedAt}>{formatRelativeTime(item.publishedAt, now)}</time>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {matching.length > limit ? (
        <Button variant="outline" className="justify-self-center" onClick={() => setLimit(limit + PAGE_SIZE)}>
          Show more
        </Button>
      ) : null}
    </div>
  );
}
