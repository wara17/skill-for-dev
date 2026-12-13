import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App, Button } from "antd";
import { describe, expect, it } from "vitest";
import { AntdProvider } from "./AntdProvider";
import { theme } from "./theme";

function Notify() {
  const { message } = App.useApp();
  return <Button onClick={() => message.success("saved")}>Save</Button>;
}

describe("AntdProvider", () => {
  it("renders children with antd context, so App.useApp() works", async () => {
    render(<AntdProvider><Notify /></AntdProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("saved")).toBeInTheDocument();
  });

  it("exports one theme object", () => {
    expect(theme).toEqual(expect.objectContaining({ token: expect.any(Object), components: expect.any(Object) }));
  });
});
