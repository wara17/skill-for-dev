import { beforeEach, describe, expect, it, vi } from "vitest";

const mockApi = { get: vi.fn(), delete: vi.fn() };
vi.mock("@/lib/api/server-client", () => ({ get serverApi() { return mockApi; } }));

import { ItemListSchema } from "../schemas";
import { getItems, removeItem } from "./items";

beforeEach(() => {
  mockApi.get.mockReset().mockResolvedValue([]);
  mockApi.delete.mockReset().mockResolvedValue(null);
});

describe("items data access", () => {
  it("lists items, with and without a search", async () => {
    await getItems();
    expect(mockApi.get).toHaveBeenLastCalledWith("/items", ItemListSchema);
    await getItems({ q: "a b" });
    expect(mockApi.get).toHaveBeenLastCalledWith("/items?q=a%20b", ItemListSchema);
  });

  it("deletes by encoded id", async () => {
    await removeItem("a/b");
    expect(mockApi.delete).toHaveBeenCalledWith("/items/a%2Fb", expect.anything());
  });
});
