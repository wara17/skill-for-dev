/** @vitest-environment node */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const mockRequireSession = vi.fn();
vi.mock("@/lib/auth/session", () => ({ requireSession: () => mockRequireSession() }));
const mockGetItems = vi.fn();
vi.mock("@/features/_example/server/items", () => ({ getItems: (f: unknown) => mockGetItems(f) }));

import { GET } from "./route";

const call = (qs = "") => GET(new NextRequest(`http://localhost/api/example-items${qs}`));

beforeEach(() => {
  mockRequireSession.mockReset().mockResolvedValue({ token: "t" });
  mockGetItems.mockReset().mockResolvedValue([{ id: "1", name: "Apple", createdAt: "x" }]);
});

describe("GET /api/example-items", () => {
  it("returns items for a signed-in user, passing the search", async () => {
    const res = await call("?q=app");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "1", name: "Apple", createdAt: "x" }]);
    expect(mockGetItems).toHaveBeenCalledWith({ q: "app" });
  });

  it("works without a search", async () => {
    await call();
    expect(mockGetItems).toHaveBeenCalledWith({});
  });

  it("returns 401 without a session and does not load data", async () => {
    mockRequireSession.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "x"));
    const res = await call();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "ERROR", message: "Not signed in" });
    expect(mockGetItems).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid query", async () => {
    const res = await call(`?q=${"x".repeat(101)}`);
    expect(res.status).toBe(400);
  });

  it("passes backend status through without leaking details", async () => {
    mockGetItems.mockRejectedValue(new ApiError(503, "DOWN", "db host 10.0.0.5 unreachable"));
    const res = await call();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: "ERROR", message: "Request failed" });
  });

  it("returns 500 for unexpected errors", async () => {
    mockGetItems.mockRejectedValue(new TypeError("boom"));
    expect((await call()).status).toBe(500);
  });
});
