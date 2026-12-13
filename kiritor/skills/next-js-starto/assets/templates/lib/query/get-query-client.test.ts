import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mode = vi.hoisted(() => ({ isServer: false }));
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return { ...actual, get isServer() { return mode.isServer; } };
});

describe("getQueryClient", () => {
  beforeEach(() => vi.resetModules());

  it("reuses one client in the browser", async () => {
    mode.isServer = false;
    const { getQueryClient } = await import("./get-query-client");
    const a = getQueryClient();
    expect(a).toBeInstanceOf(QueryClient);
    expect(getQueryClient()).toBe(a);
    expect(a.getDefaultOptions().queries).toMatchObject({ staleTime: 60_000, retry: 1 });
  });

  it("creates a new client per call on the server", async () => {
    mode.isServer = true;
    const { getQueryClient } = await import("./get-query-client");
    expect(getQueryClient()).not.toBe(getQueryClient());
  });
});
