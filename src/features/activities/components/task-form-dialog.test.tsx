import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query/query-client";
import { TaskFormDialog } from "./task-form-dialog";

const backend = vi.hoisted(() => ({ sent: [] as unknown[] }));
vi.mock("@/lib/api/browser", () => ({ browserApi: {} }));
vi.mock("../api", async (original) => {
  const task = { id: "t1", name: "Gym", description: null, type: "YES_NO", status: "ACTIVE" };
  return {
    ...(await original<typeof import("../api")>()),
    listTaskTypes: async () => ({ items: [] }),
    getTask: async () => ({ data: task, etag: '"v1"' }),
    updateTask: async (_api: unknown, id: string, etag: string, body: object) => {
      backend.sent.push({ id, etag, body });
      return { data: { ...task, ...body }, etag: '"v2"' };
    },
  };
});

beforeEach(() => {
  backend.sent = [];
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("Edit task (contract §3)", () => {
  it("changes the type, saying what happens to the answers so far", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={makeQueryClient()}>
        <TaskFormDialog taskId="t1" onClose={onClose} />
      </QueryClientProvider>,
    );
    const type = await screen.findByRole("combobox", { name: "Type" });
    expect(type).toHaveTextContent("Yes-No");
    expect(screen.queryByText(/applies from today/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    await user.click(type);
    await user.click(screen.getByRole("option", { name: "Count" }));
    expect(screen.getByText(/applies from today/)).toHaveTextContent("still answered as Yes-No");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(backend.sent).toEqual([{ id: "t1", etag: '"v1"', body: { type: "COUNT" } }]);
  });
});
