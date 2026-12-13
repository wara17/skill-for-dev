import { queryOptions } from "@tanstack/react-query";
import { http } from "@/lib/api/http";
import { ItemListSchema, type ItemFilters } from "./schemas";

export const itemKeys = {
  all: ["items"] as const,
  lists: () => [...itemKeys.all, "list"] as const,
  list: (filters: ItemFilters) => [...itemKeys.lists(), filters] as const,
};

export const itemsQueryOptions = (filters: ItemFilters) =>
  queryOptions({
    queryKey: itemKeys.list(filters),
    queryFn: ({ signal }) => {
      const qs = filters.q ? `?q=${encodeURIComponent(filters.q)}` : "";
      return http.get(`/api/example-items${qs}`, ItemListSchema, { signal });
    },
  });
