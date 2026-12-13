"use client";
import { useState } from "react";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useDeleteItem } from "../hooks/useDeleteItem";
import { useItems } from "../hooks/useItems";
import type { Item } from "../schemas";

/** Interactive part only: search-as-you-type + delete. Rendering stays simple. */
export function ItemBrowser({ initialItems }: { initialItems: Item[] }) {
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const { data: items = [], isPending, isError, error } = useItems({ q: q || undefined }, initialItems);
  const del = useDeleteItem();

  return (
    <section>
      <label>
        Search <input value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>

      {isPending && <p>Loading…</p>}
      {isError && <p role="alert">{error.message}</p>}
      {!isPending && !isError && items.length === 0 && <p>No items.</p>}
      {del.isError && <p role="alert">{del.error.message}</p>}

      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.name}{" "}
            <button type="button" disabled={del.isPending} onClick={() => del.mutate(item.id)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
