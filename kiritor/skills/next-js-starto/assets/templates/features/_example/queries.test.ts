import { describe, expect, it, vi } from "vitest";

const mockGet = vi.fn();
vi.mock("@/lib/api/http", () => ({ http: { get: (...a: unknown[]) => mockGet(...a) } }));

import { itemKeys, itemsQueryOptions } from "./queries";
import { ItemListSchema } from "./schemas";

describe("item queries", () => {
  it("builds hierarchical keys", () => {
    expect(itemKeys.all).toEqual(["items"]);
    expect(itemKeys.lists()).toEqual(["items", "list"]);
    expect(itemKeys.list({ q: "a" })).toEqual(["items", "list", { q: "a" }]);
  });

  it("calls the BFF endpoint with and without a search", async () => {
    mockGet.mockResolvedValue([]);
    const signal = new AbortController().signal;
    const run = (q?: string) => (itemsQueryOptions({ q }).queryFn as (c: { signal: AbortSignal }) => unknown)({ signal });
    await run();
    expect(mockGet).toHaveBeenLastCalledWith("/api/example-items", ItemListSchema, { signal });
    await run("a&b");
    expect(mockGet).toHaveBeenLastCalledWith("/api/example-items?q=a%26b", ItemListSchema, { signal });
  });
});
