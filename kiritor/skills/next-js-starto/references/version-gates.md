# Version gates (Next.js and React)

The same skill serves old and new apps. The scan reads the **installed** version from the lockfile (the declared range is the fallback) and marks each gate open (✅), closed (⛔) or unknown (❔). The data is in `scripts/next-gates.mjs`. Minimum Node and React per major come from `scripts/next-rules.mjs`, and the lockfile reader from `scripts/next-upgrade.mjs` (with `scripts/versions.mjs`). These three are shared copies from nocode-next-upgrade-plan, kept identical by a test. Confirm the gates you rely on against:
- Next.js upgrade guides: https://nextjs.org/docs/app/guides/upgrading
- React 19 upgrade guide: https://react.dev/blog/2024/04/25/react-19-upgrade-guide
- Installed docs, when present: `node_modules/next/dist/docs/`

## Next.js gates

| Next | Opens | Rule effect |
|---|---|---|
| 13.4 | App Router stable | Below 13.4: Pages Router rules only; data-fetching rules for App Router are `TODO: Pages Router` |
| 14.0 | Server Actions stable | 13.4–13.5: Server Actions only with the experimental flag. Prefer Route Handlers unless the app already enabled it |
| 15.0 | async `params`, `searchParams`, `cookies()`, `headers()`, `draftMode()` | 15+: `await` them in examples and rules. 13–14: they are sync; do not write `await params` |
| 15.0 | `fetch` and GET Route Handlers uncached by default | 13–14: `fetch` is cached by default, so rules must say "pass `cache: 'no-store'` or `next: { revalidate }` explicitly". 15+: say "opt in to caching" |
| 15.0 | `next.config.ts` | Below 15: `next.config.js`/`.mjs` |
| 15.0 | App Router on React 19 | 13–14: React 18 rules (below) |
| 15.1 | `after()` | Logging and analytics after the response |
| 16.0 | `proxy.ts` replaces `middleware.ts` | Below 16: `middleware.ts`. Never rename a file without being asked; note it |
| 16.0 | `cacheComponents` / `"use cache"` | Only when enabled in next.config; antd + cacheComponents breaks the build (see adapters/antd.md) |
| 16.0 | Turbopack default for dev and build | Custom webpack config needs a check |
| 16.0 | `next lint` removed | lint script runs ESLint directly |

## React gates

| React | Rule effect |
|---|---|
| 19 | Forms: `useActionState`, `useOptimistic`, `<form action>`; `ref` as a prop; `use()` |
| 18 | `useFormState` (from `react-dom`) instead of `useActionState`; `forwardRef` for refs; no `use()` for promises in client components |

## Eras (the scan names one)

| Era | Write rules like |
|---|---|
| Pages Router (≤ 13.3) | `getServerSideProps` / `getStaticProps` or client fetching through the service layer, API routes in `pages/api`, `middleware.ts`. Generic structure, UI, clean code, security and testing apply as written |
| Early App Router (13.4–14) | App Router rules with sync params, explicit `cache: 'no-store'` / `revalidate` on fetch, React 18 form hooks, Server Actions only on 14 (or 13 with the flag) |
| Next 15 | Async request APIs, uncached fetch by default, React 19, `middleware.ts` |
| Next 16+ | Everything in the references as written: `proxy.ts`, optional `cacheComponents` |

## Unknown, old and new versions

- **Unknown** (❔, for example `"next": "latest"` without a lockfile, or a workspace alias): ask which version the app runs, then pick the era. Never fall back to the newest rules silently.
- **Newer than the table** (17+): every gate is open. Read the newer upgrade guide, and add what changed as TODO rows in `stack-decisions.md`.
- **Starter code:** templates are written and tested for Next 16 + React 19. On 15, adapt them (middleware instead of proxy, no cacheComponents). Below 15, write rules only and list the templates as "after upgrade".
- Every version-gated rule in the written docs names its version, for example "await params (Next 15+)", so `refresh` knows what to revisit after an upgrade.
