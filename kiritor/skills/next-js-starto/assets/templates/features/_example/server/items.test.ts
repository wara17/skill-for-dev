import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api/server-client", () => ({ serverApi: api }));

import { ItemListSchema } from "../schemas";
import { getItems, removeItem } from "./items";

beforeEach(() => {
  api.get.mockReset().mockResolvedValue([]);
  api.delete.mockReset().mockResolvedValue(null);
});

describe("items data access", () => {
  it("lists items, with and without a search", async () => {
    await getItems();
    expect(api.get).toHaveBeenLastCalledWith("/items", ItemListSchema);
    await getItems({ q: "a b" });
    expect(api.get).toHaveBeenLastCalledWith("/items?q=a%20b", ItemListSchema);
  });

  it("deletes by encoded id", async () => {
    await removeItem("a/b");
    expect(api.delete).toHaveBeenCalledWith("/items/a%2Fb", expect.anything());
  });
});
