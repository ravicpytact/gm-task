"use client";

import { RotateCw } from "lucide-react";
import { useEffect, useEffectEvent, useRef } from "react";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";

/** How far before the end of the list the next page starts loading. */
const AHEAD = "400px";

/**
 * The end of a list that grows as one scrolls: "Showing 40 of 53", and the next page loads when this
 * comes near the screen. The button does the same by hand. A failed load keeps the rows and waits
 * for "Try again", so it never retries in a loop.
 */
export function LoadMore({
  shown,
  total,
  hasMore,
  loading,
  paused,
  error,
  onLoadMore,
  onRetry,
}: {
  shown: number;
  total: number;
  hasMore: boolean;
  loading: boolean;
  /** Another load is running: don't start one by scrolling. */
  paused: boolean;
  error: string | null;
  onLoadMore: () => void;
  onRetry: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const loadMore = useEffectEvent(onLoadMore);
  const active = hasMore && !loading && !paused && error === null;

  // Watching starts again after each page, so a page too short to fill the screen loads the next.
  useEffect(() => {
    const element = ref.current;
    if (!active || !element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: `0px 0px ${AHEAD} 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [active]);

  if (!hasMore && error === null && total === 0) return null;
  return (
    <div ref={ref} className="flex flex-col items-center gap-2 py-2">
      {error !== null ? (
        <>
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
          <Button variant="outline" size="sm" onClick={onRetry} disabled={paused}>
            <RotateCw aria-hidden /> Try again
          </Button>
        </>
      ) : hasMore ? (
        <Button variant="outline" size="sm" onClick={onLoadMore} disabled={loading || paused}>
          {loading ? "Loading…" : "Load more"}
        </Button>
      ) : null}
      <p className="type-caption" aria-live="polite">
        Showing {formatNumber(shown)} of {formatNumber(total)}
      </p>
    </div>
  );
}
