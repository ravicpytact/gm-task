import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query/query-client";
import { useReport } from "./queries";

vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("./api", () => ({
  getMyReport: vi.fn(),
  getReport: async (_api: unknown, { page = 1 }) => ({
    range: { range_type: "DAY" },
    summary: [{ frequency: "DAILY", total: 25 }], // over everyone, on every page
    users: {
      items: Array.from({ length: page === 1 ? 20 : 5 }, (_, i) => ({
        user: { id: `u${(page - 1) * 20 + i + 1}` },
      })),
      page,
      total: 25,
      total_pages: 2,
    },
  }),
}));
afterEach(cleanup);

describe("the all-users report while scrolling", () => {
  it("adds people below and keeps one summary over everyone", async () => {
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useReport({ page_size: 20 }, true), { wrapper });
    await waitFor(() => expect(result.current.data?.users.items).toHaveLength(20));
    const summary = result.current.data?.summary;
    await act(() => result.current.fetchNextPage());
    await waitFor(() => expect(result.current.data?.users.items).toHaveLength(25));
    expect(result.current.data?.users.total).toBe(25);
    expect(result.current.data?.summary).toEqual(summary);
    expect(result.current.hasNextPage).toBe(false);
  });
});
