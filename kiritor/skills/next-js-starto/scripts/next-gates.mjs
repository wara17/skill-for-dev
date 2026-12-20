// Version gates for next-js-starto: which Next.js / React features exist on the repo's versions, so the rules it
// writes fit old and new apps alike. Data reflects the Next.js and React release notes as known when written; the
// SKILL tells Claude to confirm against them (references/version-gates.md). Versions newer than the table keep
// every gate open and need a release-notes check.

// since = first Next version (major.minor) where the feature applies.
export const NEXT_GATES = [
  { id: "app-router", since: "13.4", feature: "App Router stable (before 13.4: Pages Router for production)" },
  { id: "server-actions", since: "14.0", feature: "Server Actions stable (13.4–13.5: experimental flag)" },
  { id: "async-request-apis", since: "15.0", feature: "async params / searchParams / cookies() / headers() (await them)" },
  { id: "fetch-uncached", since: "15.0", feature: "fetch and GET Route Handlers not cached by default (13–14: cached by default)" },
  { id: "next-config-ts", since: "15.0", feature: "next.config.ts" },
  { id: "react19-app", since: "15.0", feature: "App Router runs React 19" },
  { id: "after", since: "15.1", feature: "after() for work after the response" },
  { id: "proxy", since: "16.0", feature: "proxy.ts replaces middleware.ts" },
  { id: "cache-components", since: "16.0", feature: "cacheComponents / \"use cache\"" },
  { id: "turbopack-default", since: "16.0", feature: "Turbopack default for dev and build" },
  { id: "no-next-lint", since: "16.0", feature: "`next lint` removed: run ESLint directly" },
];

// since = first React major.
export const REACT_GATES = [
  { id: "react-actions", since: "19.0", feature: "useActionState, useOptimistic, form actions, use()" },
  { id: "ref-prop", since: "19.0", feature: "ref as a prop (no forwardRef needed)" },
  { id: "use-form-state", since: "18.0", until: "19.0", feature: "useFormState from react-dom (renamed useActionState in 19)" },
];

export function nextEra(cmp, next) {
  if (!next) return "unknown";
  if (cmp(next, "13.4") < 0) return "Pages Router era (≤ 13.3)";
  if (cmp(next, "15.0") < 0) return "early App Router (13.4–14: fetch cached by default, sync params)";
  if (cmp(next, "16.0") < 0) return "Next 15 (async request APIs, React 19)";
  return "Next 16+ (proxy.ts, cacheComponents, Turbopack)";
}

// Starter code in assets/templates/ is written and tested for Next 16 + React 19.
export function starterSupport(cmp, next, react) {
  if (!next) return "unknown: ask the Next version first";
  if (cmp(next, "16.0") >= 0 && react && cmp(react, "19.0") >= 0) return "yes (tested on 16)";
  if (cmp(next, "15.0") >= 0) return "adapt: written for 16; check proxy/middleware and cacheComponents parts";
  return "no: rules only (templates need Next 15+ and React 19)";
}
