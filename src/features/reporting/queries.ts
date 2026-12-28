import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
} from "@tanstack/react-query";
import { browserApi } from "@/lib/api/browser";
import { joinPages, nextPage } from "@/lib/query/pages";
import { getMyReport, getReport } from "./api";
import type { MyReportQuery, Report, ReportFilter } from "./types";

export const reportKeys = {
  all: ["reports"] as const,
  report: (query: ReportFilter) => [...reportKeys.all, "all-users", query] as const,
  mine: (query: MyReportQuery) => [...reportKeys.all, "mine", query] as const,
};

/**
 * The people loaded so far, under the newest summary. Every page repeats the summary over all the
 * selected people, so it does not depend on how far one has scrolled.
 */
function selectReport({ pages }: InfiniteData<Report, number>) {
  const { range, summary } = pages[pages.length - 1]!;
  return {
    range,
    summary,
    users: joinPages(
      pages.map((page) => page.users),
      (row) => row.user.id,
    ),
  };
}

// Counts change as people answer: no ETag, and only briefly fresh.
export const reportQueries = {
  report: (query: ReportFilter) =>
    infiniteQueryOptions({
      queryKey: reportKeys.report(query),
      queryFn: ({ pageParam }) => getReport(browserApi, { ...query, page: pageParam }),
      initialPageParam: 1,
      getNextPageParam: (last) => nextPage(last.users),
      select: selectReport,
      placeholderData: keepPreviousData,
      staleTime: 30_000,
    }),
  mine: (query: MyReportQuery) =>
    queryOptions({
      queryKey: reportKeys.mine(query),
      queryFn: () => getMyReport(browserApi, query),
      placeholderData: keepPreviousData,
      staleTime: 30_000,
    }),
};

export const useReport = (query: ReportFilter, enabled: boolean) =>
  useInfiniteQuery({ ...reportQueries.report(query), enabled });
export const useMyReport = (query: MyReportQuery, enabled: boolean) =>
  useQuery({ ...reportQueries.mine(query), enabled });
