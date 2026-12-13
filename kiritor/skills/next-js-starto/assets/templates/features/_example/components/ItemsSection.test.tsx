import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../server/items", () => ({ getItems: async () => [{ id: "1", name: "Apple", createdAt: "x" }] }));
vi.mock("./ItemBrowser", () => ({
  ItemBrowser: ({ initialItems }: { initialItems: { name: string }[] }) => <p>{initialItems.map((i) => i.name).join(",")}</p>,
}));

import { ItemsSection } from "./ItemsSection";

describe("ItemsSection (Server Component)", () => {
  it("loads items on the server and passes them to the client browser", async () => {
    render(await ItemsSection()); // async Server Component: await it, then render the result
    expect(screen.getByText("Apple")).toBeInTheDocument();
  });
});
