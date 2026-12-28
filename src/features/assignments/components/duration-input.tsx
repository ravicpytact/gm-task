import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DURATION_HOURS, DURATION_MINUTES } from "../constants";
import { pickDuration } from "../utils";

/**
 * The answer to a Duration Todo: an Hours and a Minutes dropdown (contract §3). `value` is the draft,
 * "hours:minutes", with a part left empty until it is picked; the X takes the answer back.
 */
export function DurationInput({
  name,
  value,
  onChange,
  errorId,
}: {
  /** The task, for the controls' names. */
  name: string;
  value: string;
  onChange: (value: string) => void;
  errorId: string | undefined;
}) {
  const [hours = "", minutes = ""] = value.split(":");
  const parts = [
    { part: "hours", label: "Hours", unit: "h", picked: hours, options: DURATION_HOURS },
    { part: "minutes", label: "Minutes", unit: "min", picked: minutes, options: DURATION_MINUTES },
  ] as const;

  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label={`Duration for ${name}`} className="flex items-center gap-2">
        {parts.map(({ part, label, unit, picked, options }) => (
          <Select
            key={part}
            value={picked}
            // Radix reports "" when the value is cleared from outside: not a pick.
            onValueChange={(next) => next && onChange(pickDuration(value, part, next))}
          >
            <SelectTrigger
              aria-label={`${label} for ${name}`}
              aria-invalid={errorId !== undefined}
              aria-describedby={errorId}
              className="w-28"
            >
              <SelectValue placeholder={label} />
            </SelectTrigger>
            <SelectContent className="max-h-64 min-w-28">
              {options.map((option) => (
                <SelectItem key={option} value={option}>
                  {option} {unit}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}
        {value ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Clear the duration for ${name}`}
            onClick={() => onChange("")}
          >
            <X aria-hidden />
          </Button>
        ) : null}
      </div>
      <p className="type-caption">0 h 0 min if not done</p>
    </div>
  );
}
