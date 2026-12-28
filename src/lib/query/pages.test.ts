import { describe, expect, it } from "vitest";
import { joinPages, nextPage, removeFromPages } from "./pages";

const byId = (item: { id: string }) => item.id;

describe("a list's loaded pages", () => {
  const page = (total: number, ...ids: string[]) => ({ total, items: ids.map((id) => ({ id })) });
  it("joins pages in order, showing a repeated row once, with the newest total", () => {
    expect(joinPages([page(5, "a", "b"), page(4, "b", "c")], byId)).toEqual({
      items: [{ id: "a" }, { id: "b" }, { id: "c" }],
      total: 4,
    });
    expect(joinPages([], byId)).toEqual({ items: [], total: 0 });
  });
  it("removes answered rows from every page and lowers every total by all of them", () => {
    const pages = [page(5, "a", "b"), page(5, "c", "d")];
    expect(removeFromPages(pages, new Set(["a", "d", "elsewhere"]))).toEqual([
      page(3, "b"),
      page(3, "c"),
    ]);
  });
});

describe("nextPage", () => {
  it("asks for the following page until the last one", () => {
    expect(nextPage({ page: 1, total_pages: 3 })).toBe(2);
    expect(nextPage({ page: 3, total_pages: 3 })).toBeUndefined();
    expect(nextPage({ page: 1, total_pages: 0 })).toBeUndefined(); // an empty list
  });
});
