import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHookWithQuery } from "@/test/render";

const mockGet = vi.fn();
vi.mock("@/lib/api/http", () => ({ http: { get: (...a: unknown[]) => mockGet(...a) } }));

import { useItems } from "./useItems";

const seed = [{ id: "1", name: "Seed", createdAt: "x" }];
beforeEach(() => mockGet.mockReset().mockResolvedValue([{ id: "2", name: "Fetched", createdAt: "x" }]));

describe("useItems", () => {
  it("uses the server-rendered list as initial data for the unfiltered query", () => {
    const { result } = renderHookWithQuery(() => useItems({}, seed));
    expect(result.current.data).toEqual(seed);
    expect(mockGet).not.toHaveBeenCalled(); // fresh thanks to initialData + staleTime
  });

  it("fetches when searching, ignoring the seed", async () => {
    const { result } = renderHookWithQuery(() => useItems({ q: "fe" }, seed));
    await waitFor(() => expect(result.current.data?.[0].name).toBe("Fetched"));
    expect(mockGet).toHaveBeenCalledWith("/api/example-items?q=fe", expect.anything(), expect.anything());
  });
});
