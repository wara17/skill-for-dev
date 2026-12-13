"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteItem } from "../actions";
import { itemKeys } from "../queries";

export function useDeleteItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const result = await deleteItem({ id });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: itemKeys.lists() }),
  });
}
