import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { makeQueryClient } from "@/lib/query/query-client";
import type { AssignmentCreate, AvailableTasksQuery, AvailableUsersQuery } from "../types";
import { AssignTaskDialog, type AssignPreset } from "./assign-task-dialog";

// A small backend with the contract's rules: who can still get what, and assigning with skips.
const backend = vi.hoisted(() => ({
  tasks: [] as { id: string; name: string; type: string; status: string }[],
  users: [] as { id: string; first_name: string; last_name: string }[],
  /** "task:user" pairs already assigned. */
  owned: new Set<string>(),
  total: null as number | null,
  fail: { tasks: false, users: false },
  assignError: null as unknown,
  sent: [] as unknown[],
  taskQueries: [] as unknown[],
  userQueries: [] as unknown[],
}));
vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("@/features/activities", async (original) => ({
  ...(await original<typeof import("@/features/activities")>()),
  useTaskTypes: () => ({ data: { items: [{ type: "FOOD", label: "Meal" }] } }),
}));
vi.mock("../api", async (original) => {
  const { ApiError: Failure } = await import("@/lib/api");
  const failure = () => new Failure(400, "FAILED", "Failed", [], null, true);
  const page = <T,>(items: T[]) => ({
    items,
    page: 1,
    page_size: 50,
    total: backend.total ?? items.length,
    total_pages: 1,
  });
  // Those who have it all already are left out, or come last when a search asks for them too.
  const offer = <T,>(
    items: T[],
    assigned: (item: T) => boolean,
    query: { search?: string | null; include_assigned?: boolean },
  ) => {
    const free = items.filter((i) => !assigned(i)).map((i) => ({ ...i, already_assigned: false }));
    const taken = items.filter(assigned).map((i) => ({ ...i, already_assigned: true }));
    return query.search && query.include_assigned ? [...free, ...taken] : free;
  };
  return {
    ...(await original<typeof import("../api")>()),
    listAvailableTasks: async (_api: unknown, query: AvailableTasksQuery) => {
      backend.taskQueries.push(query);
      if (backend.fail.tasks) throw failure();
      const users = query.all_users
        ? backend.users.map((u) => u.id)
        : (query.user_ids?.split(",") ?? []);
      return page(
        offer(
          backend.tasks.filter(
            (t) =>
              (!query.type || t.type === query.type) &&
              (!query.search || t.name.includes(query.search)),
          ),
          (t) => users.length > 0 && users.every((u) => backend.owned.has(`${t.id}:${u}`)),
          query,
        ),
      );
    },
    listAvailableUsers: async (_api: unknown, query: AvailableUsersQuery) => {
      backend.userQueries.push(query);
      if (backend.fail.users) throw failure();
      const tasks = query.task_ids?.split(",") ?? [];
      return page(
        offer(
          backend.users.filter((u) => !query.search || u.first_name.includes(query.search)),
          (u) => tasks.length > 0 && tasks.every((t) => backend.owned.has(`${t}:${u.id}`)),
          query,
        ).map((u) => ({ ...u, email: `${u.id}@example.com`, status: "ACTIVE" })),
      );
    },
    previewDueDates: async () => ({ due_dates: ["2026-10-01"] }),
    assignTasks: async (_api: unknown, body: AssignmentCreate) => {
      backend.sent.push(body);
      if (backend.assignError) throw backend.assignError;
      const users = backend.users.filter((u) => body.all_users || body.user_ids?.includes(u.id));
      const pairs = (body.task_ids ?? []).flatMap((id) =>
        users.map((user) => ({ task: backend.tasks.find((t) => t.id === id)!, user })),
      );
      const has = (p: (typeof pairs)[number]) => backend.owned.has(`${p.task.id}:${p.user.id}`);
      const result = {
        created: pairs
          .filter((p) => !has(p))
          .map((p) => ({
            assignment_id: `${p.task.id}-${p.user.id}`,
            task_id: p.task.id,
            user_id: p.user.id,
            next_due_dates: ["2026-10-01"],
          })),
        skipped: pairs.filter(has).map((p) => ({
          task_id: p.task.id,
          task_name: p.task.name,
          user_id: p.user.id,
          first_name: p.user.first_name,
          last_name: p.user.last_name,
          reason: "ALREADY_ASSIGNED",
        })),
      };
      pairs.forEach((p) => backend.owned.add(`${p.task.id}:${p.user.id}`));
      return result;
    },
  };
});

const task = (id: string, name: string, type = "YES_NO") => ({ id, name, type, status: "ACTIVE" });
const user = (id: string, first_name: string) => ({ id, first_name, last_name: "K" });

beforeEach(() => {
  // jsdom lacks what the pickers use to open, size and scroll.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(backend, {
    tasks: [task("gym", "Gym"), task("lunch", "Lunch", "FOOD"), task("walk", "Walk")],
    users: [user("ravi", "Ravi"), user("asha", "Asha")],
    owned: new Set<string>(),
    total: null,
    fail: { tasks: false, users: false },
    assignError: null,
    sent: [],
    taskQueries: [],
    userQueries: [],
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(preset?: AssignPreset) {
  const client = makeQueryClient();
  const dialog = (
    <QueryClientProvider client={client}>
      <AssignTaskDialog onClose={() => {}} {...(preset ? { preset } : {})} />
    </QueryClientProvider>
  );
  return { me: userEvent.setup(), dialog, ...render(dialog) };
}
type Me = ReturnType<typeof userEvent.setup>;

const field = (label: "Tasks" | "Users") => screen.getByRole("combobox", { name: label });
const offered = () => screen.queryAllByRole("option").map((o) => o.textContent);
/** Opens a picker, checks what it offers, chooses, and closes it. */
async function choose(me: Me, label: "Tasks" | "Users", expected: string[], picks: string[]) {
  await me.click(field(label));
  await waitFor(() => {
    const names = offered();
    expect(names).toHaveLength(expected.length);
    expected.forEach((name, i) => expect(names[i]).toContain(name));
  });
  for (const name of picks) await me.click(screen.getByRole("option", { name: new RegExp(name) }));
  await me.keyboard("{Escape}");
}
async function chooseDaily(me: Me) {
  await me.click(screen.getByRole("combobox", { name: "Frequency" }));
  await me.click(screen.getByRole("option", { name: "Daily" }));
}
const submit = (name: string) => screen.getByRole("button", { name });

describe("Assign task dialog (contract §7)", () => {
  it("offers only users who still need a chosen task, and assigns every pair", async () => {
    backend.owned = new Set(["gym:ravi", "walk:ravi"]);
    const { me } = setup();
    expect(submit("Assign")).toBeInTheDocument();
    await choose(me, "Tasks", ["Gym", "Lunch", "Walk"], ["Gym", "Walk"]);
    await choose(me, "Users", ["Asha"], ["Asha"]);
    await chooseDaily(me);
    await me.click(submit("Assign 2 tasks to 1 user"));

    expect(await screen.findByText("Assigned 2 tasks to 1 user.")).toBeInTheDocument();
    expect(screen.getByText("Next: Thu 01 Oct")).toBeInTheDocument();
    expect(backend.sent).toEqual([
      expect.objectContaining({
        task_ids: ["gym", "walk"],
        user_ids: ["asha"],
        all_users: false,
        frequency: "DAILY",
        end_date: null,
      }),
    ]);
    expect(backend.sent[0]).not.toHaveProperty("task_id");
  });

  it("shows someone who already has the task when searched for, but not to choose", async () => {
    backend.owned = new Set(["gym:ravi"]);
    const { me } = setup();
    await choose(me, "Tasks", ["Gym", "Lunch", "Walk"], ["Gym"]);
    await me.click(field("Users"));
    await waitFor(() => expect(offered()).toHaveLength(1)); // only Asha, without a search
    await me.type(screen.getByPlaceholderText(/^Search/), "Ravi");
    const ravi = await screen.findByRole("option", { name: /Ravi/ }, { timeout: 5000 });
    expect(ravi).toHaveTextContent("Already assigned");
    expect(ravi).toHaveAttribute("aria-disabled", "true");
    await me.keyboard("{Enter}");
    expect(screen.queryByRole("button", { name: "Remove Ravi K" })).not.toBeInTheDocument();
  });

  it("offers only tasks a chosen user still needs, when users are chosen first", async () => {
    backend.owned = new Set(["gym:ravi"]);
    const { me } = setup();
    await choose(me, "Users", ["Ravi", "Asha"], ["Ravi"]);
    await choose(me, "Tasks", ["Lunch", "Walk"], []);
    // Asha still needs Gym, so it is offered for both.
    await choose(me, "Users", ["Ravi", "Asha"], ["Asha"]);
    await choose(me, "Tasks", ["Gym", "Lunch", "Walk"], []);
  });

  it("keeps choices the other side no longer offers, and names who was skipped", async () => {
    backend.owned = new Set(["gym:ravi"]);
    const { me } = setup();
    await choose(me, "Users", ["Ravi", "Asha"], ["Ravi", "Asha"]);
    await choose(me, "Tasks", ["Gym", "Lunch", "Walk"], ["Gym"]);
    await choose(me, "Users", ["Asha"], []); // Ravi has Gym: not offered, still chosen
    expect(screen.getByRole("button", { name: "Remove Ravi K" })).toBeInTheDocument();
    await choose(me, "Tasks", ["Gym", "Lunch", "Walk"], ["Lunch"]);
    await chooseDaily(me);
    await me.click(submit("Assign 2 tasks to 2 users"));

    expect(
      await screen.findByText("Made 3 new assignments. Skipped 1 already assigned:"),
    ).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Gym: Ravi K");
  });

  it("narrows the offered tasks by answer type, never the chosen ones", async () => {
    const { me } = setup();
    await choose(me, "Tasks", ["Gym", "Lunch", "Walk"], ["Gym"]);
    await me.click(screen.getByRole("combobox", { name: "Type" }));
    await me.click(screen.getByRole("option", { name: "Meal" })); // the backend's label for Food
    await choose(me, "Tasks", ["Lunch"], ["Lunch"]);
    expect(screen.getByRole("button", { name: "Remove Gym" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Lunch" })).toBeInTheDocument();
  });

  it("narrows tasks for all active users, and sends no list of users", async () => {
    backend.owned = new Set(["gym:ravi", "gym:asha", "walk:ravi"]);
    const { me } = setup();
    await me.click(screen.getByRole("checkbox", { name: "All active users" }));
    expect(field("Users")).toBeDisabled();
    await choose(me, "Tasks", ["Lunch", "Walk"], ["Lunch"]);
    expect(backend.taskQueries.at(-1)).toMatchObject({ all_users: true, user_ids: undefined });
    await chooseDaily(me);
    await me.click(submit("Assign 1 task to all active users"));
    expect(await screen.findByText("Assigned to 2 users.")).toBeInTheDocument();
    expect(backend.sent[0]).toMatchObject({ all_users: true, user_ids: null });
  });

  it("starts from a preset task, by name, and says when everyone has it", async () => {
    backend.owned = new Set(["gym:ravi", "gym:asha"]);
    const { me } = setup({ task: { id: "gym", name: "Gym" } });
    expect(screen.getByRole("button", { name: "Remove Gym" })).toBeInTheDocument();
    await me.click(field("Users"));
    expect(await screen.findByText("Everyone already has this task.")).toBeInTheDocument();
  });

  it("starts from a preset user, by name", async () => {
    backend.owned = new Set(["gym:ravi"]);
    const { me } = setup({ user: { id: "ravi", name: "Ravi K" } });
    expect(screen.getByRole("button", { name: "Remove Ravi K" })).toBeInTheDocument();
    await choose(me, "Tasks", ["Lunch", "Walk"], ["Walk"]);
    expect(submit("Assign 1 task to 1 user")).toBeInTheDocument();
  });

  it("refuses more than 20 tasks as soon as they are chosen, until one is removed", async () => {
    backend.tasks = Array.from({ length: 21 }, (_, i) =>
      task(`t${i}`, `Task ${"ABCDEFGHIJKLMNOPQRSTU"[i]}`),
    );
    const { me } = setup();
    const names = backend.tasks.map((t) => t.name);
    await choose(me, "Tasks", names, names);
    expect(
      await screen.findByText("Choose up to 20 tasks at a time. You chose 21."),
    ).toBeInTheDocument();
    await me.click(screen.getByRole("button", { name: "Remove Task A" }));
    await waitFor(() => expect(screen.queryByText(/^Choose up to 20/)).not.toBeInTheDocument());
  }, 30_000);

  it("goes to the first missing choice on submit", async () => {
    const { me } = setup();
    await me.click(submit("Assign"));
    expect(await screen.findByText("Choose at least one task")).toBeInTheDocument();
    await waitFor(() => expect(field("Tasks")).toHaveFocus());
  });

  it("says when there are more than it shows", async () => {
    backend.total = 120;
    setup();
    expect(
      await screen.findByText("Showing 3 of 120 tasks. Search to find the rest."),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Showing 2 of 120 users. Search to find the rest."),
    ).toBeInTheDocument();
  });

  it("offers to try again when the tasks can't be loaded", async () => {
    backend.fail.tasks = true;
    const { me } = setup();
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Couldn't load the tasks.");
    backend.fail.tasks = false;
    await me.click(within(notice).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    await choose(me, "Tasks", ["Gym", "Lunch", "Walk"], []);
  });

  it.each([
    ["task_ids", "Gym is inactive and can't be assigned."],
    ["request", "The request is not valid."],
  ])("shows a server error on %s", async (name, issue) => {
    backend.assignError = new ApiError(
      422,
      "BUSINESS_RULE_FAILED",
      "The request is not valid.",
      [{ field: name, issue }],
      null,
      true,
    );
    const { me } = setup({
      task: { id: "gym", name: "Gym" },
      user: { id: "ravi", name: "Ravi K" },
    });
    await chooseDaily(me);
    await me.click(submit("Assign 1 task to 1 user"));
    expect(await screen.findByText(issue)).toBeInTheDocument();
    expect(field("Tasks")).toHaveAttribute("aria-invalid", String(name === "task_ids"));
  });

  it("explains a clash with another Admin, and sends the same form again", async () => {
    backend.assignError = new ApiError(
      409,
      "RESOURCE_CONFLICT",
      "Conflict",
      [{ field: "user_id", issue: "already exists" }],
      null,
      true,
    );
    const { me } = setup({
      task: { id: "gym", name: "Gym" },
      user: { id: "ravi", name: "Ravi K" },
    });
    await chooseDaily(me);
    await me.click(submit("Assign 1 task to 1 user"));
    expect(await screen.findByText(/at the same moment, so nothing was saved/)).toBeInTheDocument();
    expect(screen.queryByText("already exists")).not.toBeInTheDocument();
    backend.assignError = null;
    await me.click(submit("Assign 1 task to 1 user"));
    expect(await screen.findByText("Assigned to 1 user.")).toBeInTheDocument();
    expect(backend.sent[1]).toEqual(backend.sent[0]);
  });

  it("offers fresh choices after assigning", async () => {
    const { me, dialog, rerender } = setup({
      task: { id: "gym", name: "Gym" },
      user: { id: "ravi", name: "Ravi K" },
    });
    await waitFor(() => expect(backend.userQueries).not.toHaveLength(0));
    await chooseDaily(me);
    await me.click(submit("Assign 1 task to 1 user"));
    await screen.findByText("Assigned to 1 user.");
    rerender(<div />);
    rerender(dialog);
    await choose(me, "Users", ["Asha"], []);
  });
});
