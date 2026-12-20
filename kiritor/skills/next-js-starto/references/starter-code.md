# Starter code

Templates live in `<skill>/assets/templates/`. They are starting points: adapt imports to the project's alias, folder names, libraries and backend. Never create something that already exists.

Version support (scan: `starter code`): written and tested for Next 16 + React 19. Next 15: adapt (`middleware.ts` instead of `proxy.ts`, no cacheComponents). Below 15 or React 18: do not copy templates; write the rules only and list the templates under "after upgrade". See `version-gates.md`.

## Per item

| Item | Template | Create when | If it already exists |
|---|---|---|---|
| Env parsing | `config/env.ts` | always useful; needs zod | ✅ document path |
| Session helper (DAL) | `lib/auth/session.ts` | auth model needs server-side session checks | ✅ document; keep its real verification logic |
| HTTP client (browser-safe) | `lib/api/http.ts`, `lib/api/errors.ts` | no single client exists | one → ✅ document; several → ❓ pick one, list the others as migration candidates; never delete |
| Server client | `lib/api/server-client.ts` | Next talks to a separate backend | ✅ document; ⚠️ if it caches tokens in module scope |
| Query client + provider | `lib/query/get-query-client.ts`, `lib/query/QueryProvider.tsx` | TanStack chosen | provider already mounted → ✅; mounted twice → ⚠️ |
| UI provider + theme (antd) | `ui/antd/AntdProvider.tsx`, `ui/antd/theme.ts` (+ test) → `src/ui/` | antd chosen and no provider | ✅; inline tokens → ⚠️ propose moving to theme.ts |
| Example feature | `features/_example/**`, `app/example-items/*`, `app/api/example-items/route.ts` | no good existing feature to point at | name the existing feature as reference instead |
| ESLint boundaries | `eslint/boundaries.mjs` | always offer | merge into existing config, do not replace it |
| Test setup | vitest: `testing/vitest.config.mts`, `testing/vitest.setup.ts`; jest: `testing/jest.config.mjs`, `testing/jest.setup.ts` → project root; `testing/test/render.tsx` → `src/test/` | no unit runner yet | runner exists → merge missing pieces (alias, setup, thresholds) into its config |
| Tests for each template | `*.test.ts(x)` next to each template file, `app/layout.test.tsx` | always with the files they test | adapt mocks to the real layout/providers; Jest project → run `scripts/vitest-to-jest.mjs` on them |

## Dependencies the templates need

- zod (`zod`), `server-only`
- TanStack: `@tanstack/react-query` (optional `@tanstack/react-query-devtools`)
- antd: `antd`, `@ant-design/nextjs-registry`
- Tests (dev): see the Install table in `references/testing.md` (vitest set or Jest set)

Install only after the plan is confirmed, with the project's package manager.

## After copying

1. Fix imports and alias. 2. Remove parts the project does not need (for example the server client if there is no separate backend) together with their tests. 3. Run typecheck, lint, `test:coverage` and build. 4. Mention every created file in the report.

The example feature is a reference for AI and humans. Tell the user they may delete it once a real feature follows the same pattern, then update the reference path in AGENTS.md.
