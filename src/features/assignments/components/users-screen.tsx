"use client";

import { useCallback, useState } from "react";
import { useCan } from "@/lib/auth/client";
import { formatNumber } from "@/lib/format";
import { NoValue } from "@/components/layout/detail-page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fullName, UserListScreen, type User } from "@/features/users";
import { ASSIGNMENT_PERMISSIONS } from "../constants";
import { useActiveCounts } from "../queries";
import { activeTasksText } from "../utils";
import { UserTasksDialog } from "./user-tasks-dialog";

/**
 * Screen 12 — User List (Admin; users contract §1): the list from `users`, plus how many active
 * tasks each person has. The number opens the tasks.
 */
export function UsersScreen() {
  const canRead = useCan(ASSIGNMENT_PERMISSIONS.readAll);
  const { data: counts, isError } = useActiveCounts(canRead);
  const [open, setOpen] = useState<User | null>(null);

  const taskCount = useCallback(
    (user: User) => {
      if (!counts) {
        return isError ? <NoValue label="Couldn't load" /> : <Skeleton className="h-5 w-8" />;
      }
      const count = counts.get(user.id) ?? 0;
      if (count === 0) return <span className="text-muted-foreground">0</span>;
      return (
        <Button
          variant="link"
          size="sm"
          className="h-auto min-h-6 min-w-6 justify-start p-0"
          onClick={() => setOpen(user)}
          aria-label={`${activeTasksText(count)} of ${fullName(user)}`}
        >
          {formatNumber(count)}
        </Button>
      );
    },
    [counts, isError],
  );

  return (
    <>
      <UserListScreen taskCount={canRead ? taskCount : undefined} />
      {open ? <UserTasksDialog user={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
