# Starter code

Templates live in `<skill>/assets/templates/`. They are starting points: adapt imports to the project's alias, folder names, libraries and backend. Never create something that already exists.

## Per item

| Item | Template | Create when | If it already exists |
|---|---|---|---|
| Env parsing | `config/env.ts` | always useful; needs zod | ✅ document path |
| Session helper (DAL) | `lib/auth/session.ts` | auth model needs server-side session checks | ✅ document; keep its real verification logic |
| HTTP client (browser-safe) | `lib/api/http.ts`, `lib/api/errors.ts` | no single client exists | one → ✅ document; several → ❓ pick one, list the others as migration candidates; never delete |
| Server client | `lib/api/server-client.ts` | Next talks to a separate backend | ✅ document; ⚠️ if it caches tokens in module scope |
| Query client + provider | `lib/query/get-query-client.ts`, `lib/query/QueryProvider.tsx` | TanStack chosen | provider already mounted → ✅; mounted twice → ⚠️ |
| UI provider + theme (antd) | `ui/antd/AntdProvider.tsx`, `ui/antd/theme.ts` | antd chosen and no provider | ✅; inline tokens → ⚠️ propose moving to theme.ts |
| Example feature | `features/_example/**`, `app/example-items/*`, `app/api/example-items/route.ts` | no good existing feature to point at | name the existing feature as reference instead |
| ESLint boundaries | `eslint/boundaries.mjs` | always offer | merge into existing config, do not replace it |

## Dependencies the templates need

- zod (`zod`), `server-only`
- TanStack: `@tanstack/react-query` (optional `@tanstack/react-query-devtools`)
- antd: `antd`, `@ant-design/nextjs-registry`

Install only after the plan is confirmed, with the project's package manager.

## After copying

1. Fix imports and alias. 2. Remove parts the project does not need (for example the server client if there is no separate backend). 3. Run typecheck, lint and build. 4. Mention every created file in the report.

The example feature is a reference for AI and humans. Tell the user they may delete it once a real feature follows the same pattern, then update the reference path in AGENTS.md.
