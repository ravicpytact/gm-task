import { parseAsString, parseAsStringLiteral } from "nuqs/server";
import { parseAsIsoDay } from "@/lib/format";
import type {
  AnswerType,
  AssignmentSortField,
  AssignmentStatusFilter,
  Frequency,
  Weekday,
} from "./types";

/** Permission codes this feature checks (docs/04-design/acm). The backend enforces them. */
export const ASSIGNMENT_PERMISSIONS = {
  readAll: "assignments.assignment.read_all",
  create: "assignments.assignment.create",
  update: "assignments.assignment.update",
  copy: "assignments.assignment.copy",
  /** My tasks: the User role only; Admins don't have it (decision 2026-10-08). */
  readOwn: "assignments.assignment.read_own",
} as const;

/** History: everyone's (Admins) or only one's own. */
export const HISTORY_PERMISSIONS = {
  readAll: "assignments.history.read_all",
} as const;

export const FREQUENCIES: Frequency[] = [
  "DAILY",
  "WEEKLY",
  "EVERY_15_DAYS",
  "MONTHLY",
  "QUARTERLY",
  "SIX_MONTHS",
  "YEARLY",
];
export const FREQUENCY_LABELS: Record<Frequency, string> = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  EVERY_15_DAYS: "15 Days",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  SIX_MONTHS: "Six Months",
  YEARLY: "Yearly",
};

export const WEEKDAYS: Weekday[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

export const STATUS_FILTERS: AssignmentStatusFilter[] = ["ACTIVE", "ENDED", "ALL"];
export const STATUS_FILTER_LABELS: Record<AssignmentStatusFilter, string> = {
  ACTIVE: "Active",
  ENDED: "Ended",
  ALL: "All",
};

export const ASSIGNMENTS_PAGE_SIZE = 20;
const SORT_FIELDS: AssignmentSortField[] = ["user_name", "task_name", "start_date", "created_at"];

/**
 * What the Assignment List shows lives in the URL (FE-DATA-004). User and task are ids: they have
 * no stable code, and the link is meant for this environment's data anyway.
 */
export const assignmentListParsers = {
  user: parseAsString,
  task: parseAsString,
  frequency: parseAsStringLiteral(FREQUENCIES),
  status: parseAsStringLiteral(STATUS_FILTERS).withDefault("ACTIVE"),
  sort: parseAsStringLiteral(SORT_FIELDS).withDefault("user_name"),
  order: parseAsStringLiteral(["asc", "desc"] as const).withDefault("asc"),
};

/** Assign Task (contract §7): the backend's limits for one request. */
export const MAX_TASKS_PER_ASSIGN = 20;
export const MAX_USERS_PER_ASSIGN = 500;
export const MAX_PAIRS_PER_ASSIGN = 1000;
/** How many chosen users the backend can narrow the tasks by; with more, every task is offered. */
export const MAX_USERS_TO_NARROW_TASKS = 100;
/** How many tasks or users the Assign Task pickers load per search (the backend allows 100). */
export const AVAILABLE_PAGE_SIZE = 50;

/** The contract's words (docs/04-design/assignments/ui_data_contract.md). */
export const ASSIGNMENT_MESSAGES = {
  ASSIGN_CLASH:
    "Someone else assigned one of these tasks at the same moment, so nothing was saved. Try again.",
  PRECONDITION_FAILED: "This assignment was changed by someone else. Refresh and try again.",
};

// --- My Todos, calendar and history ----------------------------------------------------------

// Calendar days in the URL: parseAsIsoDay (lib/format).

export const TODOS_PAGE_SIZE = 20;

/**
 * The Todos screen's Todo list (contract §1–2). No date means today as the server counts it, so the
 * default never depends on the browser's clock. No page: the list grows as one scrolls, so a link
 * opens at its start (documented variation of FE-DATA-004, contract §2).
 */
export const todoListParsers = {
  date: parseAsIsoDay,
  frequency: parseAsStringLiteral(FREQUENCIES),
  search: parseAsString.withDefault(""),
};

export const HISTORY_PAGE_SIZE = 20;

export const ANSWER_TYPES: AnswerType[] = ["TIME", "YES_NO", "FOOD", "NUMBER", "DURATION", "COUNT"];
/** The answers a Yes-No history can be filtered by. */
export const YES_NO_ANSWERS = ["YES", "NO"] as const;
export const YES_NO_LABELS: Record<(typeof YES_NO_ANSWERS)[number], string> = {
  YES: "Yes",
  NO: "No",
};

/** Every history view: the type answered for and, for Yes-No, the answer (contract §4). */
export const historyAnswerParsers = {
  type: parseAsStringLiteral(ANSWER_TYPES),
  answer: parseAsStringLiteral(YES_NO_ANSWERS),
};

/** History (contract §4–5). No range means the current week (the backend's default too). */
export const historyParsers = {
  from: parseAsIsoDay,
  to: parseAsIsoDay,
  // History (all users), Admin only: one person, or everyone.
  user: parseAsString,
  task: parseAsString,
  frequency: parseAsStringLiteral(FREQUENCIES),
  ...historyAnswerParsers,
};

export const TODO_MESSAGES = {
  TODO_ALREADY_COMPLETED: "This Todo was already answered.",
  TODO_NOT_FOUND: "This Todo is no longer there.",
};

/** The "Other" choice of a Number Todo, while its value is being typed (never sent as such). */
export const OTHER_CHOICE = "__other__";

/** What the Duration dropdowns offer: 0–23 hours, and minutes in the backend's steps of 5. */
export const DURATION_HOURS = Array.from({ length: 24 }, (_, i) => String(i));
export const DURATION_MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5));

// --- Detail pages and My tasks (contract §11–12; users §5, activities §6) ---------------------

/** The tabs of User Detail and Task Detail. */
export const DETAIL_TABS = ["assignments", "history"] as const;

/**
 * User and Task Detail: the open tab and its filters, in the URL (FE-DATA-004) so a link opens the
 * same view. One set for both tabs; switching tabs clears the filters. `user` filters History on
 * Task Detail, `task` filters it on User Detail.
 */
export const detailParsers = {
  tab: parseAsStringLiteral(DETAIL_TABS).withDefault("assignments"),
  status: parseAsStringLiteral(STATUS_FILTERS).withDefault("ACTIVE"),
  frequency: parseAsStringLiteral(FREQUENCIES),
  from: parseAsIsoDay,
  to: parseAsIsoDay,
  user: parseAsString,
  task: parseAsString,
  ...historyAnswerParsers,
};

export const MY_TASKS_PAGE_SIZE = 20;

/** My tasks: Active by default (the API's default is All). */
export const myTasksParsers = {
  status: parseAsStringLiteral(STATUS_FILTERS).withDefault("ACTIVE"),
};

/** My Task Detail: the range and page of its history. */
export const myTaskHistoryParsers = {
  from: parseAsIsoDay,
  to: parseAsIsoDay,
  ...historyAnswerParsers,
};
