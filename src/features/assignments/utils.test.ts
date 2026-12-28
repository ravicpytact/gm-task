import { describe, expect, it } from "vitest";
import {
  assignLimitMessage,
  assignSchema,
  copySchema,
  endDateSchema,
  frequencySchema,
  startDateSchema,
} from "./schemas";
import {
  assignButtonText,
  assignResultText,
  canChangeEndDate,
  copyResultText,
  frequencyText,
  nextDueText,
  noTasksText,
  noUsersText,
  resultDueDates,
  skippedByTask,
  statusText,
  toAssignField,
  toAssignmentListQuery,
  toAvailableTasksQuery,
  toAvailableUsersQuery,
} from "./utils";

describe("toAssignmentListQuery", () => {
  it("maps the URL to the backend query, leaving out empty filters", () => {
    expect(
      toAssignmentListQuery({
        user: null,
        task: "t1",
        frequency: null,
        status: "ACTIVE",
        sort: "user_name",
        order: "asc",
      }),
    ).toEqual({
      page_size: 20,
      status: "ACTIVE",
      sort_by: "user_name",
      sort_order: "asc",
      user_id: undefined,
      task_id: "t1",
      frequency: undefined,
    });
  });
});

describe("frequencyText (contract §6)", () => {
  it("lists weekly days in week order", () => {
    expect(frequencyText("WEEKLY", ["THU", "MON"])).toBe("Weekly (Mon, Thu)");
  });
  it("names other frequencies alone", () => {
    expect(frequencyText("EVERY_15_DAYS", [])).toBe("15 Days");
  });
});

describe("statusText and canChangeEndDate", () => {
  it("tells the two ways an assignment ends apart", () => {
    expect(statusText({ status: "ACTIVE", ended_reason: null })).toBe("Active");
    expect(statusText({ status: "ENDED", ended_reason: "DEASSIGNED" })).toBe("Ended (de-assigned)");
    expect(statusText({ status: "ENDED", ended_reason: "END_DATE_PASSED" })).toBe(
      "Ended (end date passed)",
    );
  });
  it("offers Change end date unless the assignment was de-assigned", () => {
    expect(canChangeEndDate({ status: "ACTIVE", ended_reason: null })).toBe(true);
    expect(canChangeEndDate({ status: "ENDED", ended_reason: "END_DATE_PASSED" })).toBe(true);
    expect(canChangeEndDate({ status: "ENDED", ended_reason: "DEASSIGNED" })).toBe(false);
  });
});

describe("result texts", () => {
  it("shows the next due dates (contract §7)", () => {
    expect(nextDueText(["2026-10-01", "2026-10-05"])).toBe("Next: Thu 01 Oct, Mon 05 Oct");
    expect(nextDueText([])).toBe("No upcoming dates.");
  });
  it("summarises an assign with skipped users", () => {
    const skipped = (first_name: string) => ({
      task_id: "t",
      task_name: "Gym",
      user_id: first_name,
      first_name,
      last_name: "X",
      reason: "ALREADY_ASSIGNED",
    });
    const created = { assignment_id: "a", task_id: "t", user_id: "u", next_due_dates: [] };
    expect(
      assignResultText({
        created: Array.from({ length: 18 }, () => created),
        skipped: [skipped("Ravi"), skipped("Shahid")],
      }),
    ).toBe("Assigned to 18 users. Skipped 2 who already have this task: Ravi, Shahid.");
    expect(assignResultText({ created: [created], skipped: [] })).toBe("Assigned to 1 user.");
  });
  it("summarises a copy per person (contract §10)", () => {
    const item = {
      task_id: "t",
      task_name: "Gym",
      frequency: "DAILY",
      weekdays: [],
      start_date: "2026-09-01",
      end_date: null,
    };
    expect(
      copyResultText({
        user_id: "u",
        first_name: "Shahid",
        last_name: "K",
        copied: [item, item, item],
        skipped: [{ task_id: "w", task_name: "Wake-up", reason: "ALREADY_ASSIGNED" }],
      }),
    ).toBe("Shahid: 3 copied, 1 skipped (Wake-up)");
  });
});

describe("assigning several tasks (contract §7)", () => {
  const DATES = ["2026-10-01", "2026-10-05"];
  const made = (task_id: string, user_id: string, next_due_dates = DATES) => ({
    assignment_id: `${task_id}-${user_id}`,
    task_id,
    user_id,
    next_due_dates,
  });
  const skip = (task_name: string, first_name: string) => ({
    task_id: task_name,
    task_name,
    user_id: first_name,
    first_name,
    last_name: "K",
    reason: "ALREADY_ASSIGNED",
  });

  it("says how many tasks went to how many users", () => {
    const result = {
      created: [made("Gym", "u1"), made("Gym", "u2"), made("Lunch", "u1"), made("Lunch", "u2")],
      skipped: [],
    };
    expect(assignResultText(result)).toBe("Assigned 2 tasks to 2 users.");
    expect(skippedByTask(result)).toEqual([]);
    expect(resultDueDates(result)).toEqual(DATES);
  });
  it("names who was skipped for which task", () => {
    const result = {
      created: [made("Lunch", "u1")],
      skipped: [skip("Gym", "Ravi"), skip("Lunch", "Asha"), skip("Gym", "Asha")],
    };
    expect(assignResultText(result)).toBe("Made 1 new assignment. Skipped 3 already assigned:");
    expect(skippedByTask(result)).toEqual([
      { taskId: "Gym", taskName: "Gym", people: "Ravi K, Asha K" },
      { taskId: "Lunch", taskName: "Lunch", people: "Asha K" },
    ]);
  });
  it("says so when nothing was new", () => {
    const result = { created: [], skipped: [skip("Gym", "Ravi"), skip("Lunch", "Ravi")] };
    expect(assignResultText(result)).toBe("No one was assigned. Everyone already has these tasks:");
    expect(resultDueDates(result)).toBeNull();
  });
  it("keeps one task's result as it was: dates for one user only, skipped users in the text", () => {
    const one = { created: [made("Gym", "u1")], skipped: [skip("Gym", "Ravi")] };
    expect(skippedByTask(one)).toEqual([]);
    expect(resultDueDates(one)).toEqual(DATES);
    expect(
      resultDueDates({ created: [made("Gym", "u1"), made("Gym", "u2")], skipped: [] }),
    ).toBeNull();
  });
  it("shows no dates when they differ", () => {
    const result = { created: [made("Gym", "u1"), made("Lunch", "u1", [])], skipped: [] };
    expect(resultDueDates(result)).toBeNull();
  });

  it("puts the size on the button", () => {
    expect(assignButtonText(0, 3)).toBe("Assign");
    expect(assignButtonText(3, 0)).toBe("Assign");
    expect(assignButtonText(0, "all")).toBe("Assign");
    expect(assignButtonText(1, 1)).toBe("Assign 1 task to 1 user");
    expect(assignButtonText(5, 12)).toBe("Assign 5 tasks to 12 users");
    expect(assignButtonText(1, "all")).toBe("Assign 1 task to all active users");
  });

  it("asks for tasks by the chosen users, unless they are all or too many", () => {
    const ids = (count: number) => Array.from({ length: count }, (_, i) => `u${i}`);
    const query = (users: { ids: string[]; all: boolean }) =>
      toAvailableTasksQuery(users, null, "");
    expect(query({ ids: ["b", "a"], all: false })).toMatchObject({
      user_ids: "a,b",
      all_users: undefined,
    });
    expect(query({ ids: ["a"], all: true })).toMatchObject({
      user_ids: undefined,
      all_users: true,
    });
    expect(query({ ids: ids(100), all: false }).user_ids?.split(",")).toHaveLength(100);
    expect(query({ ids: ids(101), all: false })).toMatchObject({
      user_ids: undefined,
      all_users: undefined,
    });
    expect(toAvailableTasksQuery({ ids: [], all: false }, "FOOD", "lu")).toMatchObject({
      type: "FOOD",
      search: "lu",
    });
  });
  it("asks for users by the chosen tasks, unless they are over the limit", () => {
    expect(toAvailableUsersQuery(["b", "a"], "").task_ids).toBe("a,b");
    expect(toAvailableUsersQuery([], "").task_ids).toBeUndefined();
    expect(toAvailableUsersQuery(Array.from({ length: 21 }, String), "").task_ids).toBeUndefined();
  });

  it("explains an empty picker", () => {
    expect(noUsersText({})).toBe("No active users found.");
    expect(noUsersText({ task_ids: "a" })).toBe("Everyone already has this task.");
    expect(noUsersText({ task_ids: "a,b" })).toBe("Everyone already has these tasks.");
    expect(noUsersText({ task_ids: "a,b", search: "x" })).toBe(
      "No active users found.", // a search also shows those who already have them
    );
    expect(noTasksText({ type: "FOOD" })).toBe("No active tasks found.");
    expect(noTasksText({ user_ids: "a" })).toBe("This user already has every active task.");
    expect(noTasksText({ all_users: true })).toBe("These users already have every active task.");
    expect(noTasksText({ user_ids: "a", search: "x" })).toBe("No active tasks found.");
    expect(noTasksText({ user_ids: "a", type: "FOOD" })).toBe(
      "No matching task that this user still needs.",
    );
  });

  it("finds the form field of a server error", () => {
    expect(toAssignField("task_id")).toBe("task_ids");
    expect(toAssignField("task_ids.3")).toBe("task_ids");
    expect(toAssignField("user_ids.0")).toBe("user_ids");
    expect(toAssignField("end_date")).toBe("end_date");
    expect(toAssignField("request")).toBeNull();
  });
});

const TODAY = "2026-10-03";
const issues = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((i) => i.path.join("."));

describe("startDateSchema (contract §8b)", () => {
  const check = (start_date: string, end: string | null = null) =>
    startDateSchema(TODAY, end).safeParse({ start_date }).error?.issues[0]?.message;
  it("takes today or later, up to the end date", () => {
    expect(check(TODAY)).toBeUndefined();
    expect(check("2026-10-10", "2026-10-10")).toBeUndefined();
    expect(check("2026-10-02")).toBe("Today or later");
    expect(check("2026-10-11", "2026-10-10")).toBe("On or before the end date");
    expect(check("")).toBe("Choose a start date");
  });
});

describe("assignSchema (contract §7)", () => {
  const valid = {
    task_ids: ["t"],
    all_users: false,
    user_ids: ["u"],
    frequency: "DAILY",
    weekdays: [],
    start_date: TODAY,
    end_date: "",
  };
  it("accepts a complete assignment", () => {
    expect(assignSchema(TODAY).safeParse(valid).success).toBe(true);
  });
  it("reports every missing choice at once", () => {
    expect(
      issues(
        assignSchema(TODAY).safeParse({
          ...valid,
          task_ids: [],
          user_ids: [],
          frequency: undefined,
        }),
      ),
    ).toEqual(["frequency", "task_ids", "user_ids"]);
  });
  it("needs users unless All active users is on", () => {
    expect(issues(assignSchema(TODAY).safeParse({ ...valid, user_ids: [] }))).toEqual(["user_ids"]);
    expect(assignSchema(TODAY).safeParse({ ...valid, user_ids: [], all_users: true }).success).toBe(
      true,
    );
  });
  it("takes up to 20 tasks, and 1000 tasks times users when the users are known", () => {
    const ids = (count: number) => Array.from({ length: count }, (_, i) => String(i));
    const check = (tasks: number, users: number, all_users = false) =>
      issues(
        assignSchema(TODAY).safeParse({
          ...valid,
          all_users,
          task_ids: ids(tasks),
          user_ids: ids(users),
        }),
      );
    expect(check(20, 50)).toEqual([]);
    expect(check(21, 1)).toEqual(["task_ids"]);
    expect(check(20, 51)).toEqual(["task_ids"]);
    expect(check(1, 500)).toEqual([]);
    expect(check(1, 501)).toEqual(["user_ids"]);
    // All active users: their number isn't known here, whoever was chosen before; the backend checks.
    expect(check(20, 51, true)).toEqual([]);
    expect(assignLimitMessage(21, 1)).toBe("Choose up to 20 tasks at a time. You chose 21.");
    expect(assignLimitMessage(20, 51)).toBe(
      "20 tasks for 51 users is too many at once. Choose fewer tasks or users.",
    );
  });
  it("needs a day for Weekly, a start from today and an end after the start", () => {
    expect(
      issues(
        assignSchema(TODAY).safeParse({
          ...valid,
          frequency: "WEEKLY",
          start_date: "2026-10-02",
          end_date: "2026-10-01",
        }),
      ),
    ).toEqual(["weekdays", "start_date", "end_date"]);
  });
});

describe("frequency, end date and copy schemas", () => {
  it("checks a new schedule like Assign does", () => {
    expect(
      issues(
        frequencySchema(TODAY).safeParse({ frequency: "WEEKLY", weekdays: [], start_date: TODAY }),
      ),
    ).toEqual(["weekdays"]);
  });
  it("needs an end date from today and the start, unless No end date", () => {
    const schema = endDateSchema(TODAY, "2026-11-01");
    expect(schema.safeParse({ no_end_date: true, end_date: "" }).success).toBe(true);
    expect(issues(schema.safeParse({ no_end_date: false, end_date: "" }))).toEqual(["end_date"]);
    expect(issues(schema.safeParse({ no_end_date: false, end_date: "2026-10-20" }))).toEqual([
      "end_date",
    ]);
    expect(schema.safeParse({ no_end_date: false, end_date: "2026-11-01" }).success).toBe(true);
  });
  it("won't copy a person to themself", () => {
    expect(
      issues(copySchema.safeParse({ source_user_id: "a", target_user_ids: ["b", "a"] })),
    ).toEqual(["target_user_ids"]);
  });
});
