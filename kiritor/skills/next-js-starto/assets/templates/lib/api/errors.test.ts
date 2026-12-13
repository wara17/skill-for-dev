import { describe, expect, it } from "vitest";
import { ApiError, isApiError, toUserMessage } from "./errors";

describe("ApiError", () => {
  it("keeps status, code and message", () => {
    const e = new ApiError(404, "NOT_FOUND", "missing");
    expect(e).toBeInstanceOf(Error);
    expect([e.name, e.status, e.code, e.message]).toEqual(["ApiError", 404, "NOT_FOUND", "missing"]);
  });

  it("isApiError tells ApiError apart from other errors", () => {
    expect(isApiError(new ApiError(500, "X", "x"))).toBe(true);
    expect(isApiError(new Error("x"))).toBe(false);
    expect(isApiError("x")).toBe(false);
  });
});

describe("toUserMessage", () => {
  it.each([
    [401, "Your session has expired. Please sign in again."],
    [403, "You do not have permission to do this."],
    [404, "Not found."],
  ])("maps %i to a safe message", (status, text) => {
    expect(toUserMessage(new ApiError(status, "C", "backend detail"))).toBe(text);
  });

  it("shows the validation message for 400/422, with a fallback", () => {
    expect(toUserMessage(new ApiError(422, "V", "Name is required"))).toBe("Name is required");
    expect(toUserMessage(new ApiError(400, "V", ""))).toBe("Please check the form.");
  });

  it("never leaks other errors", () => {
    expect(toUserMessage(new ApiError(500, "DB", "SQL syntax error near users"))).toBe("Something went wrong. Please try again.");
    expect(toUserMessage(new Error("boom"))).toBe("Something went wrong. Please try again.");
  });
});
