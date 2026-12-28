import type { Operations, Schemas } from "@/lib/api";

export type Assignment = Schemas["AssignmentRead"];
export type AssignmentCreate = Schemas["AssignmentCreate"];
export type AssignmentUpdate = Schemas["AssignmentUpdate"];
export type AssignResult = Schemas["AssignResultRead"];
export type CopyRequest = Schemas["CopyRequest"];
export type CopyResult = Schemas["CopyResultRead"];

export type AssignmentListQuery = NonNullable<
  Operations["list_assignments_v1_assignments_get"]["parameters"]["query"]
>;
export type DueDatesQuery =
  Operations["due_dates_preview_v1_assignments_due_dates_preview_get"]["parameters"]["query"];

// What the Assign Task form can still offer (contract §7).
export type AvailableUsersQuery = NonNullable<
  Operations["available_users_v1_assignments_available_users_get"]["parameters"]["query"]
>;
export type AvailableTasksQuery = NonNullable<
  Operations["available_tasks_v1_assignments_available_tasks_get"]["parameters"]["query"]
>;

export type ActiveCounts = Schemas["ActiveCountsRead"];

export type Frequency = AssignmentCreate["frequency"];
export type Weekday = AssignmentCreate["weekdays"][number];
export type AssignmentStatusFilter = NonNullable<AssignmentListQuery["status"]>;
export type AssignmentSortField = NonNullable<AssignmentListQuery["sort_by"]>;

// My Todos, the Todos screen counts, the calendar and history (contract §1–4).
export type Todo = Schemas["TodoRead"];
export type TodoAnswer = Schemas["TodoAnswer"];
export type TodoSummary = Schemas["SummaryRead"];
export type TodoCalendar = Schemas["CalendarRead"];
export type HistoryItem = Schemas["HistoryItemRead"];
export type MyTask = Schemas["HistoryTaskRead"];
export type TodoListQuery = NonNullable<
  Operations["my_todos_v1_me_todos_get"]["parameters"]["query"]
>;
/** The Todo list without its page: the list loads page after page as one scrolls. */
export type TodoListFilter = Omit<TodoListQuery, "page">;
export type MyHistoryQuery = NonNullable<
  Operations["my_history_v1_me_history_get"]["parameters"]["query"]
>;
export type AllHistoryQuery = NonNullable<
  Operations["all_history_v1_history_get"]["parameters"]["query"]
>;

/** The answer type a history can be filtered by. */
export type AnswerType = NonNullable<AllHistoryQuery["type"]>;

// My tasks and My Task Detail (contract §11–12): my own assignments, read-only.
export type MyAssignment = Schemas["MyAssignmentRead"];
export type MyAssignmentListQuery = NonNullable<
  Operations["my_assignments_v1_me_assignments_get"]["parameters"]["query"]
>;

// Lists without their page: they load page after page as one scrolls (lib/query/pages).
export type AssignmentListFilter = Omit<AssignmentListQuery, "page">;
export type MyAssignmentListFilter = Omit<MyAssignmentListQuery, "page">;
export type MyHistoryFilter = Omit<MyHistoryQuery, "page">;
export type AllHistoryFilter = Omit<AllHistoryQuery, "page">;
