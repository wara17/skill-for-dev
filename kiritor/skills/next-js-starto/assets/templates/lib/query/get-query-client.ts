import { isServer, QueryClient, type DefaultOptions } from "@tanstack/react-query";

/** App-wide defaults. Tests reuse them so they behave like the app. */
export const queryDefaults = {
  // > 0 so data fetched on the server is not refetched immediately on the client.
  queries: { staleTime: 60 * 1000, retry: 1 },
} satisfies DefaultOptions;

function makeQueryClient() {
  return new QueryClient({ defaultOptions: queryDefaults });
}

let browserQueryClient: QueryClient | undefined;

/** Server: new client per request. Browser: one client for the session. */
export function getQueryClient() {
  if (isServer) return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}
