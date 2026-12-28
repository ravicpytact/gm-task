import type { inferParserType } from "nuqs/server";
import {
  addDays,
  formatDate,
  formatWeekdayDate,
  monthOf,
  toApiDate,
  weekRange,
  weekdayIndex,
} from "@/lib/format";
import {
  ASSIGNMENTS_PAGE_SIZE,
  AVAILABLE_PAGE_SIZE,
  FREQUENCY_LABELS,
  HISTORY_PAGE_SIZE,
  MAX_TASKS_PER_ASSIGN,
  MAX_USERS_TO_NARROW_TASKS,
  MY_TASKS_PAGE_SIZE,
  OTHER_CHOICE,
  TODOS_PAGE_SIZE,
  WEEKDAY_LABELS,
  WEEKDAYS,
  assignmentListParsers,
  detailParsers,
  historyParsers,
  myTaskHistoryParsers,
  myTasksParsers,
  todoListParsers,
} from "./constants";
import type {
  AssignResult,
  Assignment,
  AllHistoryFilter,
  AssignmentListFilter,
  AvailableTasksQuery,
  AvailableUsersQuery,
  CopyResult,
  Frequency,
  MyAssignmentListFilter,
  MyHistoryFilter,
  TodoAnswer,
  TodoListFilter,
  Weekday,
} from "./types";
import {
  countAnswerSchema,
  durationAnswerSchema,
  otherAnswerSchema,
  timeAnswerSchema,
  type AssignValues,
} from "./schemas";

export type AssignmentListParams = inferParserType<typeof assignmentListParsers>;

/** The backend query an Assignment List URL asks for (a plain literal: see nextjs-api-client). */
export function toAssignmentListQuery(params: AssignmentListParams): AssignmentListFilter {
  return {
    page_size: ASSIGNMENTS_PAGE_SIZE,
    status: params.status,
    sort_by: params.sort,
    sort_order: params.order,
    user_id: params.user ?? undefined,
    task_id: params.task ?? undefined,
    frequency: params.frequency ?? undefined,
  };
}

/** "Weekly (Mon, Thu)", "Daily". Weekdays in week order whatever order they came in. */
export function frequencyText(frequency: string, weekdays: readonly string[]): string {
  const label = FREQUENCY_LABELS[frequency as Frequency] ?? frequency;
  if (frequency !== "WEEKLY" || weekdays.length === 0) return label;
  const days = WEEKDAYS.filter((d) => weekdays.includes(d)).map((d) => WEEKDAY_LABELS[d]);
  return `${label} (${days.join(", ")})`;
}

/** Active / Ended (de-assigned) / Ended (end date passed) — contract §6. */
export function statusText(assignment: Pick<Assignment, "status" | "ended_reason">): string {
  if (assignment.status === "ACTIVE") return "Active";
  if (assignment.ended_reason === "DEASSIGNED") return "Ended (de-assigned)";
  if (assignment.ended_reason === "END_DATE_PASSED") return "Ended (end date passed)";
  return "Ended";
}

/** Change end date is offered while active, or after the end date passed (not after de-assign). */
export function canChangeEndDate(assignment: Pick<Assignment, "status" | "ended_reason">): boolean {
  return assignment.status === "ACTIVE" || assignment.ended_reason === "END_DATE_PASSED";
}

/** "Next: Thu 01 Oct, Mon 05 Oct, Thu 08 Oct" (from the server's rules). */
export function nextDueText(dates: readonly string[]): string {
  return dates.length ? `Next: ${dates.map(formatWeekdayDate).join(", ")}` : "No upcoming dates.";
}

/** Today as the backend counts it (IST), for date inputs' minimum and defaults. */
export const todayIso = () => toApiDate(new Date());

export const personName = (p: { first_name: string; last_name: string }) =>
  `${p.first_name} ${p.last_name}`;

// --- Assign Task (contract §7) ----------------------------------------------------------------

/** Ids as the backend takes them. Sorted: the same choice in another order is the same query. */
const idList = (ids: readonly string[]) => [...ids].sort().join(",");

/** Users who can still get one of the tasks. With too many tasks to ask about, every active user. */
export function toAvailableUsersQuery(
  taskIds: readonly string[],
  search: string,
): AvailableUsersQuery {
  const narrows = taskIds.length > 0 && taskIds.length <= MAX_TASKS_PER_ASSIGN;
  return {
    page: 1,
    page_size: AVAILABLE_PAGE_SIZE,
    task_ids: narrows ? idList(taskIds) : undefined,
    search: search || undefined,
    include_assigned: true, // a search also shows who has them all, greyed out
  };
}

/** Tasks one of the users can still get. With too many users to ask about, every active task. */
export function toAvailableTasksQuery(
  users: { ids: readonly string[]; all: boolean },
  type: AvailableTasksQuery["type"],
  search: string,
): AvailableTasksQuery {
  const narrows = users.ids.length > 0 && users.ids.length <= MAX_USERS_TO_NARROW_TASKS;
  return {
    page: 1,
    page_size: AVAILABLE_PAGE_SIZE,
    // One or the other, never both.
    all_users: users.all || undefined,
    user_ids: !users.all && narrows ? idList(users.ids) : undefined,
    type: type ?? undefined,
    search: search || undefined,
    include_assigned: true, // a search also shows what they all have, greyed out
  };
}

/** Why the Users picker offers nobody. */
export function noUsersText(query: AvailableUsersQuery): string {
  // A search shows those who already have them too, so nothing found means nobody by that name.
  if (query.search || !query.task_ids) return "No active users found.";
  return `Everyone already has ${query.task_ids.includes(",") ? "these tasks" : "this task"}.`;
}

/** Why the Tasks picker offers nothing. */
export function noTasksText(query: AvailableTasksQuery): string {
  // As noUsersText: a search shows the tasks they already have too.
  if (query.search || (!query.user_ids && !query.all_users)) return "No active tasks found.";
  const several = query.all_users || query.user_ids?.includes(",");
  if (query.type) {
    return `No matching task that ${several ? "these users still need" : "this user still needs"}.`;
  }
  return several
    ? "These users already have every active task."
    : "This user already has every active task.";
}

const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** "Assign 5 tasks to 12 users"; only "Assign" until both sides are chosen. */
export function assignButtonText(tasks: number, users: number | "all"): string {
  if (tasks === 0 || users === 0) return "Assign";
  return `Assign ${plural(tasks, "task")} to ${users === "all" ? "all active users" : plural(users, "user")}`;
}

/** The form field a server field error belongs to: `task_id`, `task_ids.3` → `task_ids`. */
export function toAssignField(field: string): keyof AssignValues | null {
  const [name] = field.split(".");
  switch (name) {
    case "task_id":
    case "task_ids":
      return "task_ids";
    case "user_id":
    case "user_ids":
    case "all_users":
      return "user_ids";
    case "frequency":
    case "weekdays":
    case "start_date":
    case "end_date":
      return name;
    default:
      return null;
  }
}

/** The result covers every task asked for, assigned or skipped. */
const isSingleTask = (result: AssignResult) =>
  new Set([...result.created, ...result.skipped].map((item) => item.task_id)).size <= 1;

/**
 * One task: "Assigned to 18 users. Skipped 2 who already have this task: Ravi, Shahid."
 * Several: "Assigned 5 tasks to 12 users."; when some were skipped, `skippedByTask` names them.
 */
export function assignResultText(result: AssignResult): string {
  if (!isSingleTask(result)) return severalTasksText(result);
  const assigned = result.created.length;
  const skipped = result.skipped.length;
  const parts = [
    assigned === 0
      ? "No one was assigned."
      : `Assigned to ${assigned} ${assigned === 1 ? "user" : "users"}.`,
  ];
  if (skipped > 0) {
    const names = result.skipped.map((s) => s.first_name).join(", ");
    const verb = skipped === 1 ? "has" : "have";
    parts.push(`Skipped ${skipped} who already ${verb} this task: ${names}.`);
  }
  return parts.join(" ");
}

function severalTasksText({ created, skipped }: AssignResult): string {
  if (created.length === 0) return "No one was assigned. Everyone already has these tasks:";
  if (skipped.length === 0) {
    const tasks = new Set(created.map((c) => c.task_id)).size;
    const users = new Set(created.map((c) => c.user_id)).size;
    return `Assigned ${plural(tasks, "task")} to ${plural(users, "user")}.`;
  }
  return `Made ${plural(created.length, "new assignment")}. Skipped ${skipped.length} already assigned:`;
}

/** Who was skipped, per task, when several tasks were assigned. One task says it in its text. */
export function skippedByTask(
  result: AssignResult,
): { taskId: string; taskName: string; people: string }[] {
  if (isSingleTask(result)) return [];
  const tasks = new Map<string, { taskName: string; names: string[] }>();
  for (const item of result.skipped) {
    const task = tasks.get(item.task_id) ?? { taskName: item.task_name, names: [] };
    task.names.push(personName(item));
    tasks.set(item.task_id, task);
  }
  return [...tasks].map(([taskId, { taskName, names }]) => ({
    taskId,
    taskName,
    people: names.join(", "),
  }));
}

/**
 * The next due dates to show with the result: a single assignment's, or those several tasks share
 * (one request has one schedule). `null` when there is no one answer.
 */
export function resultDueDates(result: AssignResult): string[] | null {
  const [first, ...rest] = result.created;
  if (!first || (rest.length > 0 && isSingleTask(result))) return null;
  const dates = first.next_due_dates.join();
  return rest.every((c) => c.next_due_dates.join() === dates) ? first.next_due_dates : null;
}

/** "Shahid: 3 copied, 1 skipped (Wake-up)" (contract §10, step 3) */
export function copyResultText(target: CopyResult["targets"][number]): string {
  const skipped = target.skipped.length
    ? `${target.skipped.length} skipped (${target.skipped.map((s) => s.task_name).join(", ")})`
    : "0 skipped";
  return `${target.first_name}: ${target.copied.length} copied, ${skipped}`;
}

/** Weekdays in week order, for requests and comparisons. */
export const sortWeekdays = (days: readonly Weekday[]) => WEEKDAYS.filter((d) => days.includes(d));

// --- My Todos, calendar and history ----------------------------------------------------------
// Calendar days are "YYYY-MM-DD" strings. The arithmetic runs in UTC, so no time zone shifts them.

// The arithmetic itself is shared (lib/format/calendar-days).
export { addDays, monthOf, shiftMonth, weekRange } from "@/lib/format";

/** The month as weeks of seven days, Monday first; `null` pads days outside the month. */
export function calendarWeeks(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const lead = weekdayIndex(first);
  const days: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) days.push(day);
  while (days.length % 7) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
}

export type TodoListParams = inferParserType<typeof todoListParsers>;

export function toTodoListQuery(params: TodoListParams): TodoListFilter {
  return {
    date: params.date ?? undefined,
    frequency: params.frequency ?? undefined,
    search: params.search || undefined,
    page_size: TODOS_PAGE_SIZE,
  };
}

export type HistoryParams = inferParserType<typeof historyParsers>;
export type HistoryAnswerParams = Pick<HistoryParams, "type" | "answer">;

/** The type and answer filters of a history query. Only Yes-No is filtered by answer. */
function answerFilters(params: HistoryAnswerParams) {
  return {
    type: params.type ?? undefined,
    answer: params.type === "YES_NO" ? (params.answer ?? undefined) : undefined,
  };
}

/** The history query; without a range, the week of `today`. */
export function toHistoryQuery(params: HistoryParams, today: string): MyHistoryFilter {
  const week = weekRange(today);
  return {
    date_from: params.from ?? week.from,
    date_to: params.to ?? week.to,
    task_id: params.task ?? undefined,
    frequency: params.frequency ?? undefined,
    ...answerFilters(params),
    page_size: HISTORY_PAGE_SIZE,
  };
}

/** History (all users): the same, plus one person or everyone (contract §5). */
export function toAllHistoryQuery(params: HistoryParams, today: string): AllHistoryFilter {
  return { ...toHistoryQuery(params, today), user_id: params.user ?? undefined };
}

type AnswerOptions = { type: string; options: { value: string; label: string }[] };

/** An answer as words: "Yes", "Average", "06:30", "3", "10 (Other)" (contract §4). */
export function answerText(
  answer: { response_value: string; is_other: boolean },
  type: AnswerOptions | undefined,
): string {
  if (answer.is_other) return `${answer.response_value} (Other)`;
  return (
    type?.options.find((o) => o.value === answer.response_value)?.label ?? answer.response_value
  );
}

/** A Duration answer (total minutes) as words: "1 h 20 min", "45 min", "2 h", "0 min". */
export function durationText(totalMinutes: string): string {
  const total = Number(totalMinutes);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

// --- Answer drafts: chosen on screen, sent together by Submit -----------------------------------

/** What someone has chosen or typed for one Todo, before Submit. */
export type AnswerDraft = {
  /** The task type, so a draft can be checked and sent from any day or page of the list. */
  taskType: string;
  choice: string | null;
  text: string;
};

type AnswerType = {
  accepts_time: boolean;
  accepts_duration?: boolean;
  accepts_count?: boolean;
};

/** The rule for a typed or picked value; `null` when the draft is one of the type's options. */
function valueSchema(draft: AnswerDraft, type: AnswerType) {
  if (type.accepts_time) return timeAnswerSchema;
  if (type.accepts_duration) return durationAnswerSchema;
  if (type.accepts_count) return countAnswerSchema;
  return draft.choice === OTHER_CHOICE ? otherAnswerSchema : null;
}

/**
 * The Duration draft after picking hours or minutes. Picking one above 0 sets the other to 0, so
 * "30 min" is one pick; 0 alone waits for the other, so "not done" is never sent by accident.
 */
export function pickDuration(text: string, part: "hours" | "minutes", value: string): string {
  const [hours = "", minutes = ""] = text.split(":");
  const rest = Number(value) > 0 ? "0" : "";
  return part === "hours" ? `${value}:${minutes || rest}` : `${hours || rest}:${value}`;
}

export type DraftResult =
  { state: "empty" } | { state: "invalid"; message: string } | { state: "ready"; body: TodoAnswer };

/**
 * A draft as an answer to send (contract §3). A choice is ready at once; Time, Duration, Count and
 * Other need a value, checked by the same rules as the backend's.
 */
export function draftAnswer(
  draft: AnswerDraft | undefined,
  type: AnswerType | undefined,
): DraftResult {
  if (!draft || !type) return { state: "empty" };
  const schema = valueSchema(draft, type);
  if (!schema) {
    return draft.choice
      ? { state: "ready", body: { response_value: draft.choice, is_other: false } }
      : { state: "empty" };
  }
  if (!draft.text.trim()) return { state: "empty" };
  const parsed = schema.safeParse(draft.text);
  return parsed.success
    ? {
        state: "ready",
        body: { response_value: parsed.data, is_other: schema === otherAnswerSchema },
      }
    : { state: "invalid", message: parsed.error.issues[0]?.message ?? "Check this answer." };
}

// --- Detail pages and My tasks ----------------------------------------------------------------

/** Whose detail page: User Detail lists one person's assignments, Task Detail one task's. */
export type DetailScope = { kind: "user"; userId: string } | { kind: "task"; taskId: string };

export type DetailParams = inferParserType<typeof detailParsers>;
/** A change to the URL: `null` clears a value (back to its default). */
export type DetailChanges = { [K in keyof DetailParams]?: DetailParams[K] | null };

/** The Assignments tab: the Assignment List query, fixed to this person or task. */
export function toDetailAssignmentQuery(
  params: DetailParams,
  scope: DetailScope,
): AssignmentListFilter {
  return {
    page_size: ASSIGNMENTS_PAGE_SIZE,
    status: params.status,
    frequency: params.frequency ?? undefined,
    user_id: scope.kind === "user" ? scope.userId : undefined,
    task_id: scope.kind === "task" ? scope.taskId : undefined,
    // By the other side: a person's tasks by name, a task's people by name.
    sort_by: scope.kind === "user" ? "task_name" : "user_name",
    sort_order: "asc",
  };
}

/** The pop-up behind a number in the User List: what that number counts. */
export function toUserTasksQuery(userId: string): AssignmentListFilter {
  return {
    page_size: ASSIGNMENTS_PAGE_SIZE,
    status: "ACTIVE",
    user_id: userId,
    sort_by: "task_name",
    sort_order: "asc",
  };
}

export const activeTasksText = (count: number) => plural(count, "active task");

/** The History tab: History (all users) fixed to this person or task; without a range, this week. */
export function toDetailHistoryQuery(
  params: DetailParams,
  scope: DetailScope,
  today: string,
): AllHistoryFilter {
  const week = weekRange(today);
  return {
    date_from: params.from ?? week.from,
    date_to: params.to ?? week.to,
    frequency: params.frequency ?? undefined,
    user_id: scope.kind === "user" ? scope.userId : (params.user ?? undefined),
    task_id: scope.kind === "task" ? scope.taskId : (params.task ?? undefined),
    ...answerFilters(params),
    page_size: HISTORY_PAGE_SIZE,
  };
}

export type MyTasksParams = inferParserType<typeof myTasksParsers>;

export function toMyAssignmentListQuery(params: MyTasksParams): MyAssignmentListFilter {
  return { status: params.status, page_size: MY_TASKS_PAGE_SIZE };
}

export type MyTaskHistoryParams = inferParserType<typeof myTaskHistoryParsers>;

/** My Task Detail's history: every assignment I have had of this task (contract §12). */
export function toMyTaskHistoryQuery(
  params: MyTaskHistoryParams,
  taskId: string,
  today: string,
): MyHistoryFilter {
  const week = weekRange(today);
  return {
    date_from: params.from ?? week.from,
    date_to: params.to ?? week.to,
    task_id: taskId,
    ...answerFilters(params),
    page_size: HISTORY_PAGE_SIZE,
  };
}

/** The next due day: "Today" when it is today; `null` when there is none (ended). */
export function nextDueLabel(dates: readonly string[], today: string): string | null {
  const next = dates[0];
  if (!next) return null;
  return next === today ? "Today" : formatDate(next);
}

/** "Active", or "Ended on 30 Sep 2026 (de-assigned)" (contract §12). */
export function endedText(
  assignment: Pick<Assignment, "status" | "ended_reason" | "ended_on">,
): string {
  if (assignment.status === "ACTIVE" || !assignment.ended_on) return statusText(assignment);
  const reason =
    assignment.ended_reason === "DEASSIGNED"
      ? " (de-assigned)"
      : assignment.ended_reason === "END_DATE_PASSED"
        ? " (end date passed)"
        : "";
  return `Ended on ${formatDate(assignment.ended_on)}${reason}`;
}

/** My Task Detail (contract §12). */
export const myTaskPath = (assignmentId: string) => `/my-tasks/${assignmentId}`;
