/** @vitest-environment node */
// Root layout renders <html>, so render it to a string instead of into jsdom.
// Adapt the provider mocks to the providers this project's layout actually uses.
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/ui/AntdProvider", () => ({ AntdProvider: ({ children }: { children: ReactNode }) => <div data-provider="antd">{children}</div> }));
vi.mock("@/lib/query/QueryProvider", () => ({ QueryProvider: ({ children }: { children: ReactNode }) => <div data-provider="query">{children}</div> }));

import RootLayout from "./layout";

describe("RootLayout", () => {
  it("wraps every page in the app providers", () => {
    const html = renderToStaticMarkup(<RootLayout><p>page</p></RootLayout>);
    expect(html).toMatch(/^<html lang="en">/);
    expect(html).toContain('<div data-provider="antd"><div data-provider="query"><p>page</p></div></div>');
  });
});
