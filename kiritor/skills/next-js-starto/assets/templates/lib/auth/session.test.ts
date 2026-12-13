import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieGet = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: cookieGet }) }));
vi.mock("@/config/env", () => ({ env: { SESSION_COOKIE_NAME: "session" } }));

import { getSession, requireSession } from "./session";

beforeEach(() => cookieGet.mockReset());

describe("session", () => {
  it("returns the session when the cookie exists", async () => {
    cookieGet.mockReturnValue({ value: "tok" });
    await expect(getSession()).resolves.toEqual({ token: "tok" });
    await expect(requireSession()).resolves.toEqual({ token: "tok" });
    expect(cookieGet).toHaveBeenCalledWith("session");
  });

  it("returns null / throws 401 without a cookie", async () => {
    cookieGet.mockReturnValue(undefined);
    await expect(getSession()).resolves.toBeNull();
    await expect(requireSession()).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });
});
