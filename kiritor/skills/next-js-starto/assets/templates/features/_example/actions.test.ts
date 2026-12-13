import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const requireSession = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireSession: () => requireSession() }));
const removeItem = vi.fn();
vi.mock("./server/items", () => ({ removeItem: (id: string) => removeItem(id) }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));

import { deleteItem } from "./actions";

beforeEach(() => {
  requireSession.mockReset().mockResolvedValue({ token: "t" });
  removeItem.mockReset().mockResolvedValue(undefined);
  revalidatePath.mockReset();
});

describe("deleteItem (Server Action)", () => {
  it("deletes and revalidates when signed in with valid input", async () => {
    await expect(deleteItem({ id: "1" })).resolves.toEqual({ ok: true });
    expect(removeItem).toHaveBeenCalledWith("1");
    expect(revalidatePath).toHaveBeenCalledWith("/example-items");
  });

  it("refuses without a session and never touches data", async () => {
    requireSession.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    await expect(deleteItem({ id: "1" })).resolves.toEqual({ ok: false, error: "Your session has expired. Please sign in again." });
    expect(removeItem).not.toHaveBeenCalled();
  });

  it("rejects invalid input", async () => {
    await expect(deleteItem({ id: "" })).resolves.toEqual({ ok: false, error: "Invalid input" });
    await expect(deleteItem("nope")).resolves.toEqual({ ok: false, error: "Invalid input" });
    expect(removeItem).not.toHaveBeenCalled();
  });

  it("returns a safe message and logs nothing sensitive on unexpected errors", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    removeItem.mockRejectedValue(new Error("db password=hunter2"));
    await expect(deleteItem({ id: "1" })).resolves.toEqual({ ok: false, error: "Something went wrong. Please try again." });
    expect(log).toHaveBeenCalledWith("[deleteItem] unexpected error");
    expect(JSON.stringify(log.mock.calls)).not.toContain("hunter2");
  });
});
