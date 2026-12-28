import type { InfiniteData } from "@tanstack/react-query";
import { toUserMessage } from "@/lib/api";

// Lists that grow as one scrolls: the backend still sends one page at a time (page, page_size), and
// each page is added below the ones already shown.

type LoadedPage<T> = { items: T[]; total: number };

/** The paging part of `infiniteQueryOptions`, for a response with `page` and `total_pages`. */
export const nextPage = (last: { page: number; total_pages: number }) =>
  last.page < last.total_pages ? last.page + 1 : undefined;

/**
 * The pages loaded so far as one list. A list that changed between two page loads can send the same
 * row twice; it is shown once. `total` is the newest page's: the server's latest count.
 */
export function joinPages<T>(pages: readonly LoadedPage<T>[], getId: (item: T) => string) {
  const byId = new Map(pages.flatMap((page) => page.items).map((item) => [getId(item), item]));
  return { items: [...byId.values()], total: pages.at(-1)?.total ?? 0 };
}

/** `select` for a list whose rows have an `id`. One function for all, so the rows stay stable. */
export const selectRows = <T extends { id: string }>(data: InfiniteData<LoadedPage<T>, number>) =>
  joinPages(data.pages, (item) => item.id);

/** The loaded pages without these rows; every page's total drops by all that left. */
export function removeFromPages<T extends { id: string }, P extends LoadedPage<T>>(
  pages: readonly P[],
  ids: ReadonlySet<string>,
): P[] {
  const removed = joinPages<T>(pages, (item) => item.id).items.filter((i) => ids.has(i.id)).length;
  return pages.map((page) => ({
    ...page,
    items: page.items.filter((item) => !ids.has(item.id)),
    total: page.total - removed,
  }));
}

type PagedQuery = {
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isPlaceholderData: boolean;
  isError: boolean;
  isFetchNextPageError: boolean;
  error: unknown;
  fetchNextPage: () => Promise<unknown>;
  refetch: () => Promise<unknown>;
};

/** Reading the list again, as opposed to adding its next page. */
export const isRefreshing = (query: PagedQuery) => query.isFetching && !query.isFetchingNextPage;

/** What `LoadMore` needs to know about a list. */
export const loadMoreProps = (query: PagedQuery) => ({
  hasMore: query.hasNextPage,
  loading: query.isFetchingNextPage,
  // Not during a refresh, or while the previous filter's rows are still shown.
  paused: query.isFetching || query.isPlaceholderData,
  error: query.isError ? toUserMessage(query.error) : null,
  onLoadMore: () => void query.fetchNextPage(),
  // After a failed refresh the loaded pages may be out of date: read them again first.
  onRetry: () => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()),
});
