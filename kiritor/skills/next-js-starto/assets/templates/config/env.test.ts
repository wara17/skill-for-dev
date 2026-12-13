import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const original = process.env;
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
};
const load = async () => (await import("./env")).env;

describe("env", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env = { ...original };
  });
  afterEach(() => {
    process.env = original;
  });

  it("applies defaults", async () => {
    setEnv({ API_BASE_URL: undefined, SESSION_COOKIE_NAME: undefined });
    const env = await load();
    expect(env.SESSION_COOKIE_NAME).toBe("session");
    expect(env.API_BASE_URL).toBeUndefined();
  });

  it("reads valid values", async () => {
    setEnv({ API_BASE_URL: "https://api.example.com", SESSION_COOKIE_NAME: "sid" });
    const env = await load();
    expect(env).toMatchObject({ API_BASE_URL: "https://api.example.com", SESSION_COOKIE_NAME: "sid" });
  });

  it("fails fast and names the bad field without printing its value", async () => {
    setEnv({ API_BASE_URL: "not-a-url-SECRET" });
    const err = await load().catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Invalid env: API_BASE_URL");
    expect((err as Error).message).not.toContain("SECRET");
  });
});
