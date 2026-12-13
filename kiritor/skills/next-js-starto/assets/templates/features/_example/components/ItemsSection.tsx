import { getItems } from "../server/items";
import { ItemBrowser } from "./ItemBrowser";

/** Server Component: loads the first page of items, then hands over to the client browser. */
export async function ItemsSection() {
  const items = await getItems();
  return <ItemBrowser initialItems={items} />;
}
