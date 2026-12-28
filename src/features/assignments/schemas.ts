import { z } from "zod";
import { MAX_PAIRS_PER_ASSIGN, MAX_TASKS_PER_ASSIGN, MAX_USERS_PER_ASSIGN } from "./constants";
import type { Frequency, Weekday } from "./types";

// Mirrors the backend's validation (docs/04-design/assignments/api_spec.md); the backend decides.
// Dates are "YYYY-MM-DD" strings, so they compare correctly as text. `today` is passed in, so the
// rule uses the IST day the backend uses.

const frequency = z.enum(
  [
    "DAILY",
    "WEEKLY",
    "EVERY_15_DAYS",
    "MONTHLY",
    "QUARTERLY",
    "SIX_MONTHS",
    "YEARLY",
  ] as const satisfies readonly Frequency[],
  { error: "Choose a frequency" },
);
const weekdays = z.array(
  z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const satisfies readonly Weekday[]),
);

type Schedule = { frequency?: Frequency | undefined; weekdays: Weekday[]; start_date: string };

function scheduleRules(today: string) {
  return (v: Schedule, ctx: z.RefinementCtx) => {
    if (!v.frequency) {
      ctx.addIssue({ code: "custom", path: ["frequency"], message: "Choose a frequency" });
    } else if (v.frequency === "WEEKLY" && v.weekdays.length === 0) {
      ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Choose at least one day" });
    }
    if (!v.start_date) {
      ctx.addIssue({ code: "custom", path: ["start_date"], message: "Choose a start date" });
    } else if (v.start_date < today) {
      ctx.addIssue({ code: "custom", path: ["start_date"], message: "Today or later" });
    }
  };
}

/**
 * Why these tasks can't go to these users in one request, or `null`. `users` is `null` when their
 * number isn't known here (all active users): then the backend checks it.
 */
export function assignLimitMessage(tasks: number, users: number | null): string | null {
  if (tasks > MAX_TASKS_PER_ASSIGN) {
    return `Choose up to ${MAX_TASKS_PER_ASSIGN} tasks at a time. You chose ${tasks}.`;
  }
  if (users !== null && tasks * users > MAX_PAIRS_PER_ASSIGN) {
    return `${tasks} tasks for ${users} users is too many at once. Choose fewer tasks or users.`;
  }
  return null;
}

export const assignSchema = (today: string) =>
  z
    .object({
      task_ids: z.array(z.string()),
      all_users: z.boolean(),
      user_ids: z.array(z.string()),
      // Optional here and required by the rules below: Zod skips the rules while a field has the
      // wrong type, and the form should show every missing choice at once.
      frequency: frequency.optional(),
      weekdays,
      start_date: z.string(),
      end_date: z.string(),
    })
    .superRefine((v, ctx) => {
      scheduleRules(today)(v, ctx);
      const limit = assignLimitMessage(v.task_ids.length, v.all_users ? null : v.user_ids.length);
      if (v.task_ids.length === 0 || limit) {
        ctx.addIssue({
          code: "custom",
          path: ["task_ids"],
          message: limit ?? "Choose at least one task",
        });
      }
      if (!v.all_users && v.user_ids.length === 0) {
        ctx.addIssue({ code: "custom", path: ["user_ids"], message: "Choose at least one user" });
      }
      if (!v.all_users && v.user_ids.length > MAX_USERS_PER_ASSIGN) {
        ctx.addIssue({
          code: "custom",
          path: ["user_ids"],
          message: `Choose up to ${MAX_USERS_PER_ASSIGN} users at a time, or All active users.`,
        });
      }
      if (v.end_date && v.start_date && v.end_date < v.start_date) {
        ctx.addIssue({ code: "custom", path: ["end_date"], message: "On or after the start date" });
      }
    });
export type AssignValues = z.infer<ReturnType<typeof assignSchema>>;

export const frequencySchema = (today: string) =>
  z.object({ frequency, weekdays, start_date: z.string() }).superRefine(scheduleRules(today));
export type FrequencyValues = z.infer<ReturnType<typeof frequencySchema>>;

/** Change Start Date (contract §8b): the assignment's end date, if any, stays. */
export const startDateSchema = (today: string, endDate: string | null) =>
  z.object({ start_date: z.string() }).superRefine((v, ctx) => {
    const message = !v.start_date
      ? "Choose a start date"
      : v.start_date < today
        ? "Today or later"
        : endDate && v.start_date > endDate
          ? "On or before the end date"
          : null;
    if (message) ctx.addIssue({ code: "custom", path: ["start_date"], message });
  });
export type StartDateValues = z.infer<ReturnType<typeof startDateSchema>>;

export const endDateSchema = (today: string, startDate: string) =>
  z.object({ no_end_date: z.boolean(), end_date: z.string() }).superRefine((v, ctx) => {
    if (v.no_end_date) return;
    if (!v.end_date) {
      ctx.addIssue({
        code: "custom",
        path: ["end_date"],
        message: "Choose a date, or No end date",
      });
    } else if (v.end_date < today) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: "Today or later" });
    } else if (v.end_date < startDate) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: "On or after the start date" });
    }
  });
export type EndDateValues = z.infer<ReturnType<typeof endDateSchema>>;

export const copySchema = z
  .object({
    source_user_id: z.string().min(1, "Choose whose assignments to copy"),
    target_user_ids: z.array(z.string()).min(1, "Choose at least one user"),
  })
  .refine((v) => !v.target_user_ids.includes(v.source_user_id), {
    path: ["target_user_ids"],
    message: "Can't copy to the same user",
  });
export type CopyValues = z.infer<typeof copySchema>;

// --- Answering a Todo (contract §3) ----------------------------------------------------------

/** A Time answer: "06:30", stored 24-hour. */
export const timeAnswerSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a valid time.");

/** A Number answer through Other: a whole number of 5 or more (the backend's limit is 999999999). */
export const otherAnswerSchema = z
  .string()
  .trim()
  .regex(/^\d{1,9}$/, "Enter a whole number of 5 or more.")
  .refine((v) => Number(v) >= 5, "Enter a whole number of 5 or more.");

/** A Count answer: a whole number, 0 when not done. */
export const countAnswerSchema = z
  .string()
  .trim()
  .regex(/^\d{1,9}$/, "Enter a whole number of 0 or more.")
  .transform((v) => String(Number(v)));

/** A Duration draft, "hours:minutes" as picked; the answer is the total minutes ("1:20" → "80"). */
export const durationAnswerSchema = z
  .string()
  .regex(/^\d+:\d+$/, "Choose hours and minutes.")
  .transform((v) => {
    const [hours = 0, minutes = 0] = v.split(":").map(Number);
    return String(hours * 60 + minutes);
  });
