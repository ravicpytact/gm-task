"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ApiError, applyFieldErrors, toUserMessage } from "@/lib/api";
import { Notice } from "@/components/feedback/notice";
import { FormField, controlAria } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ASSIGNMENT_MESSAGES } from "../constants";
import { useAssignTasks } from "../queries";
import { assignLimitMessage, assignSchema, type AssignValues } from "../schemas";
import type { AssignResult } from "../types";
import {
  assignButtonText,
  assignResultText,
  nextDueText,
  resultDueDates,
  skippedByTask,
  toAssignField,
  todayIso,
} from "../utils";
import { AvailableTaskPicker, AvailableUserPicker } from "./available-pickers";
import { DueDatesPreview, FrequencySelect, WeekdayToggle } from "./schedule-inputs";

/** A task or a person already chosen: opened from Task Detail ("Assign") or User Detail. */
export type AssignPreset = {
  task?: { id: string; name: string };
  user?: { id: string; name: string };
};

/** The part that scrolls. The padding leaves room for focus rings, which scrolling would cut off. */
const SCROLL_AREA = "-mx-4 -my-1 min-h-0 overflow-y-auto px-4 py-1";

/** Screen 20 — Assign Task: one or several tasks to one, several or all active users (contract §7). */
export function AssignTaskDialog({
  onClose,
  preset = {},
}: {
  onClose: () => void;
  preset?: AssignPreset;
}) {
  const [result, setResult] = useState<AssignResult | null>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Never taller than the screen: the content between the title and the buttons scrolls. */}
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Assign task</DialogTitle>
          <DialogDescription>
            {result ? "Here is what was saved." : "Users get a Todo for each task on each due day."}
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <AssignResultView result={result} onDone={onClose} />
        ) : (
          <AssignForm preset={preset} onAssigned={setResult} onCancel={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssignForm({
  preset,
  onAssigned,
  onCancel,
}: {
  preset: AssignPreset;
  onAssigned: (result: AssignResult) => void;
  onCancel: () => void;
}) {
  const [today] = useState(todayIso);
  const assign = useAssignTasks();
  const [formError, setFormError] = useState<string | null>(null);
  const allUsersId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm<AssignValues>({
    resolver: zodResolver(assignSchema(today)),
    shouldFocusError: false, // focusFirstError does it: the pickers have no ref to focus
    defaultValues: {
      task_ids: preset.task ? [preset.task.id] : [],
      all_users: false,
      user_ids: preset.user ? [preset.user.id] : [],
      weekdays: [],
      start_date: today,
      end_date: "",
    },
  });
  const [taskIds, userIds, allUsers, frequency, weekdays, startDate, endDate] = useWatch({
    control: form.control,
    name: ["task_ids", "user_ids", "all_users", "frequency", "weekdays", "start_date", "end_date"],
  });

  /**
   * The limits depend on both sides, and their message is on Tasks: show it as soon as a choice goes
   * over, and look again after any change while Tasks has an error.
   */
  const checkLimits = () => {
    const v = form.getValues();
    const over = assignLimitMessage(v.task_ids.length, v.all_users ? null : v.user_ids.length);
    if (over || form.getFieldState("task_ids").error) void form.trigger("task_ids");
  };

  /** The form scrolls, so an error may be out of sight: go to it once it is on the page. */
  const focusFirstError = () =>
    requestAnimationFrame(() =>
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    );

  const save = (v: AssignValues) => {
    if (!v.frequency) return; // the schema requires it; this tells TypeScript
    setFormError(null);
    assign.mutate(
      {
        task_ids: v.task_ids,
        all_users: v.all_users,
        user_ids: v.all_users ? null : v.user_ids,
        frequency: v.frequency,
        weekdays: v.frequency === "WEEKLY" ? v.weekdays : [],
        start_date: v.start_date,
        end_date: v.end_date || null,
      },
      {
        onSuccess: (result) => onAssigned(result),
        onError: (error) => {
          // A clash saves nothing and no field is wrong: the same form can simply be sent again.
          if (error instanceof ApiError && error.status === 409)
            setFormError(ASSIGNMENT_MESSAGES.ASSIGN_CLASH);
          else if (!applyFieldErrors(error, form.setError, toAssignField))
            setFormError(toUserMessage(error));
          focusFirstError();
        },
      },
    );
  };

  return (
    <form
      ref={formRef}
      onSubmit={(event) => void form.handleSubmit(save, focusFirstError)(event)}
      noValidate
      className="flex min-h-0 flex-col gap-5"
    >
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <div className={SCROLL_AREA}>
        <FieldGroup>
          <FormField
            control={form.control}
            name="task_ids"
            label="Tasks"
            render={(f) => (
              <AvailableTaskPicker
                {...controlAria(f)}
                placeholder="Choose tasks"
                userIds={userIds}
                allUsers={allUsers}
                value={f.value}
                onChange={(ids) => {
                  f.onChange(ids);
                  checkLimits();
                }}
                knownLabels={preset.task ? { [preset.task.id]: preset.task.name } : undefined}
              />
            )}
          />

          <div className="flex flex-col gap-3">
            <FormField
              control={form.control}
              name="user_ids"
              label="Users"
              render={(f) => (
                <AvailableUserPicker
                  {...controlAria(f)}
                  taskIds={taskIds}
                  placeholder={allUsers ? "All active users" : "Choose users"}
                  disabled={allUsers}
                  value={allUsers ? [] : f.value}
                  onChange={(ids) => {
                    f.onChange(ids);
                    checkLimits();
                  }}
                  knownLabels={preset.user ? { [preset.user.id]: preset.user.name } : undefined}
                />
              )}
            />
            <Controller
              control={form.control}
              name="all_users"
              render={({ field }) => (
                <Field orientation="horizontal">
                  <Checkbox
                    id={allUsersId}
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked === true);
                      form.clearErrors("user_ids");
                      checkLimits();
                    }}
                  />
                  <FieldLabel htmlFor={allUsersId} className="font-normal">
                    All active users
                  </FieldLabel>
                </Field>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="frequency"
            label="Frequency"
            render={(f) => (
              <FrequencySelect {...controlAria(f)} value={f.value} onChange={f.onChange} />
            )}
          />
          {frequency === "WEEKLY" ? (
            <FormField
              control={form.control}
              name="weekdays"
              label="On these days"
              render={(f) => (
                <WeekdayToggle {...controlAria(f)} value={f.value} onChange={f.onChange} />
              )}
            />
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="start_date"
              label="Start date"
              render={(field) => <Input {...field} type="date" min={today} />}
            />
            <FormField
              control={form.control}
              name="end_date"
              label="End date (optional)"
              render={(field) => <Input {...field} type="date" min={startDate || today} />}
            />
          </div>
          <DueDatesPreview
            frequency={frequency}
            weekdays={weekdays}
            startDate={startDate}
            endDate={endDate}
            today={today}
          />
        </FieldGroup>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={assign.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={assign.isPending}>
          {assign.isPending
            ? "Assigning…"
            : assignButtonText(taskIds.length, allUsers ? "all" : userIds.length)}
        </Button>
      </DialogFooter>
    </form>
  );
}

function AssignResultView({ result, onDone }: { result: AssignResult; onDone: () => void }) {
  const dates = resultDueDates(result);
  const skipped = skippedByTask(result);
  return (
    <div className="flex min-h-0 flex-col gap-5">
      <div className={SCROLL_AREA}>
        <Notice tone={result.created.length > 0 ? "success" : "info"}>
          <p>{assignResultText(result)}</p>
          {skipped.length > 0 ? (
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-4">
              {skipped.map((s) => (
                <li key={s.taskId}>
                  <span className="font-medium">{s.taskName}</span>: {s.people}
                </li>
              ))}
            </ul>
          ) : null}
          {dates ? <p className="mt-1">{nextDueText(dates)}</p> : null}
        </Notice>
      </div>
      <DialogFooter>
        <Button onClick={onDone}>Done</Button>
      </DialogFooter>
    </div>
  );
}
