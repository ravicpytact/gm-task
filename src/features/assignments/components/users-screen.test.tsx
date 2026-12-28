import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query/query-client";
import type { AssignmentListQuery } from "../types";
import { UsersScreen } from "./users-screen";

// The real User List, counts and pop-up; only the network and the session are replaced.
const backend = vi.hoisted(() => ({
  canRead: true,
  failCounts: false,
  listed: [] as unknown[],
}));
vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("@/lib/auth/client", () => ({
  Can: () => null,
  useCan: () => backend.canRead,
  useSession: () => ({ data: undefined }),
}));
vi.mock("@/features/users/api", async (original) => ({
  ...(await original<object>()),
  listRoles: async () => ({ items: [] }),
  listUsers: async () => ({
    items: ["Asha", "Ravi"].map((first_name) => ({
      id: first_name.toLowerCase(),
      first_name,
      last_name: "K",
      email: `${first_name.toLowerCase()}@example.com`,
      role: { id: "r", code: "USER", name: "User" },
      status: "ACTIVE",
      created_at: "2026-10-01T05:00:00Z",
    })),
    page: 1,
    page_size: 20,
    total: 2,
    total_pages: 1,
  }),
}));
vi.mock("@/features/activities/api", async (original) => ({
  ...(await original<object>()),
  listTaskTypes: async () => ({ items: [{ type: "FOOD", label: "Meal", options: [] }] }),
}));
vi.mock("../api", async (original) => ({
  ...(await original<typeof import("../api")>()),
  getActiveCounts: async () => {
    if (backend.failCounts) {
      const { ApiError } = await import("@/lib/api");
      throw new ApiError(400, "FAILED", "Failed", [], null, true);
    }
    // Ravi is missing: invited after the counts were read.
    return { items: [{ user_id: "asha", active_assignments: 1 }] };
  },
  listAssignments: async (_api: unknown, query: AssignmentListQuery) => {
    backend.listed.push(query);
    return {
      items: [
        {
          id: "a1",
          task: { id: "t1", name: "Lunch", type: "FOOD", status: "ACTIVE" },
          frequency: "WEEKLY",
          weekdays: ["MON", "THU"],
          start_date: "2026-10-01",
        },
      ],
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
    };
  },
}));

beforeEach(() => Object.assign(backend, { canRead: true, failCounts: false, listed: [] }));
afterEach(cleanup);

const setup = () =>
  render(
    <NuqsTestingAdapter>
      <QueryClientProvider client={makeQueryClient()}>
        <UsersScreen />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
const row = async (name: string) =>
  within(await screen.findByRole("row", { name: new RegExp(name) }));

describe("the Tasks column of the User List (users contract §1)", () => {
  it("opens a person's active tasks from their number; 0 opens nothing", async () => {
    setup();
    const count = (await row("Asha")).findByRole("button", { name: "1 active task of Asha K" });
    expect((await row("Ravi")).queryByRole("button", { name: /active task/ })).toBeNull();
    expect((await row("Ravi")).getByRole("cell", { name: "0" })).toBeInTheDocument();

    await userEvent.click(await count);
    const dialog = within(await screen.findByRole("dialog", { name: "Asha K" }));
    expect(await dialog.findByText("1 active task")).toBeInTheDocument();
    const task = within(dialog.getByRole("row", { name: /Lunch/ }));
    expect(task.getByText("Meal")).toBeInTheDocument();
    expect(task.getByText("Weekly (Mon, Thu)")).toBeInTheDocument();
    expect(task.getByText("01 Oct 2026")).toBeInTheDocument();
    expect(backend.listed[0]).toMatchObject({ user_id: "asha", status: "ACTIVE" });
  });

  it("keeps the list when the counts fail", async () => {
    backend.failCounts = true;
    setup();
    expect(await (await row("Asha")).findByLabelText("Couldn't load")).toBeInTheDocument();
  });

  it("has no Tasks column without permission to read everyone's assignments", async () => {
    backend.canRead = false;
    setup();
    await row("Asha");
    expect(screen.queryByRole("columnheader", { name: "Tasks" })).not.toBeInTheDocument();
  });
});
