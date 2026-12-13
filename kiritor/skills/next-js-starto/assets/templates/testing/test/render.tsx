// Shared test helpers. Excluded from coverage (src/test/**).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, type RenderOptions } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { queryDefaults } from "@/lib/query/get-query-client";

export function makeTestQueryClient() {
  // Same defaults as the app, but no retries so failures show up at once.
  return new QueryClient({
    defaultOptions: { queries: { ...queryDefaults.queries, retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
}

export function withQueryClient(client = makeTestQueryClient()) {
  const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, Wrapper };
}

export function renderWithQuery(ui: ReactElement, options?: RenderOptions) {
  const { client, Wrapper } = withQueryClient();
  return { client, ...render(ui, { wrapper: Wrapper, ...options }) };
}

export function renderHookWithQuery<T>(hook: () => T) {
  const { client, Wrapper } = withQueryClient();
  return { client, ...renderHook(hook, { wrapper: Wrapper }) };
}

/** Response helper for mocking fetch. */
export const jsonResponse = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
