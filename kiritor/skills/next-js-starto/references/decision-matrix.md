# Decision matrix

Use this to fill the Stack Decision table. One row per topic, in this order. "Found" comes from the scan; "Recommended" from the rule below; Status per SKILL.md.

| # | Topic | If found | If nothing found (new project) |
|---|---|---|---|
| 1 | Router | Keep. Both routers → ⚠️ "new code in app/" | App Router |
| 2 | UI library | Keep, load its adapter | ❓ ask (options in ui/ui-core.md) |
| 2b | antd + `cacheComponents` | Both on → ⚠️ build fails; recommend `cacheComponents: false` (see adapters/antd.md) | antd chosen → set it off in the plan |
| 3 | Theme (antd) | Central theme file exists → ✅ | ➕ `src/ui/theme.ts` (no question) |
| 4 | UI import policy (antd) | Clear from code/AGENTS.md → ✅ (confirm in one line) | ❓ flexible / strict |
| 5 | Read data on page load | Server Component fetch → ✅ | Server Component + data function |
| 6 | Interactive client data | TanStack/SWR → ✅ | ➕ TanStack Query only if the project has client-side lists, polling, infinite scroll, optimistic UI. Otherwise ⏭️ and say "add later when needed" |
| 7 | `fetch`/axios inside `useEffect` | Any → ⚠️ propose TanStack Query (or Server Component) for new code; list files as migration candidates | - |
| 8 | Mutations | Keep existing pattern if consistent | Server Actions for app-internal forms; API calls via the service layer |
| 9 | HTTP client | One → ✅. Several instances → ❓ pick one | ➕ `src/lib/api/` (fetch wrapper) or keep axios if already a dependency |
| 10 | Backend access / auth model | Detect: Next talks to a separate backend? token in cookie? → describe | ❓ ask: own DB in Next, or separate backend (BFF)? |
| 11 | Session storage | HttpOnly cookie → ✅. localStorage/sessionStorage token → ⚠️ always | HttpOnly cookie |
| 12 | Login flow | Exists → ✅ document. Missing and needed → ➡️ login skill | ➡️ login skill (needs backend spec) |
| 13 | Route protection | `proxy.ts` (Next 16+) / `middleware.ts` (older). Note: proxy is a first gate only; data access must re-check | Same |
| 14 | Forms | Keep library. antd → antd Form | antd project: antd Form. Otherwise react-hook-form |
| 15 | Validation | zod/valibot/yup → keep | ➕ zod (shared client + server schemas) |
| 16 | Client state | Keep. Server data inside a client store → ⚠️ move to TanStack/Server Components | useState/context; add zustand only when state is shared across distant components |
| 17 | Testing + coverage gate | Keep the unit runner found (vitest or jest; never migrate unasked); add thresholds. Both → ❓ main runner. Only Playwright/Cypress → unit runner is missing. No/low tests on existing code → ❓ rollout (references/testing.md) | ❓ runner: vitest (recommended) / jest; ❓ gate 95% / 100%; TDD for logic and bug fixes |
| 18 | Lint/format | Keep | ESLint (from create-next-app) + import boundary rule |
| 19 | TS strict | true → ✅. false → ⚠️ suggest (do not flip it yourself) | strict: true |
| 20 | Env vars | Secret-looking `NEXT_PUBLIC_*` → ⚠️ | Rule: only public values get `NEXT_PUBLIC_` |
| 21 | Starter: API client | see starter-code.md | ➕ |
| 22 | Starter: Query provider | only if row 6 chose TanStack | ➕/⏭️ |
| 23 | Starter: UI provider/theme | per adapter | ➕ |
| 24 | Starter: example feature | Good existing feature → ✅ name it | ➕ `features/_example` |
| 25 | Starter: ESLint boundaries | Existing rule → ✅ | ➕ |
| 26a | Monorepo | Several Next apps → ❓ which app now; run per app | - |
| 26b | Micro-frontend | Signals found → confirm style + role (references/mfe.md); risks (postMessage "*", listener without origin check, child without frame-ancestors, multi-zones without allowedOrigins) are ⚠️ | ⏭️ unless the user says MFE |
| 26 | AI files | Existing CLAUDE.md / copilot-instructions with content → ❓ move content into AGENTS.md? | ➕ |

## Example table

```
Stack Decision: my-app (Next 16.5.1, App Router, npm), mode: existing

| Topic                 | Found                        | Recommended                   | Status |
|-----------------------|------------------------------|-------------------------------|--------|
| UI library            | antd 6.x                     | antd adapter                  | ✅ |
| Theme                 | ConfigProvider, inline token | move tokens to src/ui/theme.ts | ⚠️ |
| UI import policy      | 12 direct / 3 via @/ui       | flexible / strict             | ❓ |
| Interactive data      | useEffect + fetch (4 files)  | TanStack Query                | ⚠️ |
| HTTP client           | axios.create ×2              | one client in src/lib/api     | ❓ |
| Session storage       | token in localStorage        | HttpOnly cookie via BFF       | ⚠️ |
| Login flow            | -                            | login skill                   | ➡️ |
| Validation            | -                            | zod                           | ➕ |
| Testing               | jest                         | jest + Testing Library        | ✅ |
```

Keep it compact: merge rows that are all ✅ and unremarkable into one line "Also kept as is: …" if the table gets longer than ~15 rows.
