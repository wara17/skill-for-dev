import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const mockRequireSession = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireSession: () => mockRequireSession() }));
const mockRemoveItem = vi.fn();
vi.mock("./server/items", () => ({ removeItem: (id: string) => mockRemoveItem(id) }));
const mockRevalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => mockRevalidatePath(p) }));

import { deleteItem } from "./actions";

beforeEach(() => {
  mockRequireSession.mockReset().mockResolvedValue({ token: "t" });
  mockRemoveItem.mockReset().mockResolvedValue(undefined);
  mockRevalidatePath.mockReset();
});

describe("deleteItem (Server Action)", () => {
  it("deletes and revalidates when signed in with valid input", async () => {
    await expect(deleteItem({ id: "1" })).resolves.toEqual({ ok: true });
    expect(mockRemoveItem).toHaveBeenCalledWith("1");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/example-items");
  });

  it("refuses without a session and never touches data", async () => {
    mockRequireSession.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    await expect(deleteItem({ id: "1" })).resolves.toEqual({ ok: false, error: "Your session has expired. Please sign in again." });
    expect(mockRemoveItem).not.toHaveBeenCalled();
  });

  it("rejects invalid input", async () => {
    await expect(deleteItem({ id: "" })).resolves.toEqual({ ok: false, error: "Invalid input" });
    await expect(deleteItem("nope")).resolves.toEqual({ ok: false, error: "Invalid input" });
    expect(mockRemoveItem).not.toHaveBeenCalled();
  });

  it("returns a safe message and logs nothing sensitive on unexpected errors", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockRemoveItem.mockRejectedValue(new Error("db password=hunter2"));
    await expect(deleteItem({ id: "1" })).resolves.toEqual({ ok: false, error: "Something went wrong. Please try again." });
    expect(log).toHaveBeenCalledWith("[deleteItem] unexpected error");
    expect(JSON.stringify(log.mock.calls)).not.toContain("hunter2");
  });
});
