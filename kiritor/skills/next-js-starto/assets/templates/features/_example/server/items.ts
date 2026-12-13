import "server-only";
import { cache } from "react";
import { z } from "zod";
import { serverApi } from "@/lib/api/server-client";
import { ItemListSchema, type ItemFilters } from "../schemas";

/** Cached per request: several server components can call it without refetching. */
export const getItems = cache(async (filters: ItemFilters = {}) => {
  const qs = filters.q ? `?q=${encodeURIComponent(filters.q)}` : "";
  return serverApi.get(`/items${qs}`, ItemListSchema);
});

export async function removeItem(id: string) {
  await serverApi.delete(`/items/${encodeURIComponent(id)}`, z.unknown());
}
