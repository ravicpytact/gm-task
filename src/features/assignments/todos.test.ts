import { describe, expect, it } from "vitest";
import { formatMonth, formatMonthShort } from "@/lib/format";
import { OTHER_CHOICE } from "./constants";
import { countAnswerSchema, otherAnswerSchema, timeAnswerSchema } from "./schemas";
import {
  addDays,
  answerText,
  calendarWeeks,
  draftAnswer,
  durationText,
  pickDuration,
  shiftMonth,
  toHistoryQuery,
  toTodoListQuery,
  weekRange,
} from "./utils";

describe("calendar days", () => {
  it("adds days across months and leap days", () => {
    expect(addDays("2026-09-30", 1)).toBe("2026-10-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("finds Monday to Sunday of a week", () => {
    expect(weekRange("2026-10-03")).toEqual({ from: "2026-09-28", to: "2026-10-04" }); // a Saturday
    expect(weekRange("2026-09-28")).toEqual({ from: "2026-09-28", to: "2026-10-04" }); // a Monday
    expect(weekRange("2026-10-04")).toEqual({ from: "2026-09-28", to: "2026-10-04" }); // a Sunday
  });
  it("moves and names months", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(formatMonth("2026-10")).toBe("October 2026");
    expect(formatMonthShort("2026-09")).toBe("Sep");
  });
  it("lays a month out in Monday-first weeks", () => {
    const weeks = calendarWeeks("2026-10"); // 1 Oct 2026 is a Thursday
    expect(weeks[0]).toEqual([
      null,
      null,
      null,
      "2026-10-01",
      "2026-10-02",
      "2026-10-03",
      "2026-10-04",
    ]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });
});

describe("queries", () => {
  it("leaves the date out for today, so the server decides it", () => {
    expect(toTodoListQuery({ date: null, frequency: null, search: "" })).toEqual({
      date: undefined,
      frequency: undefined,
      search: undefined,
      page_size: 20,
    });
  });
  it("defaults history to the current week", () => {
    const query = toHistoryQuery(
      {
        from: null,
        to: null,
        user: null,
        task: null,
        frequency: "DAILY",
        type: "YES_NO",
        answer: "NO",
      },
      "2026-10-03",
    );
    expect(query).toMatchObject({
      date_from: "2026-09-28",
      date_to: "2026-10-04",
      frequency: "DAILY",
      type: "YES_NO",
      answer: "NO",
    });
  });
});

describe("answers (contract §3–4)", () => {
  const food = { type: "FOOD", options: [{ value: "AVERAGE", label: "Average" }] };
  it("shows answers as words", () => {
    expect(answerText({ response_value: "AVERAGE", is_other: false }, food)).toBe("Average");
    expect(answerText({ response_value: "10", is_other: true }, undefined)).toBe("10 (Other)");
    expect(answerText({ response_value: "06:30", is_other: false }, undefined)).toBe("06:30");
  });
  it("takes a 24-hour time", () => {
    expect(timeAnswerSchema.safeParse("06:30").success).toBe(true);
    expect(timeAnswerSchema.safeParse("24:00").success).toBe(false);
    expect(timeAnswerSchema.safeParse("6:30").success).toBe(false);
  });
  it("takes Other as a whole number of 5 or more", () => {
    expect(otherAnswerSchema.safeParse(" 10 ").data).toBe("10");
    for (const bad of ["4", "5.5", "", "abc", "-7"]) {
      expect(otherAnswerSchema.safeParse(bad).error?.issues[0]?.message).toBe(
        "Enter a whole number of 5 or more.",
      );
    }
  });
});

describe("Duration and Count (contract §3–4)", () => {
  const duration = { accepts_time: false, accepts_duration: true };
  const count = { accepts_time: false, accepts_count: true };
  const draft = (text: string) => ({ taskType: "X", choice: null, text });
  const ready = (value: string) => ({
    state: "ready",
    body: { response_value: value, is_other: false },
  });

  it("shows a duration as hours and minutes", () => {
    expect(["80", "45", "120", "0", "1435"].map(durationText)).toEqual([
      "1 h 20 min",
      "45 min",
      "2 h",
      "0 min",
      "23 h 55 min",
    ]);
  });
  it("takes one pick above 0 as complete, and waits for both when the first is 0", () => {
    expect(pickDuration("", "minutes", "30")).toBe("0:30");
    expect(pickDuration("", "hours", "2")).toBe("2:0");
    expect(pickDuration("", "hours", "0")).toBe("0:");
    expect(pickDuration("0:", "minutes", "0")).toBe("0:0");
    expect(pickDuration("0:30", "hours", "1")).toBe("1:30");
  });
  it("sends a duration as total minutes", () => {
    expect(draftAnswer(draft("1:20"), duration)).toEqual(ready("80"));
    expect(draftAnswer(draft("0:0"), duration)).toEqual(ready("0"));
    expect(draftAnswer(draft(""), duration)).toEqual({ state: "empty" });
    expect(draftAnswer(draft("0:"), duration)).toEqual({
      state: "invalid",
      message: "Choose hours and minutes.",
    });
  });
  it("sends a count as a whole number, 0 included", () => {
    expect(draftAnswer(draft(" 040 "), count)).toEqual(ready("40"));
    expect(draftAnswer(draft("0"), count)).toEqual(ready("0"));
    for (const bad of ["2.5", "-1", "abc", "1234567890"]) {
      expect(countAnswerSchema.safeParse(bad).error?.issues[0]?.message).toBe(
        "Enter a whole number of 0 or more.",
      );
    }
  });
});

describe("answer drafts (choose, then Submit)", () => {
  const choiceType = { accepts_time: false };
  const timeType = { accepts_time: true };
  const draft = (choice: string | null, text = "") => ({ taskType: "X", choice, text });

  it("sends a choice as it is", () => {
    expect(draftAnswer(draft("YES"), choiceType)).toEqual({
      state: "ready",
      body: { response_value: "YES", is_other: false },
    });
  });
  it("waits for a value on Other and Time", () => {
    expect(draftAnswer(draft(OTHER_CHOICE), choiceType)).toEqual({ state: "empty" });
    expect(draftAnswer(draft(null), timeType)).toEqual({ state: "empty" });
  });
  it("checks Other and Time by the backend's rules", () => {
    expect(draftAnswer(draft(OTHER_CHOICE, "4"), choiceType)).toEqual({
      state: "invalid",
      message: "Enter a whole number of 5 or more.",
    });
    expect(draftAnswer(draft(OTHER_CHOICE, " 10 "), choiceType)).toEqual({
      state: "ready",
      body: { response_value: "10", is_other: true },
    });
    expect(draftAnswer(draft(null, "06:30"), timeType)).toEqual({
      state: "ready",
      body: { response_value: "06:30", is_other: false },
    });
  });
  it("ignores a draft until its task type is known", () => {
    expect(draftAnswer(draft("YES"), undefined)).toEqual({ state: "empty" });
  });
});
