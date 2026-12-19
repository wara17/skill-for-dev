// Upgrade knowledge for nocode-next-upgrade-plan: Next.js major → runtime and React requirements, library rules,
// code / config / package rules. Data reflects the official upgrade guides as known when written; the SKILL tells
// Claude to confirm against them (references/next-upgrade.md lists them). Majors newer than the table use its last entry.

// node = minimum Node.js; react = React the App Router needs; ts = minimum TypeScript (when known).
export const NEXT = {
  13: { node: "16.14", react: "18.2", ts: "4.5" },
  14: { node: "18.17", react: "18.2", ts: "4.5" },
  15: { node: "18.18", react: "19.0", reactPages: "18.2", ts: "5.0" },
  16: { node: "20.9", react: "19.2", ts: "5.1" },
};

// Library rules: id, match (package name), check(ctx) → message or null.
// ctx = { from, to (Next majors), reactFrom, reactTo (majors), version (declared range), cmp, has(name), appRouter }.
export const LIB_RULES = [
  { id: "lib-next-font", match: /^@next\/font$/, check: (c) => (c.to >= 14 ? "`@next/font` was removed in Next 14: use the built-in `next/font` (codemod `built-in-next-font`)." : null) },
  { id: "lib-next-aligned", match: /^(eslint-config-next|@next\/(bundle-analyzer|mdx|third-parties|env|eslint-plugin-next|swc-\S+))$/, check: (c) => `Keep \`${c.name}\` on the same version as \`next\` (${c.to}.x).` },
  { id: "lib-types-react", match: /^@types\/react(-dom)?$/, check: (c) => (c.reactTo >= 19 && c.reactFrom < 19 ? `\`${c.name}\` must move to ^19 with React 19 (types changed: \`useRef\` needs an argument, \`ReactElement\` props default to \`unknown\`, global \`JSX\` namespace removed). Codemod: \`npx types-react-codemod@latest preset-19 ./src\`.` : null) },
  { id: "lib-testing-library", match: /^@testing-library\/react$/, check: (c) => (c.reactTo >= 19 && c.major(c.version) < 16 ? "React 19 needs `@testing-library/react` 16+, which also needs `@testing-library/dom` installed as its own dependency." : null) },
  { id: "lib-test-renderer", match: /^react-test-renderer$/, check: (c) => (c.reactTo >= 19 ? "`react-test-renderer` is deprecated in React 19 and `react-test-renderer/shallow` is removed: move to Testing Library." : null) },
  { id: "lib-enzyme", match: /^enzyme(-adapter-react-\d+)?$|^@cfaester\/enzyme-adapter-react-18$/, check: (c) => (c.reactFrom >= 18 || c.reactTo >= 18 ? "Enzyme has no adapter for React 18/19: migrate those tests to Testing Library before the upgrade." : null) },
  { id: "lib-antd-react19", match: /^antd$/, check: (c) => {
    if (c.reactTo >= 19 && c.major(c.version) === 5 && !c.has("@ant-design/v5-patch-for-react-19")) return "antd v5 on React 19 needs `@ant-design/v5-patch-for-react-19` imported once at the app entry (or antd v6, which supports React 19 natively). Without it `message`/`Modal.confirm`/waves break.";
    if (c.reactTo >= 19 && c.major(c.version) < 5) return "antd v4 does not support React 19: upgrade to antd v5 (with the React 19 patch) or v6 first.";
    return null;
  } },
  { id: "lib-antd-nextjs-registry", match: /^@ant-design\/cssinjs$/, check: (c) => (c.appRouter ? "With the App Router prefer `@ant-design/nextjs-registry` over a hand-written cssinjs registry." : null) },
  { id: "lib-next-auth", match: /^next-auth$/, check: (c) => (c.major(c.version) === 4 && c.to >= 15 ? "next-auth v4: check the installed 4.24.x lists Next " + c.to + " in its peerDependencies (run with --online). Auth.js v5 (`next-auth@5`) changes config (`auth.ts`, `auth()` helper) — a separate migration." : null) },
  { id: "lib-next-i18next", match: /^next-i18next$/, check: (c) => (c.appRouter ? "next-i18next works with the Pages Router only; App Router pages need `next-intl` or i18next with `react-i18next` directly." : null) },
  { id: "lib-react-query-v3", match: /^react-query$/, check: () => "`react-query` v3 is unmaintained and does not support React 18 concurrent features/React 19: migrate to `@tanstack/react-query` v5 (codemod available)." },
  { id: "lib-tanstack-query", match: /^@tanstack\/react-query$/, check: (c) => (c.reactTo >= 19 && c.major(c.version) < 5 ? "Use @tanstack/react-query v5 with React 19." : null) },
  { id: "lib-framer-motion", match: /^framer-motion$/, check: (c) => (c.reactTo >= 19 && c.major(c.version) < 11 ? "framer-motion 11+ (or `motion` 12) is needed for React 19." : null) },
  { id: "lib-styled-components", match: /^styled-components$/, check: (c) => (c.appRouter && c.major(c.version) < 6 ? "styled-components v6 is needed for App Router SSR (with a style registry using `useServerInsertedHTML`)." : null) },
  { id: "lib-next-pwa", match: /^next-pwa$/, check: () => "`next-pwa` is unmaintained and breaks on recent Next: use `@ducanh2912/next-pwa` / Serwist (`@serwist/next`) or the built-in manifest + a custom service worker." },
  { id: "lib-eslint", match: /^eslint$/, check: (c) => (c.to >= 16 ? "Next 16 removed `next lint`: run ESLint directly (flat config `eslint.config.mjs` with `eslint-config-next`); codemod `next-lint-to-eslint-cli`." : c.to >= 15 && c.major(c.version) < 9 ? "Next 15 supports ESLint 9 (flat config); ESLint 8 still works but is end-of-life." : null) },
  { id: "lib-typescript", match: /^typescript$/, check: (c) => (c.needTs && c.version && c.lt(c.version, c.needTs) ? `Next ${c.to} needs TypeScript ${c.needTs}+.` : null) },
];

// Code / config / package rules. files: code (app and src sources), config (next.config.*), package (package.json),
// tree (a test on the list of files). at: Next major (or React major when react is true). kind: removed | deprecated | behaviour.
// appOnly: only files inside the App Router directory; entryOnly / routeOnly: page-like files / route handlers;
// serverOnly: files without 'use client'; unless: skip files whose text matches; alsoUntil: still applies when the
// current major is below it (sync request APIs warn in 15 and break in 16).
export const CODE_RULES = [
  // ---- Next 14 ----
  { id: "n14-next-export", at: 14, kind: "removed", files: "package", re: /"[^"]*":\s*"[^"]*\bnext export\b/, title: "`next export` command removed", fix: "Set `output: 'export'` in next.config and run `next build`." },
  { id: "n14-next-font", at: 14, kind: "removed", files: "code", re: /from\s+["']@next\/font/, title: "`@next/font` imports", fix: "Import from `next/font/google` / `next/font/local` (codemod `built-in-next-font`)." },
  { id: "n14-og", at: 14, kind: "deprecated", files: "code", re: /import\s*\{[^}]*\bImageResponse\b[^}]*\}\s*from\s*["']next\/server["']/, title: "`ImageResponse` from `next/server`", fix: "Import it from `next/og` (codemod `next-og-import`)." },
  // ---- Next 15 ----
  { id: "n15-sync-request-api", at: 15, alsoUntil: 16, kind: "removed", files: "code", re: /\b(cookies|headers|draftMode)\(\)\s*\.\w+/, title: "Request APIs used synchronously (`cookies().get(...)`)", fix: "`const c = await cookies()` (async since 15; sync access warns in 15 and is gone in 16). Codemod `next-async-request-api`." },
  { id: "n15-sync-params", at: 15, alsoUntil: 16, kind: "removed", files: "code", appOnly: true, entryOnly: true, re: /\b(params|searchParams)\.\w+|\{\s*params\s*:\s*\{|\{\s*searchParams\s*:\s*\{/, unless: /await\s+(props\.)?(params|searchParams)|\buse\(\s*(props\.)?(params|searchParams)\s*\)/, title: "`params` / `searchParams` read without `await` in pages, layouts, routes or metadata", fix: "Type them as `Promise<...>` and `const { id } = await params` (or `use(params)` in client components). Codemod `next-async-request-api`." },
  { id: "n15-fetch-cache", at: 15, kind: "behaviour", files: "code", appOnly: true, re: /\bfetch\(/, unless: /cache\s*:|next\s*:\s*\{\s*revalidate|export\s+const\s+(revalidate|dynamic|fetchCache)\b|["']use cache["']/, title: "`fetch` is no longer cached by default", fix: "Data that should be cached needs `cache: 'force-cache'` / `next: { revalidate: N }` (or `'use cache'` in 16); otherwise it now runs on every request." },
  { id: "n15-get-route-cache", at: 15, kind: "behaviour", files: "code", appOnly: true, routeOnly: true, re: /export\s+(async\s+)?function\s+GET\b|export\s+const\s+GET\s*=/, unless: /export\s+const\s+(dynamic|revalidate)\b/, title: "`GET` route handlers are no longer cached by default", fix: "Add `export const dynamic = 'force-static'` (or `revalidate`) where the response should be static." },
  { id: "n15-use-form-state", at: 15, kind: "deprecated", files: "code", re: /\buseFormState\b/, title: "`useFormState` (react-dom) → `useActionState` (react)", fix: "`import { useActionState } from 'react'`; same arguments, plus a pending flag." },
  { id: "n15-geo-ip", at: 15, kind: "removed", files: "code", re: /\b(req|request)\.(geo|ip)\b/, title: "`NextRequest.geo` / `.ip` removed", fix: "Use `geolocation(request)` / `ipAddress(request)` from `@vercel/functions` (Vercel) or read the host's headers." },
  { id: "n15-ssr-false", at: 15, kind: "removed", files: "code", serverOnly: true, re: /\bdynamic\([\s\S]{0,300}?\bssr\s*:\s*false/, title: "`next/dynamic` with `ssr: false` in a Server Component", fix: "Move the `dynamic(...)` call into a `'use client'` component." },
  { id: "n15-edge-experimental", at: 15, kind: "removed", files: "code", re: /runtime\s*=\s*["']experimental-edge["']/, title: "`runtime = 'experimental-edge'`", fix: "Use `'edge'`." },
  { id: "n15-config-external", at: 15, kind: "removed", files: "config", re: /serverComponentsExternalPackages|bundlePagesExternals/, title: "Renamed config: `experimental.serverComponentsExternalPackages` / `bundlePagesExternals`", fix: "Use top-level `serverExternalPackages` / `bundlePagesRouterDependencies`." },
  { id: "n15-swc-minify", at: 15, kind: "removed", files: "config", re: /\bswcMinify\b/, title: "`swcMinify` option removed (always on)", fix: "Delete it." },
  // ---- Next 16 ----
  { id: "n16-middleware", at: 16, kind: "deprecated", files: "tree", re: /^(src\/)?middleware\.[jt]s$/, title: "`middleware.ts` renamed to `proxy.ts`", fix: "Rename the file and the export to `proxy` (codemod `middleware-to-proxy`); `proxy` runs on the Node.js runtime — keep `middleware` only if you need the Edge runtime." },
  { id: "n16-next-lint", at: 16, kind: "removed", files: "package", re: /"[^"]*":\s*"[^"]*\bnext lint\b/, title: "`next lint` command removed", fix: "Use `eslint .` with a flat config (codemod `next-lint-to-eslint-cli`)." },
  { id: "n16-runtime-config", at: 16, kind: "removed", files: "config", re: /\b(serverRuntimeConfig|publicRuntimeConfig)\b/, title: "`serverRuntimeConfig` / `publicRuntimeConfig` removed", fix: "Read `process.env` (server) and `NEXT_PUBLIC_*` variables (client)." },
  { id: "n16-get-config", at: 16, kind: "removed", files: "code", re: /from\s+["']next\/config["']/, title: "`next/config` (`getConfig`) removed", fix: "Use environment variables." },
  { id: "n16-amp", at: 16, kind: "removed", files: "code", re: /\buseAmp\b|from\s+["']next\/amp["']|amp\s*:\s*(true|["']hybrid["'])/, title: "AMP support removed", fix: "Remove AMP pages/config." },
  { id: "n16-ppr", at: 16, kind: "removed", files: "config", re: /\b(ppr|dynamicIO)\s*:/, title: "`experimental.ppr` / `dynamicIO` replaced by `cacheComponents`", fix: "Use `cacheComponents: true` and remove `export const experimental_ppr` from routes (codemod `remove-experimental-ppr`)." },
  { id: "n16-unstable-cache", at: 16, kind: "deprecated", files: "code", re: /\bunstable_(cacheLife|cacheTag)\b/, title: "`unstable_cacheLife` / `unstable_cacheTag` are stable", fix: "Import `cacheLife` / `cacheTag` (codemod `remove-unstable-prefix`)." },
  { id: "n16-revalidate-tag", at: 16, kind: "deprecated", files: "code", re: /\brevalidateTag\(\s*[^,()]+\)/, title: "`revalidateTag(tag)` without a cache profile", fix: "Pass a profile: `revalidateTag(tag, 'max')`, or use `updateTag(tag)` in Server Actions for read-your-writes." },
  { id: "n16-webpack-config", at: 16, kind: "behaviour", files: "config", re: /\bwebpack\s*(:|\()/, title: "Custom `webpack` config while Turbopack is the default bundler", fix: "Port the config to Turbopack (`turbopack` options, loaders) or build with `next build --webpack` until it is ported." },
  { id: "n16-images-domains", at: 16, kind: "deprecated", files: "config", re: /\bdomains\s*:\s*\[/, title: "`images.domains` deprecated", fix: "Use `images.remotePatterns` with protocol, hostname and pathname." },
  { id: "n16-legacy-image", at: 16, kind: "deprecated", files: "code", re: /from\s+["']next\/legacy\/image["']/, title: "`next/legacy/image` deprecated", fix: "Use `next/image`." },
  { id: "n16-image-quality", at: 16, kind: "behaviour", files: "code", re: /<Image\b[^>]*\bquality=\{?\s*["']?(?!75\b)\d+/, title: "`next/image` only allows `images.qualities` (default `[75]`)", fix: "Add the qualities you use to `images.qualities` in next.config, or they are coerced to the nearest allowed value." },
  { id: "n16-parallel-default", at: 16, kind: "removed", files: "tree", slotCheck: true, re: /\/@[\w-]+\//, title: "Parallel route slots without `default.js`", fix: "Add `default.tsx` to each `@slot` (return `null` or `notFound()`); builds fail without it." },
  // ---- React 19 (at = React major) ----
  { id: "r19-render", react: true, at: 19, kind: "removed", files: "code", re: /\bReactDOM\.(render|hydrate)\(|\b(unmountComponentAtNode|findDOMNode)\(/, title: "`ReactDOM.render` / `hydrate` / `unmountComponentAtNode` / `findDOMNode` removed", fix: "Use `createRoot` / `hydrateRoot` / `root.unmount()`; refs instead of `findDOMNode`." },
  { id: "r19-prop-types", react: true, at: 19, kind: "removed", files: "code", re: /\.(propTypes|defaultProps|contextTypes|childContextTypes)\s*=/, title: "`propTypes` / `defaultProps` (function components) / legacy context ignored or removed", fix: "TypeScript types and default parameter values; `createContext` for context. Codemod `npx codemod@latest react/19/migration-recipe`." },
  { id: "r19-string-refs", react: true, at: 19, kind: "removed", files: "code", re: /\bref=["'][\w-]+["']/, title: "String refs removed", fix: "Use `useRef` / callback refs." },
  { id: "r19-test-utils", react: true, at: 19, kind: "removed", files: "code", re: /from\s+["']react-dom\/test-utils["']/, title: "`react-dom/test-utils` removed (`act` moved)", fix: "`import { act } from 'react'`." },
  { id: "r19-use-ref-arg", react: true, at: 19, kind: "removed", files: "code", re: /\buseRef(<[^>]*>)?\(\s*\)/, title: "`useRef()` without an argument (TypeScript error with React 19 types)", fix: "`useRef<T>(null)` / `useRef<T | undefined>(undefined)`." },
  { id: "r19-jsx-namespace", react: true, at: 19, kind: "removed", files: "code", re: /(?<![\w.])JSX\.(Element|IntrinsicElements)\b/, title: "Global `JSX` namespace removed from the types", fix: "Use `React.JSX.Element` (or `import type { JSX } from 'react'`)." },
  { id: "r19-element-ref", react: true, at: 19, kind: "deprecated", files: "code", re: /\b(children|element|child)\.ref\b/, title: "`element.ref` deprecated (ref is a regular prop)", fix: "Read `element.props.ref`." },
  { id: "r19-forward-ref", react: true, at: 19, kind: "deprecated", files: "code", re: /\bforwardRef\s*[(<]/, title: "`forwardRef` no longer needed", fix: "Accept `ref` as a prop in function components (still works; deprecation planned)." },
];

// Official codemods per target major (run yourself on a clean branch).
export const CODEMODS = {
  14: ["npx @next/codemod@latest built-in-next-font .", "npx @next/codemod@latest next-og-import ."],
  15: ["npx @next/codemod@canary upgrade 15", "npx @next/codemod@latest next-async-request-api .", "npx codemod@latest react/19/migration-recipe", "npx types-react-codemod@latest preset-19 ./src"],
  16: ["npx @next/codemod@canary upgrade latest", "npx @next/codemod@latest middleware-to-proxy .", "npx @next/codemod@latest next-lint-to-eslint-cli .", "npx @next/codemod@latest remove-experimental-ppr .", "npx @next/codemod@latest remove-unstable-prefix ."],
};

export function lookupNext(major) {
  if (NEXT[major]) return NEXT[major];
  const keys = Object.keys(NEXT).map(Number).filter((k) => k <= major);
  return keys.length ? NEXT[Math.max(...keys)] : null;
}
