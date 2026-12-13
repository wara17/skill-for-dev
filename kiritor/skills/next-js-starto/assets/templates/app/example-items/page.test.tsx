import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/_example/components/ItemsSection", () => ({ ItemsSection: () => <p>items section</p> }));

import ExampleItemsPage from "./page";

describe("/example-items page", () => {
  it("renders the heading and the items section", () => {
    render(<ExampleItemsPage />);
    expect(screen.getByRole("heading", { name: "Items" })).toBeInTheDocument();
    expect(screen.getByText("items section")).toBeInTheDocument();
  });
});
