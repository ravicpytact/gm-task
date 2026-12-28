import { z } from "zod";
import { DESCRIPTION_MAX, NAME_MAX } from "./constants";
import type { TaskType } from "./types";

// Mirrors the backend's validation (docs/04-design/activities/api_spec.md); the backend decides.

const name = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(NAME_MAX, `At most ${NAME_MAX} characters`);
const description = z.string().max(DESCRIPTION_MAX, `At most ${DESCRIPTION_MAX} characters`);

/** Create and Edit Task. */
export const taskSchema = z.object({
  name,
  description,
  // Checked against the contract: a type the backend adds or drops fails the type check here.
  type: z.enum(
    [
      "TIME",
      "YES_NO",
      "FOOD",
      "NUMBER",
      "DURATION",
      "COUNT",
    ] as const satisfies readonly TaskType[],
    {
      error: "Choose how users will answer",
    },
  ),
});
export type TaskValues = z.infer<typeof taskSchema>;
