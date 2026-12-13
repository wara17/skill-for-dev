/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import { getQueryClient } from "./get-query-client";

describe("getQueryClient on the server", () => {
  it("creates a new client per call so users never share cache", () => {
    expect(getQueryClient()).not.toBe(getQueryClient());
  });
});
