import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { jsonResponse } from "@/test/render";

// Mocks are hoisted above these consts, so factories read them lazily (getter / arrow).
// The `mock` prefix keeps this file portable to Jest.
const mockCookieGet = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mockCookieGet }) }));
const mockConnection = vi.fn(async () => {});
vi.mock("next/server", () => ({ connection: () => mockConnection() }));
const mockEnv = { API_BASE_URL: "https://api.test" as string | undefined, SESSION_COOKIE_NAME: "session" };
vi.mock("@/config/env", () => ({ get env() { return mockEnv; } }));

import { serverApi } from "./server-client";

const fetchMock = vi.fn();
const Item = z.object({ id: z.string() });

const realFetch = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = fetchMock;
  mockEnv.API_BASE_URL = "https://api.test";
  mockCookieGet.mockReturnValue({ value: "tok" });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  fetchMock.mockReset();
});

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url: String(url), init, headers: init.headers as Headers };
};

describe("serverApi", () => {
  it("waits for request time, sends the session token as Bearer and never caches user data", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "1" }));
    await expect(serverApi.get("/items", Item)).resolves.toEqual({ id: "1" });
    expect(mockConnection).toHaveBeenCalled();
    expect(mockCookieGet).toHaveBeenCalledWith("session");
    const { url, init, headers } = lastCall();
    expect(url).toBe("https://api.test/items");
    expect(init).toMatchObject({ method: "GET", cache: "no-store", body: undefined });
    expect(headers.get("Authorization")).toBe("Bearer tok");
    expect(headers.get("Content-Type")).toBeNull();
  });

  it.each([
    ["post", "POST"],
    ["put", "PUT"],
    ["patch", "PATCH"],
  ] as const)("%s sends JSON", async (fn, method) => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "1" }));
    await serverApi[fn]("/items", { a: 1 }, Item, { init: { headers: { "X-Trace": "t" } } });
    const { init, headers } = lastCall();
    expect(init.method).toBe(method);
    expect(init.body).toBe('{"a":1}');
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("X-Trace")).toBe("t");
  });

  it("delete handles 204", async () => {
    fetchMock.mockResolvedValue(jsonResponse(null, 204));
    await expect(serverApi.delete("/items/1", z.null())).resolves.toBeNull();
  });

  it("public calls skip the cookie and allow caching", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "1" }));
    await serverApi.get("/public", Item, { auth: false });
    const { init, headers } = lastCall();
    expect(mockCookieGet).not.toHaveBeenCalled();
    expect(headers.get("Authorization")).toBeNull();
    expect(init.cache).toBeUndefined();
  });

  it("fails with 401 and does not call the backend when there is no session", async () => {
    mockCookieGet.mockReturnValue(undefined);
    await expect(serverApi.get("/items", Item)).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails clearly when API_BASE_URL is missing", async () => {
    mockEnv.API_BASE_URL = undefined;
    await expect(serverApi.get("/items", Item)).rejects.toMatchObject({ status: 500, code: "CONFIG" });
  });

  it("maps backend errors and logs only method, path and status", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue(jsonResponse({ code: "NOPE", message: "denied" }, 403));
    await expect(serverApi.get("/items", Item)).rejects.toMatchObject({ status: 403, code: "NOPE", message: "denied" });
    expect(log).toHaveBeenCalledWith("[api] GET /items -> 403");
    expect(JSON.stringify(log.mock.calls)).not.toContain("tok");
  });

  it("uses fallbacks when the error body is not JSON", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response("oops", { status: 502 }));
    await expect(serverApi.get("/items", Item)).rejects.toMatchObject({ status: 502, code: "BACKEND_ERROR", message: "Backend error" });
  });

  it("rejects an unexpected response shape with 502", async () => {
    fetchMock.mockResolvedValue(jsonResponse([{ nope: 1 }]));
    await expect(serverApi.get("/items", Item)).rejects.toMatchObject({ status: 502, code: "INVALID_RESPONSE" });
  });
});
