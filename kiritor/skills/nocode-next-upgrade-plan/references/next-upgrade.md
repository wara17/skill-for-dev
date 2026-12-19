# Next.js upgrade guide

What to know for each major, with the rule ids the script prints (`[n15-sync-params]`, `[lib-antd-react19]`, ...). The script's table is a starting point: **confirm every step against the official guides** and say in the report which ones you read.

## Sources to read (official)

Read with any tool that can fetch them; if the network refuses a host, say so and rely on the rules. The Next docs are also in the repo as markdown, which is the easiest to fetch.

| What | Where |
|---|---|
| Next upgrade guides | `https://nextjs.org/docs/app/guides/upgrading/version-15` (and `version-14`, `version-16`); markdown source: `https://github.com/vercel/next.js/tree/canary/docs/01-app/02-guides/upgrading` (raw: `https://raw.githubusercontent.com/vercel/next.js/canary/docs/01-app/02-guides/upgrading/version-16.mdx`) |
| Codemods | `https://nextjs.org/docs/app/guides/upgrading/codemods` (same folder in the repo) |
| Next release notes | `https://github.com/vercel/next.js/releases` and the blog posts for each major |
| React 19 | `https://react.dev/blog/2024/04/25/react-19-upgrade-guide`; source `https://github.com/reactjs/react.dev/tree/main/src/content/blog` |
| Library compatibility | the package's `peerDependencies` on npm (`https://registry.npmjs.org/<pkg>/latest`, what `--online` reads) and its CHANGELOG / GitHub releases |
| Node.js release schedule | `https://github.com/nodejs/Release` |

## Order of work

1. **Runtime first**: Node.js in every place it is set (`.nvmrc`, `engines`, Dockerfile, CI, hosting setting). Align them.
2. **One Next major at a time** (14 → 15 → 16), with React and the packages that follow Next (`eslint-config-next`, `@next/*`) in the same step (`lib-next-aligned`).
3. **React 19 together with Next 15** for the App Router (Pages Router may stay on 18 for 15). Update `@types/react` / `@types/react-dom` with it (`lib-types-react`).
4. Libraries that block (no version accepting the target React/Next): replace or upgrade them **before** the step (`--online` shows them as ⛔ / ⬆️).
5. After each step: `tsc --noEmit`, lint, unit tests, `next build`, e2e or a manual pass over the main routes, and compare caching behaviour (what is static vs dynamic in the build output).

## 13 → 14

- Node 18.17+.
- `n14-next-export`: `next export` → `output: 'export'`.
- `n14-next-font`, `lib-next-font`: `@next/font` → `next/font`.
- `n14-og`: `ImageResponse` from `next/og`.
- Server Actions became stable (14): forms using the experimental flag can drop it.

## 14 → 15

- Node 18.18+, React 19 for the App Router, TypeScript 5 recommended.
- **Async request APIs** — `n15-sync-request-api`, `n15-sync-params`: `cookies()`, `headers()`, `draftMode()`, `params`, `searchParams` return Promises. Sync access still works in 15 with warnings and is **removed in 16**, so fix it here. Codemod `next-async-request-api` handles most; check what it marks with `@next-codemod-error`.
- **Caching defaults** (behaviour, not compile errors) — `n15-fetch-cache`, `n15-get-route-cache`: `fetch` and `GET` route handlers are no longer cached by default; the client router cache no longer reuses page segments by default. Decide per route; compare the build output's static/dynamic markers before and after.
- `n15-use-form-state`: `useActionState`.
- `n15-geo-ip`: `request.geo` / `request.ip` removed.
- `n15-ssr-false`: `next/dynamic` with `ssr: false` only in client components.
- Config: `n15-config-external`, `n15-swc-minify`, `n15-edge-experimental`.
- ESLint 9 supported (`lib-eslint`).
- React 19 changes (below) land in this step for App Router apps.

## 15 → 16

- Node 20.9+, TypeScript 5.1+, React 19.2.
- Sync request APIs fail now (`n15-sync-request-api`, `n15-sync-params` still reported when coming from 15).
- `n16-middleware`: `middleware.ts` → `proxy.ts` (export `proxy`; Node.js runtime).
- `n16-next-lint`, `lib-eslint`: `next lint` removed; ESLint CLI with flat config.
- **Turbopack is the default bundler** for dev and build: `n16-webpack-config` — custom webpack config must be ported or the build run with `--webpack`.
- Removed: `n16-runtime-config`, `n16-get-config`, `n16-amp`; `experimental.ppr`/`dynamicIO` → `cacheComponents` (`n16-ppr`).
- Caching APIs: `n16-unstable-cache` (`cacheLife`, `cacheTag` stable), `n16-revalidate-tag` (`revalidateTag(tag, profile)`; `updateTag` for read-your-writes).
- Parallel routes: `n16-parallel-default` (every `@slot` needs `default.js`).
- Images: `n16-images-domains`, `n16-legacy-image`, `n16-image-quality` (`images.qualities` default `[75]`; also changed defaults for cache TTL and local images with query strings — read the guide).

## React 18 → 19

- `r19-render`: `ReactDOM.render`/`hydrate`/`unmountComponentAtNode`/`findDOMNode` removed.
- `r19-prop-types`: `propTypes` and function `defaultProps` ignored; legacy context removed.
- `r19-string-refs`, `r19-element-ref`, `r19-forward-ref` (ref is a prop).
- `r19-test-utils`: `act` from `react`; `lib-test-renderer`, `lib-testing-library` (16+), `lib-enzyme` (no adapter).
- Types: `r19-use-ref-arg`, `r19-jsx-namespace`, `lib-types-react` (codemod `types-react-codemod preset-19`).
- Libraries: `lib-antd-react19` (v5 needs `@ant-design/v5-patch-for-react-19`), `lib-tanstack-query`, `lib-react-query-v3`, `lib-framer-motion`, `lib-styled-components` (v6 for App Router), `lib-antd-nextjs-registry`.

## Other library notes

- `lib-next-auth`: v4 supports Next 13–16 in recent 4.24.x; v5 (Auth.js) is a separate migration.
- `lib-next-i18next`: Pages Router only.
- `lib-next-pwa`: unmaintained; Serwist.
- `lib-typescript`: minimum per major (table).

## Newer majors

For any major after the script's table, read its upgrade guide and the previous major's deprecations; treat everything deprecated in N-1 as likely removed in N.

## How to read the output

- 🔴 removed: build or runtime error on the target. Fix in that step.
- 🟡 behaviour: builds, behaves differently (caching, bundler). Needs a decision and a check.
- ⚪ deprecated: works, removed later. Fix in the step before the removal.
- peerDependencies: ✅ installed accepts the target; ✅? only the latest was checked; ⬆️ upgrade to latest; ⛔ no version accepts it yet — a blocker (replace, wait, or override with care).
