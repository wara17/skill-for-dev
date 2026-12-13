import { Suspense } from "react";
import { ItemsSection } from "@/features/_example/components/ItemsSection";

export default function ExampleItemsPage() {
  return (
    <main>
      <h1>Items</h1>
      {/* Request-time data (cookies) sits inside Suspense: required with cacheComponents, harmless without. */}
      <Suspense fallback={<p>Loading…</p>}>
        <ItemsSection />
      </Suspense>
    </main>
  );
}
