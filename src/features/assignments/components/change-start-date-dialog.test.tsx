import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query/query-client";
import { todayIso } from "../utils";
import { ChangeStartDateDialog } from "./change-start-date-dialog";

const backend = vi.hoisted(() => ({ sent: [] as unknown[], assignment: {} as object }));
vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("../api", async (original) => ({
  ...(await original<typeof import("../api")>()),
  previewDueDates: async () => ({ due_dates: ["2099-01-05"] }),
  getAssignment: async () => ({ data: backend.assignment, etag: '"v1"' }),
  updateAssignment: async (_api: unknown, id: string, etag: string, body: unknown) => {
    backend.sent.push({ id, etag, body });
    return { data: { ...backend.assignment, next_due_dates: ["2099-01-05"] }, etag: '"v2"' };
  },
}));

beforeEach(() => {
  backend.sent = [];
  backend.assignment = {
    id: "a1",
    user: { id: "u1", first_name: "Ravi", last_name: "K", status: "ACTIVE" },
    task: { id: "t1", name: "Gym", type: "YES_NO", status: "ACTIVE" },
    frequency: "WEEKLY",
    weekdays: ["MON", "THU"],
    start_date: "2026-09-01",
    end_date: "2099-06-30",
    status: "ACTIVE",
  };
});
afterEach(cleanup);

describe("Change start date (contract §8b)", () => {
  it("sends the new date with the same schedule and the version it read", async () => {
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={makeQueryClient()}>
        <ChangeStartDateDialog assignmentId="a1" onClose={onClose} />
      </QueryClientProvider>,
    );
    const input = await screen.findByLabelText("New start date");
    expect(input).toHaveValue(todayIso());
    expect(screen.getByText(/Weekly \(Mon, Thu\), from/)).toHaveTextContent("01 Sep 2026");
    expect(screen.getByText(/pending Todo will be replaced/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "2099-07-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("On or before the end date")).toBeInTheDocument();
    expect(backend.sent).toEqual([]);

    fireEvent.change(input, { target: { value: "2099-01-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(backend.sent).toEqual([
      {
        id: "a1",
        etag: '"v1"',
        body: { frequency: "WEEKLY", weekdays: ["MON", "THU"], start_date: "2099-01-01" },
      },
    ]);
  });
});
