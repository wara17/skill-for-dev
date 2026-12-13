import { Suspense } from "react";
import { ItemBrowser } from "@/features/_example/components/ItemBrowser";
import { getItems } from "@/features/_example/server/items";

export default function ExampleItemsPage() {
  return (
    <main>
      <h1>Items</h1>
      {/* Request-time data (cookies) must sit inside Suspense with cacheComponents. */}
      <Suspense fallback={<p>Loading…</p>}>
        <Items />
      </Suspense>
    </main>
  );
}

async function Items() {
  const items = await getItems();
  return <ItemBrowser initialItems={items} />;
}
