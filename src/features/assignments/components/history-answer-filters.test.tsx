import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query/query-client";
import type { HistoryAnswerParams } from "../utils";
import { HistoryAnswerFilters } from "./history-answer-filters";

vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("@/features/activities/api", async (original) => ({
  ...(await original<object>()),
  listTaskTypes: async () => ({ items: [] }),
}));

beforeEach(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

const onChange = vi.fn();
function Filters() {
  const [params, setParams] = useState<HistoryAnswerParams>({ type: null, answer: null });
  return (
    <QueryClientProvider client={makeQueryClient()}>
      <HistoryAnswerFilters
        {...params}
        onChange={(c) => {
          onChange(c);
          setParams((p) => ({ ...p, ...c }));
        }}
      />
    </QueryClientProvider>
  );
}
const choose = async (label: string, option: string) => {
  await userEvent.click(screen.getByRole("combobox", { name: label }));
  await userEvent.click(screen.getByRole("option", { name: option }));
};

describe("history by answer type (contract §4)", () => {
  it("asks for the answer only for Yes-No, and forgets it with another type", async () => {
    render(<Filters />);
    expect(screen.queryByRole("combobox", { name: "Answer" })).not.toBeInTheDocument();
    await choose("Type", "Yes-No");
    await choose("Answer", "No");
    expect(onChange).toHaveBeenLastCalledWith({ answer: "NO" });
    await choose("Type", "Food");
    expect(onChange).toHaveBeenLastCalledWith({ type: "FOOD", answer: null });
    expect(screen.queryByRole("combobox", { name: "Answer" })).not.toBeInTheDocument();
  });
});
