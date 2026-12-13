"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Item, ItemFilters } from "../schemas";
import { itemsQueryOptions } from "../queries";

export function useItems(filters: ItemFilters, initialData?: Item[]) {
  return useQuery({
    ...itemsQueryOptions(filters),
    // Server-rendered list seeds the first (unfiltered) query only.
    initialData: filters.q ? undefined : initialData,
    placeholderData: keepPreviousData,
  });
}
