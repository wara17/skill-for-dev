import { act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHookWithQuery } from "@/test/render";

const mockDeleteItem = vi.fn();
vi.mock("../actions", () => ({ deleteItem: (i: unknown) => mockDeleteItem(i) }));

import { useDeleteItem } from "./useDeleteItem";

beforeEach(() => mockDeleteItem.mockReset());

describe("useDeleteItem", () => {
  it("calls the Server Action and invalidates item lists on success", async () => {
    mockDeleteItem.mockResolvedValue({ ok: true });
    const { result, client } = renderHookWithQuery(() => useDeleteItem());
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await act(() => result.current.mutateAsync("1"));
    expect(mockDeleteItem).toHaveBeenCalledWith({ id: "1" });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["items", "list"] });
  });

  it("surfaces the action's error message", async () => {
    mockDeleteItem.mockResolvedValue({ ok: false, error: "No permission" });
    const { result } = renderHookWithQuery(() => useDeleteItem());
    act(() => result.current.mutate("1"));
    await waitFor(() => expect(result.current.error?.message).toBe("No permission"));
  });
});
