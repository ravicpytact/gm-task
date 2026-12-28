import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SearchableSelect } from "./searchable-select";

const options = [
  { value: "a", label: "Asha" },
  { value: "b", label: "Bina" },
];
const common = {
  options,
  onSearch: () => {},
  placeholder: "Choose",
  searchPlaceholder: "Search",
  emptyText: "None",
  "aria-label": "People",
  modal: true,
};

function Multi() {
  const [value, setValue] = useState<string[]>([]);
  return <SearchableSelect {...common} multiple value={value} onChange={setValue} />;
}

function Single() {
  const [value, setValue] = useState<string | null>(null);
  return <SearchableSelect {...common} value={value} onChange={setValue} />;
}

const trigger = () => screen.getByRole("combobox", { name: "People" });
const listIsClosed = () =>
  waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());

beforeEach(() => {
  // jsdom lacks what the list uses to measure and scroll.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("choosing several", () => {
  it("stays open while choosing; Done closes it and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<Multi />);
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: "Asha" }));
    await user.click(screen.getByRole("option", { name: "Bina" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    await listIsClosed();
    expect(trigger()).toHaveTextContent("2 selected");
    expect(trigger()).toHaveFocus();
  });

  it("reaches Done with Tab, and Enter there does not change the choice", async () => {
    const user = userEvent.setup();
    render(<Multi />);
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: "Asha" }));
    screen.getByPlaceholderText("Search").focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await listIsClosed();
    expect(trigger()).toHaveTextContent("1 selected");
    expect(trigger()).toHaveFocus();
  });

  it("closes only the list on Escape, not the dialog around it", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Assign</DialogTitle>
          <Multi />
        </DialogContent>
      </Dialog>,
    );
    await user.click(trigger());
    await user.keyboard("{Escape}");
    await listIsClosed();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveFocus();
  });
});

describe("options that can't be chosen", () => {
  const taken = [options[0]!, { value: "b", label: "Bina", unavailable: "Already assigned" }];

  it("shows why, and ignores a click and Enter", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onChange = vi.fn();
    render(
      <SearchableSelect
        {...common}
        options={[taken[1]!]}
        multiple
        value={[]}
        onChange={onChange}
      />,
    );
    await user.click(trigger());
    const option = screen.getByRole("option", { name: /Bina/ });
    expect(option).toHaveTextContent("Already assigned");
    expect(option).toHaveAttribute("aria-disabled", "true");
    await user.click(option);
    await user.type(screen.getByPlaceholderText("Search"), "{Enter}");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can still be taken out when it was already chosen", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SearchableSelect {...common} options={taken} multiple value={["b"]} onChange={onChange} />,
    );
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: /Bina/ }));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});

describe("choosing one", () => {
  it("closes on choosing and has no Done", async () => {
    const user = userEvent.setup();
    render(<Single />);
    await user.click(trigger());
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Bina" }));
    await listIsClosed();
    expect(trigger()).toHaveTextContent("Bina");
  });
});
