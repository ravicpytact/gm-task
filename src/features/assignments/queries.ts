import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { browserApi } from "@/lib/api/browser";
import { invalidateAllExceptSession } from "@/lib/query/invalidate";
import { joinPages, nextPage, removeFromPages, selectRows } from "@/lib/query/pages";
import {
  answerTodo,
  assignTasks,
  copyAssignments,
  getActiveCounts,
  getAssignment,
  getMyAssignment,
  getPendingCounts,
  getTodoCalendar,
  getTodoSummary,
  listAssignments,
  listAllHistory,
  listAvailableTasks,
  listAvailableUsers,
  listMyAssignments,
  listMyHistory,
  listMyTasks,
  listMyTodos,
  previewDueDates,
  updateAssignment,
} from "./api";
import type {
  ActiveCounts,
  AllHistoryFilter,
  AssignmentCreate,
  AssignmentListFilter,
  AssignmentListQuery,
  AssignmentUpdate,
  AvailableTasksQuery,
  AvailableUsersQuery,
  CopyRequest,
  DueDatesQuery,
  MyAssignmentListFilter,
  MyHistoryFilter,
  TodoAnswer,
  TodoListFilter,
} from "./types";

export const assignmentKeys = {
  all: ["assignments"] as const,
  lists: () => [...assignmentKeys.all, "list"] as const,
  list: (query: AssignmentListQuery) => [...assignmentKeys.lists(), query] as const,
  pages: (query: AssignmentListFilter) => [...assignmentKeys.lists(), "pages", query] as const,
  details: () => [...assignmentKeys.all, "detail"] as const,
  detail: (id: string) => [...assignmentKeys.details(), id] as const,
  dueDates: (query: DueDatesQuery) => [...assignmentKeys.all, "due-dates", query] as const,
  activeCounts: () => [...assignmentKeys.all, "active-counts"] as const,
  /** What the Assign Task form can still offer; stale as soon as anything is assigned. */
  availableUsers: (query: AvailableUsersQuery) =>
    [...assignmentKeys.all, "available-users", query] as const,
  availableTasks: (query: AvailableTasksQuery) =>
    [...assignmentKeys.all, "available-tasks", query] as const,
  /** My tasks (a User's own assignments). */
  mine: (query: MyAssignmentListFilter) => [...assignmentKeys.all, "mine", query] as const,
  myDetail: (id: string) => [...assignmentKeys.all, "mine-detail", id] as const,
};

const toCountsByUser = (counts: ActiveCounts) =>
  new Map(counts.items.map((c) => [c.user_id, c.active_assignments]));

/** The same choices apart from the words searched for. */
const sameExceptSearch = (a: { search?: string | null }, b: { search?: string | null }) =>
  JSON.stringify({ ...a, search: undefined }) === JSON.stringify({ ...b, search: undefined });

export const assignmentQueries = {
  // Both keep the last results while a new search loads, but not when the other side of the form or
  // the type changes: those results may no longer be offered.
  availableUsers: (query: AvailableUsersQuery) =>
    queryOptions({
      queryKey: assignmentKeys.availableUsers(query),
      queryFn: () => listAvailableUsers(browserApi, query),
      placeholderData: (previous, previousQuery) =>
        previousQuery && sameExceptSearch(previousQuery.queryKey[2], query) ? previous : undefined,
    }),
  availableTasks: (query: AvailableTasksQuery) =>
    queryOptions({
      queryKey: assignmentKeys.availableTasks(query),
      queryFn: () => listAvailableTasks(browserApi, query),
      placeholderData: (previous, previousQuery) =>
        previousQuery && sameExceptSearch(previousQuery.queryKey[2], query) ? previous : undefined,
    }),
  /** The assignment lists: one backend page at a time, added as one scrolls. */
  pages: (query: AssignmentListFilter) =>
    infiniteQueryOptions({
      queryKey: assignmentKeys.pages(query),
      queryFn: ({ pageParam }) => listAssignments(browserApi, { ...query, page: pageParam }),
      initialPageParam: 1,
      getNextPageParam: nextPage,
      select: selectRows,
      placeholderData: keepPreviousData,
    }),
  /** The Tasks column of the User List: user id → number of active assignments. */
  activeCounts: () =>
    queryOptions({
      queryKey: assignmentKeys.activeCounts(),
      queryFn: () => getActiveCounts(browserApi),
      select: toCountsByUser,
    }),
  /** One page only: the Copy dialog's source. */
  list: (query: AssignmentListQuery) =>
    queryOptions({
      queryKey: assignmentKeys.list(query),
      queryFn: () => listAssignments(browserApi, query),
      placeholderData: keepPreviousData,
    }),
  /** One assignment with its version: read when a dialog opens, so a write sends a fresh ETag. */
  detail: (id: string) =>
    queryOptions({
      queryKey: assignmentKeys.detail(id),
      queryFn: () => getAssignment(browserApi, id),
      staleTime: 0,
    }),
  mine: (query: MyAssignmentListFilter) =>
    infiniteQueryOptions({
      queryKey: assignmentKeys.mine(query),
      queryFn: ({ pageParam }) => listMyAssignments(browserApi, { ...query, page: pageParam }),
      initialPageParam: 1,
      getNextPageParam: nextPage,
      select: selectRows,
      placeholderData: keepPreviousData,
    }),
  myDetail: (id: string) =>
    queryOptions({
      queryKey: assignmentKeys.myDetail(id),
      queryFn: () => getMyAssignment(browserApi, id),
    }),
  dueDates: (query: DueDatesQuery) =>
    queryOptions({
      queryKey: assignmentKeys.dueDates(query),
      queryFn: () => previewDueDates(browserApi, query),
      staleTime: 60_000,
      placeholderData: keepPreviousData, // keep the last preview while the next one loads
    }),
};

export const useAssignmentPages = (query: AssignmentListFilter) =>
  useInfiniteQuery(assignmentQueries.pages(query));
export const useActiveCounts = (enabled = true) =>
  useQuery({ ...assignmentQueries.activeCounts(), enabled });
/** One page, for the Copy dialog. */
export const useAssignmentList = (query: AssignmentListQuery) =>
  useQuery(assignmentQueries.list(query));
export const useAssignment = (id: string | null) =>
  useQuery({ ...assignmentQueries.detail(id ?? ""), enabled: id !== null });
export const useMyAssignments = (query: MyAssignmentListFilter) =>
  useInfiniteQuery(assignmentQueries.mine(query));
export const useMyAssignment = (id: string) => useQuery(assignmentQueries.myDetail(id));
export const useAvailableUsers = (query: AvailableUsersQuery, enabled = true) =>
  useQuery({ ...assignmentQueries.availableUsers(query), enabled });
export const useAvailableTasks = (query: AvailableTasksQuery) =>
  useQuery(assignmentQueries.availableTasks(query));
/** `null` while the schedule is incomplete: nothing is asked of the server. */
export const useDueDates = (query: DueDatesQuery | null) =>
  useQuery({
    ...assignmentQueries.dueDates(query ?? { frequency: "DAILY" }),
    enabled: query !== null,
  });

// Assigning, changing and copying create or remove Todos, which the Todos screens, calendars, history
// and reports of the users involved show: refresh all server data (FE-DATA-003).

export function useAssignTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AssignmentCreate) => assignTasks(browserApi, body),
    onSuccess: () => invalidateAllExceptSession(queryClient),
    // Someone else assigned at the same moment: what the form offers is out of date.
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
      }
    },
  });
}

export function useUpdateAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; etag: string; body: AssignmentUpdate }) =>
      updateAssignment(browserApi, v.id, v.etag, v.body),
    onSuccess: (result, v) => {
      queryClient.setQueryData(assignmentKeys.detail(v.id), result);
      return invalidateAllExceptSession(queryClient);
    },
    onError: (error, v) => {
      if (error instanceof ApiError && error.status === 412) {
        void queryClient.invalidateQueries({ queryKey: assignmentKeys.detail(v.id) });
      }
    },
  });
}

/** The preview (`dry_run`) changes nothing, so only a real copy refreshes data. */
export function useCopyAssignments() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CopyRequest) => copyAssignments(browserApi, body),
    onSuccess: (result) => (result.dry_run ? undefined : invalidateAllExceptSession(queryClient)),
  });
}

// --- My Todos, calendar, counts and history ---------------------------------------------------

export const todoKeys = {
  all: ["todos"] as const,
  lists: () => [...todoKeys.all, "list"] as const,
  list: (query: TodoListFilter) => [...todoKeys.lists(), query] as const,
  /** `null`: today, as the server counts it. */
  summary: (date: string | null) => [...todoKeys.all, "summary", date] as const,
  calendar: (month: string | null) => [...todoKeys.all, "calendar", month] as const,
  pendingCounts: (year: number | null) => [...todoKeys.all, "pending-counts", year] as const,
  history: (query: MyHistoryFilter) => [...todoKeys.all, "history", query] as const,
  allHistory: (query: AllHistoryFilter) => [...todoKeys.all, "history-all", query] as const,
  myTasks: () => [...todoKeys.all, "my-tasks"] as const,
};

type HistoryPage = Awaited<ReturnType<typeof listAllHistory | typeof listMyHistory>>;

/** History rows are answers: each is known by its Todo. */
const selectHistory = ({ pages }: InfiniteData<HistoryPage, number>) =>
  joinPages(pages, (item) => item.todo_id);

export const todoQueries = {
  /** One backend page at a time, added to the list as one scrolls. */
  list: (query: TodoListFilter) =>
    infiniteQueryOptions({
      queryKey: todoKeys.list(query),
      queryFn: ({ pageParam }) => listMyTodos(browserApi, { ...query, page: pageParam }),
      initialPageParam: 1,
      getNextPageParam: nextPage,
      select: selectRows,
      placeholderData: keepPreviousData,
    }),
  summary: (date: string | null) =>
    queryOptions({
      queryKey: todoKeys.summary(date),
      queryFn: () => getTodoSummary(browserApi, date),
      placeholderData: keepPreviousData,
    }),
  calendar: (month: string | null) =>
    queryOptions({
      queryKey: todoKeys.calendar(month),
      queryFn: () => getTodoCalendar(browserApi, month),
      placeholderData: keepPreviousData,
    }),
  pendingCounts: (year: number | null) =>
    queryOptions({
      queryKey: todoKeys.pendingCounts(year),
      queryFn: () => getPendingCounts(browserApi, year),
      placeholderData: keepPreviousData,
    }),
  history: (query: MyHistoryFilter) =>
    infiniteQueryOptions({
      queryKey: todoKeys.history(query),
      queryFn: ({ pageParam }) => listMyHistory(browserApi, { ...query, page: pageParam }),
      initialPageParam: 1,
      getNextPageParam: nextPage,
      select: selectHistory,
      placeholderData: keepPreviousData,
    }),
  allHistory: (query: AllHistoryFilter) =>
    infiniteQueryOptions({
      queryKey: todoKeys.allHistory(query),
      queryFn: ({ pageParam }) => listAllHistory(browserApi, { ...query, page: pageParam }),
      initialPageParam: 1,
      getNextPageParam: nextPage,
      select: selectHistory,
      placeholderData: keepPreviousData,
    }),
  myTasks: () =>
    queryOptions({
      queryKey: todoKeys.myTasks(),
      queryFn: () => listMyTasks(browserApi),
      staleTime: 5 * 60_000,
    }),
};

export const useMyTodos = (query: TodoListFilter) => useInfiniteQuery(todoQueries.list(query));
export const useTodoSummary = (date: string | null) => useQuery(todoQueries.summary(date));
export const useTodoCalendar = (month: string | null) => useQuery(todoQueries.calendar(month));
export const usePendingCounts = (year: number | null, enabled = true) =>
  useQuery({ ...todoQueries.pendingCounts(year), enabled });
export const useMyHistory = (query: MyHistoryFilter, enabled = true) =>
  useInfiniteQuery({ ...todoQueries.history(query), enabled });
export const useAllHistory = (query: AllHistoryFilter, enabled = true) =>
  useInfiniteQuery({ ...todoQueries.allHistory(query), enabled });
export const useMyTasks = (enabled = true) => useQuery({ ...todoQueries.myTasks(), enabled });

type TodoPage = Awaited<ReturnType<typeof listMyTodos>>;

/** One answer's outcome: sent, already answered or gone (it leaves the list), or failed (it stays). */
export type AnswerOutcome =
  | { id: string; result: "saved" }
  | { id: string; result: "gone"; error: ApiError }
  | { id: string; result: "failed"; error: unknown };

/** Already answered on another device (409), or no longer there (404): it leaves the list too. */
const isGone = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.status === 409 || error.status === 404);

/**
 * Submit the chosen answers (contract §3): one request per Todo, sent together, each succeeding or
 * failing on its own. Sent and gone Todos leave the list at once; then every count, the calendar,
 * history and reports refresh, once (FE-DATA-003).
 */
export function useAnswerTodos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (answers: { id: string; body: TodoAnswer }[]): Promise<AnswerOutcome[]> => {
      const settled = await Promise.allSettled(
        answers.map((a) => answerTodo(browserApi, a.id, a.body)),
      );
      return settled.map((s, i): AnswerOutcome => {
        const id = answers[i]!.id;
        if (s.status === "fulfilled") return { id, result: "saved" };
        return isGone(s.reason)
          ? { id, result: "gone", error: s.reason }
          : { id, result: "failed", error: s.reason };
      });
    },
    onSuccess: (outcomes) => {
      const leaving = new Set(outcomes.filter((o) => o.result !== "failed").map((o) => o.id));
      if (leaving.size === 0) return;
      queryClient.setQueriesData<InfiniteData<TodoPage, number>>(
        { queryKey: todoKeys.lists() },
        (data) => data && { ...data, pages: removeFromPages(data.pages, leaving) },
      );
      return invalidateAllExceptSession(queryClient);
    },
  });
}
