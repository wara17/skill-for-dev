import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { getQueryClient } from "./get-query-client";

// Browser side (jsdom). The server side is in get-query-client.server.test.ts.
describe("getQueryClient in the browser", () => {
  it("reuses one client with the app defaults", () => {
    const a = getQueryClient();
    expect(a).toBeInstanceOf(QueryClient);
    expect(getQueryClient()).toBe(a);
    expect(a.getDefaultOptions().queries).toMatchObject({ staleTime: 60_000, retry: 1 });
  });
});
