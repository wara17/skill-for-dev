import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";

describe("/example-items error boundary", () => {
  it("shows a safe message and retries", async () => {
    const retry = vi.fn();
    render(<ErrorPage error={new Error("internal detail")} retry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load items.");
    expect(screen.queryByText("internal detail")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
