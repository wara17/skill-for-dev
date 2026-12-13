import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHookWithQuery } from "@/test/render";

const get = vi.fn();
vi.mock("@/lib/api/http", () => ({ http: { get: (...a: unknown[]) => get(...a) } }));

import { useItems } from "./useItems";

const seed = [{ id: "1", name: "Seed", createdAt: "x" }];
beforeEach(() => get.mockReset().mockResolvedValue([{ id: "2", name: "Fetched", createdAt: "x" }]));

describe("useItems", () => {
  it("uses the server-rendered list as initial data for the unfiltered query", () => {
    const { result } = renderHookWithQuery(() => useItems({}, seed));
    expect(result.current.data).toEqual(seed);
    expect(get).not.toHaveBeenCalled(); // fresh thanks to initialData + staleTime
  });

  it("fetches when searching, ignoring the seed", async () => {
    const { result } = renderHookWithQuery(() => useItems({ q: "fe" }, seed));
    await waitFor(() => expect(result.current.data?.[0].name).toBe("Fetched"));
    expect(get).toHaveBeenCalledWith("/api/example-items?q=fe", expect.anything(), expect.anything());
  });
});
