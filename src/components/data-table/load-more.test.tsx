import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoadMore } from "./load-more";

// jsdom has no IntersectionObserver: this one reports only when a test scrolls to the end.
let reachEnd: (() => void) | null = null;

beforeEach(() => {
  reachEnd = null;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        reachEnd = () => this.callback([{ isIntersecting: true }]);
      }
      disconnect() {
        reachEnd = null;
      }
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(props: Partial<ComponentProps<typeof LoadMore>> = {}) {
  const onLoadMore = vi.fn();
  const onRetry = vi.fn();
  render(
    <LoadMore
      shown={20}
      total={53}
      hasMore
      loading={false}
      paused={false}
      error={null}
      onLoadMore={onLoadMore}
      onRetry={onRetry}
      {...props}
    />,
  );
  return { onLoadMore, onRetry };
}

describe("LoadMore", () => {
  it("loads the next page when its end is reached", () => {
    const { onLoadMore } = setup();
    expect(screen.getByText("Showing 20 of 53")).toBeInTheDocument();
    expect(onLoadMore).not.toHaveBeenCalled();
    act(() => reachEnd?.());
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a page is loading", { loading: true }],
    ["the list is refreshing", { paused: true }],
    ["everything is shown", { hasMore: false, shown: 53 }],
    ["the last load failed", { error: "No connection." }],
  ])("does not load by scrolling while %s", (_when, props) => {
    setup(props);
    expect(reachEnd).toBeNull();
  });

  it("offers a retry after a failure", async () => {
    const { onRetry, onLoadMore } = setup({ error: "No connection." });
    expect(screen.getByRole("alert")).toHaveTextContent("No connection.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onLoadMore).not.toHaveBeenCalled();
  });
});
