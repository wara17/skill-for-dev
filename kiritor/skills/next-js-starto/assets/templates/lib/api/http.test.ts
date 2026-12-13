import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { jsonResponse } from "@/test/render";
import { ApiError } from "./errors";
import { http } from "./http";

const realFetch = globalThis.fetch;
const fetchMock = vi.fn();
beforeEach(() => {
  globalThis.fetch = fetchMock;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  fetchMock.mockReset();
});

const Item = z.object({ id: z.string() });

describe("http", () => {
  it("GET parses the response with the schema and sends same-origin credentials", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "1" }));
    await expect(http.get("/api/x", Item)).resolves.toEqual({ id: "1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/x");
    expect(init).toMatchObject({ method: "GET", credentials: "same-origin", body: undefined });
    expect(init.headers).toEqual({ Accept: "application/json" });
  });

  it.each([
    ["post", "POST"],
    ["put", "PUT"],
    ["patch", "PATCH"],
  ] as const)("%s sends a JSON body", async (fn, method) => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "1" }));
    await http[fn]("/api/x", { a: 1 }, Item, { headers: { "X-Test": "1" } });
    const init = fetchMock.mock.calls[0][1];
    expect(init.method).toBe(method);
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toEqual({ Accept: "application/json", "Content-Type": "application/json", "X-Test": "1" });
  });

  it("DELETE handles 204 No Content", async () => {
    fetchMock.mockResolvedValue(jsonResponse(null, 204));
    await expect(http.delete("/api/x/1", z.null())).resolves.toBeNull();
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
  });

  it("throws ApiError with the backend code and message", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: "FORBIDDEN", message: "No" }, 403));
    await expect(http.get("/api/x", Item)).rejects.toMatchObject({ status: 403, code: "FORBIDDEN", message: "No" });
  });

  it("falls back to HTTP_ERROR and statusText when the error body is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 500, statusText: "Server Error" }));
    await expect(http.get("/api/x", Item)).rejects.toMatchObject({ status: 500, code: "HTTP_ERROR", message: "Server Error" });
  });

  it("rejects an unexpected response shape", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ wrong: true }));
    const err = await http.get("/api/x", Item).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 500, code: "INVALID_RESPONSE" });
  });
});
