import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query/query-client";
import { TaskListScreen } from "./task-list-screen";

// 45 tasks behind the real screen, query and table; only the network is replaced.
const backend = vi.hoisted(() => ({ failPage: 0 }));
vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("@/lib/auth/client", () => ({ Can: () => null, useCan: () => false }));
vi.mock("../api", async (original) => ({
  ...(await original<typeof import("../api")>()),
  listTaskTypes: async () => ({ items: [] }),
  listTasks: async (_api: unknown, { page = 1, page_size = 20, search = "" }) => {
    if (page === backend.failPage) {
      const { ApiError } = await import("@/lib/api");
      throw Object.assign(Object.create(ApiError.prototype), { status: 400, message: "Failed" });
    }
    const all = Array.from({ length: 45 }, (_, i) => ({
      id: `t${i + 1}`,
      name: `Task ${i + 1}`,
      description: null,
      type: "YES_NO",
      status: "ACTIVE",
      updated_at: "2026-10-01T05:00:00Z",
    })).filter((t) => t.name.includes(search));
    return {
      items: all.slice((page - 1) * page_size, page * page_size),
      page,
      page_size,
      total: all.length,
      total_pages: Math.ceil(all.length / page_size),
    };
  },
}));

beforeEach(() => {
  backend.failPage = 0;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const setup = (searchParams = "") =>
  render(
    <NuqsTestingAdapter searchParams={searchParams}>
      <QueryClientProvider client={makeQueryClient()}>
        <TaskListScreen />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
const rows = () => within(screen.getByRole("table")).getAllByRole("row").length - 1; // the header

describe("a list that grows (docs/04-design/README.md)", () => {
  it("adds the next tasks below until all are shown", async () => {
    setup();
    await screen.findByText("Showing 20 of 45");
    expect(rows()).toBe(20);
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Showing 40 of 45");
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Showing 45 of 45");
    expect(rows()).toBe(45);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("keeps the loaded tasks when the next ones fail, and tries again", async () => {
    backend.failPage = 2;
    setup();
    await screen.findByText("Showing 20 of 45");
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(rows()).toBe(20);
    backend.failPage = 0;
    await userEvent.click(retry);
    await screen.findByText("Showing 40 of 45");
  });

  it("starts from the search in the URL and ignores an old page number", async () => {
    setup("?search=Task 4&page=2");
    await screen.findByText("Showing 7 of 7"); // Task 4 and 40–45
  });
});
