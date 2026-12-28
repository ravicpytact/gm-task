"use client";

import { toUserMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { isRefreshing, loadMoreProps } from "@/lib/query/pages";
import { DataTable, type DataColumn } from "@/components/data-table/data-table";
import { LoadMore } from "@/components/data-table/load-more";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { TableSkeleton } from "@/components/feedback/skeletons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { typeLabel, useTaskTypes, type TaskTypeInfo } from "@/features/activities";
import { fullName, type User } from "@/features/users";
import { useAssignmentPages } from "../queries";
import type { Assignment } from "../types";
import { activeTasksText, frequencyText, toUserTasksQuery } from "../utils";
import { InactiveTag } from "./assignment-status-badge";

const columnsFor = (types: TaskTypeInfo[] | undefined): DataColumn<Assignment>[] => [
  {
    id: "task",
    header: "Task",
    cell: (a) => (
      <span className="flex flex-wrap items-center gap-2 font-medium">
        {a.task.name}
        <InactiveTag status={a.task.status} />
      </span>
    ),
  },
  { id: "type", header: "Type", cell: (a) => typeLabel(a.task.type, types) },
  { id: "frequency", header: "Frequency", cell: (a) => frequencyText(a.frequency, a.weekdays) },
  {
    id: "start",
    header: "Start date",
    cell: (a) => <span className="whitespace-nowrap">{formatDate(a.start_date)}</span>,
  },
];

/** The active tasks of one person, opened from their number in the User List. Read-only. */
export function UserTasksDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const types = useTaskTypes().data?.items;
  const list = useAssignmentPages(toUserTasksQuery(user.id));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Never taller than the screen: the list between the title and the button scrolls. */}
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{fullName(user)}</DialogTitle>
          <DialogDescription>
            {list.data ? activeTasksText(list.data.total) : "Active tasks"}
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 min-h-0 overflow-y-auto px-4 py-1">
          {list.isPending ? (
            <TableSkeleton rows={4} />
          ) : list.isError && !list.data ? (
            <ErrorState message={toUserMessage(list.error)} onRetry={() => void list.refetch()} />
          ) : list.data.items.length === 0 ? (
            <EmptyState title="No active tasks." />
          ) : (
            <>
              <DataTable
                caption={`Active tasks of ${fullName(user)}`}
                rows={list.data.items}
                columns={columnsFor(types)}
                getRowId={(a) => a.id}
                refreshing={isRefreshing(list)}
                renderCard={(a) => (
                  <Card size="sm">
                    <CardContent className="flex flex-col gap-1">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {a.task.name}
                        <InactiveTag status={a.task.status} />
                      </p>
                      <p className="type-caption">
                        {typeLabel(a.task.type, types)} · {frequencyText(a.frequency, a.weekdays)} ·
                        From {formatDate(a.start_date)}
                      </p>
                    </CardContent>
                  </Card>
                )}
              />
              <LoadMore
                shown={list.data.items.length}
                total={list.data.total}
                {...loadMoreProps(list)}
              />
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
