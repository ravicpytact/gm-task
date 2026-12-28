import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query/query-client";
import { useAnswerTodos, useMyTodos } from "./queries";

// A small backend: pending Todos in order, read by page number; an answered Todo is gone, so every
// later Todo moves up, as in the real one.
const backend = vi.hoisted(() => ({ pending: [] as string[] }));
vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  listMyTodos: async (_api: unknown, { page = 1, page_size = 20 }) => ({
    items: backend.pending.slice((page - 1) * page_size, page * page_size).map((id) => ({ id })),
    page,
    page_size,
    total: backend.pending.length,
    total_pages: Math.ceil(backend.pending.length / page_size),
  }),
  answerTodo: async (_api: unknown, id: string) => {
    backend.pending = backend.pending.filter((other) => other !== id);
  },
}));

const ids = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `t${from + i}`);

beforeEach(() => {
  backend.pending = ids(1, 53);
});
afterEach(cleanup);

function setup() {
  const client = makeQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(
    () => ({ todos: useMyTodos({ page_size: 20 }), answer: useAnswerTodos() }),
    { wrapper },
  );
  const list = () => result.current.todos.data ?? { items: [], total: 0 };
  return { result, shown: () => list().items.map((t) => t.id), total: () => list().total };
}

describe("the Todo list while scrolling (contract §2–3)", () => {
  it("adds 20 at a time until every Todo is shown", async () => {
    const { result, shown } = setup();
    await waitFor(() => expect(shown()).toEqual(ids(1, 20)));
    await act(() => result.current.todos.fetchNextPage());
    await waitFor(() => expect(shown()).toEqual(ids(1, 40)));
    await act(() => result.current.todos.fetchNextPage());
    await waitFor(() => expect(shown()).toEqual(ids(1, 53)));
    expect(result.current.todos.hasNextPage).toBe(false);
  });

  it("skips and repeats nothing after answers are submitted partway", async () => {
    const { result, shown, total } = setup();
    await waitFor(() => expect(shown()).toHaveLength(20));
    await act(() => result.current.todos.fetchNextPage());
    await waitFor(() => expect(shown()).toHaveLength(40));

    const answered = ["t1", "t2", "t25"];
    await act(() =>
      result.current.answer.mutateAsync(
        answered.map((id) => ({ id, body: { response_value: "YES", is_other: false } })),
      ),
    );
    await waitFor(() => expect(total()).toBe(50));
    await waitFor(() => expect(result.current.todos.isFetching).toBe(false));
    await act(() => result.current.todos.fetchNextPage());
    await waitFor(() => expect(shown()).toEqual(ids(1, 53).filter((id) => !answered.includes(id))));
  });

  it("shows the rest after every loaded Todo is answered", async () => {
    const { result, shown } = setup();
    await waitFor(() => expect(shown()).toHaveLength(20));
    await act(() =>
      result.current.answer.mutateAsync(
        ids(1, 20).map((id) => ({ id, body: { response_value: "NO", is_other: false } })),
      ),
    );
    await waitFor(() => expect(shown()).toEqual(ids(21, 40)));
  });
});
