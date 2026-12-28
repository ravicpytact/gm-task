"use client";

import { RotateCw } from "lucide-react";
import { useState } from "react";
import { FilterSelect } from "@/components/data-table/filter-select";
import { Notice } from "@/components/feedback/notice";
import {
  SearchableSelect,
  type FetchedSelectProps,
  type MultiSelectProps,
} from "@/components/form/searchable-select";
import { Button } from "@/components/ui/button";
import { TASK_TYPES, typeLabel, useTaskTypes, type TaskType } from "@/features/activities";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { useAvailableTasks, useAvailableUsers } from "../queries";
import {
  noTasksText,
  noUsersText,
  personName,
  toAvailableTasksQuery,
  toAvailableUsersQuery,
} from "../utils";

type PickerProps = Omit<MultiSelectProps, FetchedSelectProps | "multiple">;

/** Choosing several items on one side asks the server about the other side once, not per click. */
const CHOICE_DEBOUNCE_MS = 300;

/** A search also finds what has nothing left to assign; it can be seen but not chosen. */
const ALREADY_ASSIGNED = "Already assigned";

/** Compared as text, so a new array with the same ids asks nothing. */
function useSettledIds(ids: string[]): string[] {
  const settled = useDebouncedValue(ids.join(","), CHOICE_DEBOUNCE_MS);
  return settled ? settled.split(",") : [];
}

/**
 * The Tasks field of Assign Task: only tasks the chosen users can still get. The answer type
 * narrows what is offered, never what is chosen.
 */
export function AvailableTaskPicker({
  userIds,
  allUsers,
  ...props
}: PickerProps & { userIds: string[]; allUsers: boolean }) {
  const types = useTaskTypes().data?.items;
  const [type, setType] = useState<TaskType | null>(null);
  const [search, setSearch] = useState("");
  const chosenIds = useSettledIds(userIds);
  const query = toAvailableTasksQuery({ ids: chosenIds, all: allUsers }, type, search);
  const tasks = useAvailableTasks(query);

  return (
    <div className="flex flex-col gap-2">
      <PickerStatus query={tasks} noun="tasks" />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <FilterSelect
          label="Type"
          value={type}
          options={TASK_TYPES.map((t) => ({ value: t, label: typeLabel(t, types) }))}
          onChange={(next) => setType(next as TaskType | null)}
        />
        <div className="min-w-0 flex-1">
          <SearchableSelect
            {...props}
            modal
            multiple
            options={(tasks.data?.items ?? []).map((t) => ({
              value: t.id,
              label: t.name,
              hint: typeLabel(t.type, types),
              unavailable: t.already_assigned ? ALREADY_ASSIGNED : undefined,
            }))}
            onSearch={setSearch}
            loading={tasks.isFetching}
            searchPlaceholder="Search tasks"
            emptyText={tasks.isError ? "Couldn't load the tasks." : noTasksText(query)}
          />
        </div>
      </div>
    </div>
  );
}

/** The Users field of Assign Task: only active users who can still get one of the chosen tasks. */
export function AvailableUserPicker({ taskIds, ...props }: PickerProps & { taskIds: string[] }) {
  const [search, setSearch] = useState("");
  const chosenIds = useSettledIds(taskIds);
  const query = toAvailableUsersQuery(chosenIds, search);
  // Disabled means "All active users": there is nobody to choose.
  const users = useAvailableUsers(query, !props.disabled);

  return (
    <div className="flex flex-col gap-2">
      {props.disabled ? null : <PickerStatus query={users} noun="users" />}
      <SearchableSelect
        {...props}
        modal
        multiple
        options={(users.data?.items ?? []).map((u) => ({
          value: u.id,
          label: personName(u),
          hint: u.email,
          unavailable: u.already_assigned ? ALREADY_ASSIGNED : undefined,
        }))}
        onSearch={setSearch}
        loading={users.isFetching}
        searchPlaceholder="Search by name or email"
        emptyText={users.isError ? "Couldn't load the users." : noUsersText(query)}
      />
    </div>
  );
}

/** Above the picker, so its open list doesn't cover it: what failed, or that there is more. */
function PickerStatus({
  query,
  noun,
}: {
  query: {
    data: { items: unknown[]; total: number } | undefined;
    isError: boolean;
    refetch: () => Promise<unknown>;
  };
  noun: "tasks" | "users";
}) {
  if (query.isError) {
    return (
      <Notice tone="error">
        <p>Couldn&apos;t load the {noun}.</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2"
          onClick={() => void query.refetch()}
        >
          <RotateCw aria-hidden /> Try again
        </Button>
      </Notice>
    );
  }
  if (!query.data || query.data.total <= query.data.items.length) return null;
  return (
    <p className="type-caption" role="status">
      Showing {query.data.items.length} of {query.data.total} {noun}. Search to find the rest.
    </p>
  );
}
