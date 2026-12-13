import { useQueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QueryProvider } from "./QueryProvider";

function Probe() {
  return <p>{useQueryClient() ? "has client" : "none"}</p>;
}

describe("QueryProvider", () => {
  it("provides a QueryClient to children", () => {
    render(<QueryProvider><Probe /></QueryProvider>);
    expect(screen.getByText("has client")).toBeInTheDocument();
  });
});
