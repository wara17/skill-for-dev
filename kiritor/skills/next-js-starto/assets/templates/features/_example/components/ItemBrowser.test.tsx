import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockItems = { state: {} as Record<string, unknown>, calls: [] as unknown[][] };
vi.mock("../hooks/useItems", () => ({ useItems: (...a: unknown[]) => (mockItems.calls.push(a), mockItems.state) }));
const mockDel = { state: {} as Record<string, unknown>, mutate: vi.fn() };
vi.mock("../hooks/useDeleteItem", () => ({ useDeleteItem: () => ({ mutate: mockDel.mutate, ...mockDel.state }) }));
vi.mock("../hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(v: T) => v }));

import { ItemBrowser } from "./ItemBrowser";

const list = [
  { id: "1", name: "Apple", createdAt: "x" },
  { id: "2", name: "Banana", createdAt: "x" },
];

beforeEach(() => {
  mockItems.state = { data: list, isPending: false, isError: false, error: null };
  mockItems.calls = [];
  mockDel.state = { isPending: false, isError: false, error: null };
  mockDel.mutate.mockReset();
});

describe("ItemBrowser", () => {
  it("lists items and deletes one", async () => {
    render(<ItemBrowser initialItems={list} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    await userEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    expect(mockDel.mutate).toHaveBeenCalledWith("1");
  });

  it("passes the trimmed search to the query, and no q when empty", async () => {
    render(<ItemBrowser initialItems={list} />);
    expect(mockItems.calls[0]).toEqual([{ q: undefined }, list]);
    await userEvent.type(screen.getByLabelText("Search"), " ap ");
    expect(mockItems.calls.at(-1)).toEqual([{ q: "ap" }, list]);
  });

  it("shows loading", () => {
    mockItems.state = { data: undefined, isPending: true, isError: false, error: null };
    render(<ItemBrowser initialItems={[]} />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByText("No items.")).not.toBeInTheDocument();
  });

  it("shows an empty state", () => {
    mockItems.state = { data: [], isPending: false, isError: false, error: null };
    render(<ItemBrowser initialItems={[]} />);
    expect(screen.getByText("No items.")).toBeInTheDocument();
  });

  it("shows query and delete errors", () => {
    mockItems.state = { data: undefined, isPending: false, isError: true, error: new Error("Load failed") };
    mockDel.state = { isPending: true, isError: true, error: new Error("Delete failed") };
    render(<ItemBrowser initialItems={[]} />);
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual(["Load failed", "Delete failed"]);
  });

  it("disables delete while a delete is running", () => {
    mockDel.state = { isPending: true, isError: false, error: null };
    render(<ItemBrowser initialItems={list} />);
    screen.getAllByRole("button", { name: "Delete" }).forEach((b) => expect(b).toBeDisabled());
  });
});
