"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyFieldErrors, toUserMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Notice } from "@/components/feedback/notice";
import { toast } from "@/components/feedback/toast";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ASSIGNMENT_MESSAGES } from "../constants";
import { useUpdateAssignment } from "../queries";
import { startDateSchema, type StartDateValues } from "../schemas";
import type { Assignment, Frequency, Weekday } from "../types";
import { frequencyText, nextDueText, todayIso } from "../utils";
import { AssignmentDialogFrame } from "./assignment-dialog-frame";
import { DueDatesPreview } from "./schedule-inputs";

/** Change Start Date (contract §8b): the same frequency and days, counted from another date. */
export function ChangeStartDateDialog({
  assignmentId,
  onClose,
}: {
  assignmentId: string;
  onClose: () => void;
}) {
  return (
    <AssignmentDialogFrame assignmentId={assignmentId} title="Change start date" onClose={onClose}>
      {(assignment, etag) => (
        <StartDateForm key={assignment.id} assignment={assignment} etag={etag} onDone={onClose} />
      )}
    </AssignmentDialogFrame>
  );
}

function StartDateForm({
  assignment,
  etag,
  onDone,
}: {
  assignment: Assignment;
  etag: string;
  onDone: () => void;
}) {
  const [today] = useState(todayIso);
  const update = useUpdateAssignment();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<StartDateValues>({
    resolver: zodResolver(startDateSchema(today, assignment.end_date)),
    // A start date in the past can't be kept as the new one.
    defaultValues: { start_date: assignment.start_date > today ? assignment.start_date : today },
  });
  const startDate = useWatch({ control: form.control, name: "start_date" });
  const frequency = assignment.frequency as Frequency;
  const weekdays = assignment.weekdays as Weekday[];

  const onSubmit = form.handleSubmit((v) => {
    setFormError(null);
    update.mutate(
      // The backend changes a start date as part of the schedule, so the schedule goes along.
      { id: assignment.id, etag, body: { frequency, weekdays, start_date: v.start_date } },
      {
        onSuccess: (result) => {
          toast.success("Assignment updated successfully", {
            description: nextDueText(result.data.next_due_dates),
          });
          onDone();
        },
        onError: (error) => {
          const placed = applyFieldErrors(error, form.setError, (field) =>
            field === "start_date" ? field : null,
          );
          if (!placed) setFormError(toUserMessage(error, ASSIGNMENT_MESSAGES));
        },
      },
    );
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <p className="text-sm">
        <span className="text-muted-foreground">Current schedule: </span>
        {frequencyText(assignment.frequency, assignment.weekdays)}, from{" "}
        {formatDate(assignment.start_date)}
      </p>
      <Notice tone="warning">
        Today&apos;s pending Todo will be replaced, and there are no new Todos before the new start
        date. Completed Todos and past pending Todos are kept.
      </Notice>
      <FieldGroup>
        <FormField
          control={form.control}
          name="start_date"
          label="New start date"
          render={(field) => (
            <Input
              {...field}
              type="date"
              min={today}
              max={assignment.end_date ?? undefined}
              className="sm:w-56"
            />
          )}
        />
        <DueDatesPreview
          frequency={frequency}
          weekdays={weekdays}
          startDate={startDate}
          endDate={assignment.end_date ?? undefined}
          today={today}
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={update.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={update.isPending || startDate === assignment.start_date}>
          {update.isPending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
