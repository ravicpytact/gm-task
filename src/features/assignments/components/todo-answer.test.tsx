import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api";
import { useAnswerDrafts } from "../store";
import type { Todo } from "../types";
import { TodoAnswer } from "./todo-answer";

const base = { options: [], accepts_time: false, has_other: false };
const duration: Schemas["TaskTypeRead"] = {
  ...base,
  type: "DURATION",
  label: "Duration",
  accepts_duration: true,
  accepts_count: false,
};
const count: Schemas["TaskTypeRead"] = {
  ...base,
  type: "COUNT",
  label: "Count",
  accepts_duration: false,
  accepts_count: true,
};
const todo = (type: string) => ({ id: "t1", task: { name: "Reading", type } }) as Todo;
const draft = () => useAnswerDrafts.getState().drafts.t1?.text;

beforeEach(() => {
  // jsdom lacks what the dropdown uses to open and scroll.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  cleanup();
  useAnswerDrafts.getState().clear();
});

describe("answering Duration and Count", () => {
  it("picks hours and minutes from dropdowns, and takes them back", async () => {
    const user = userEvent.setup();
    render(<TodoAnswer todo={todo("DURATION")} type={duration} />);
    await user.click(screen.getByRole("combobox", { name: "Hours for Reading" }));
    expect(screen.getAllByRole("option")).toHaveLength(24);
    await user.click(screen.getByRole("option", { name: "1 h" }));
    await user.click(screen.getByRole("combobox", { name: "Minutes for Reading" }));
    expect(screen.getAllByRole("option")).toHaveLength(12);
    await user.click(screen.getByRole("option", { name: "20 min" }));
    expect(draft()).toBe("1:20");
    await user.click(screen.getByRole("button", { name: "Clear the duration for Reading" }));
    expect(draft()).toBeUndefined();
    expect(screen.getByRole("combobox", { name: "Hours for Reading" })).toHaveTextContent("Hours");
  });

  it("types a count into one field, without options", async () => {
    render(<TodoAnswer todo={todo("COUNT")} type={count} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Count for Reading" }), "40");
    expect(draft()).toBe("40");
  });
});
