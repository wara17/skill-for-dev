import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCookieGet = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mockCookieGet }) }));
vi.mock("@/config/env", () => ({ env: { SESSION_COOKIE_NAME: "session" } }));

import { getSession, requireSession } from "./session";

beforeEach(() => mockCookieGet.mockReset());

describe("session", () => {
  it("returns the session when the cookie exists", async () => {
    mockCookieGet.mockReturnValue({ value: "tok" });
    await expect(getSession()).resolves.toEqual({ token: "tok" });
    await expect(requireSession()).resolves.toEqual({ token: "tok" });
    expect(mockCookieGet).toHaveBeenCalledWith("session");
  });

  it("returns null / throws 401 without a cookie", async () => {
    mockCookieGet.mockReturnValue(undefined);
    await expect(getSession()).resolves.toBeNull();
    await expect(requireSession()).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });
});
