import { z } from "zod";

export const ItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.string(),
});
export type Item = z.infer<typeof ItemSchema>;

export const ItemListSchema = z.array(ItemSchema);

export const ItemFiltersSchema = z.object({
  q: z.string().trim().max(100).optional(),
});
export type ItemFilters = z.infer<typeof ItemFiltersSchema>;

export const DeleteItemSchema = z.object({ id: z.string().min(1) });
