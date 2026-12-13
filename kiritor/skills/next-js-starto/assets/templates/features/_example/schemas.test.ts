import { describe, expect, it } from "vitest";
import { DeleteItemSchema, ItemFiltersSchema, ItemListSchema, ItemSchema } from "./schemas";

describe("schemas", () => {
  it("accepts a valid item and list", () => {
    const item = { id: "1", name: "Apple", createdAt: "2026-01-01" };
    expect(ItemSchema.parse(item)).toEqual(item);
    expect(ItemListSchema.parse([item])).toHaveLength(1);
  });

  it("rejects missing fields", () => {
    expect(ItemSchema.safeParse({ id: "1" }).success).toBe(false);
  });

  it("trims the search text and limits its length", () => {
    expect(ItemFiltersSchema.parse({ q: "  app  " })).toEqual({ q: "app" });
    expect(ItemFiltersSchema.parse({})).toEqual({});
    expect(ItemFiltersSchema.safeParse({ q: "x".repeat(101) }).success).toBe(false);
  });

  it("requires a non-empty id to delete", () => {
    expect(DeleteItemSchema.safeParse({ id: "" }).success).toBe(false);
    expect(DeleteItemSchema.parse({ id: "1" })).toEqual({ id: "1" });
  });
});
