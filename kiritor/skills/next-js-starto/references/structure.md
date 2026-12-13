# Structure

Existing project: document the real structure. Do not move or rename code. List inconsistencies and ask which one new code follows.

New App Router project: propose this, wait for confirmation, create folders only when they get content.

```
src/
  app/                        routes only: page, layout, loading, error, not-found, route
    (group)/<route>/_components/   used by this route only
    api/<name>/route.ts       Route Handlers (BFF endpoints for the browser, webhooks)
  features/<name>/            one business domain
    components/               UI of this feature
    hooks/                    client hooks (TanStack queries/mutations)
    server/                   server-only: data access, calls to backend ("server-only")
    actions.ts                Server Actions of this feature ("use server")
    schemas.ts                zod schemas and inferred types
    queries.ts                query key factory + queryOptions (if TanStack)
    types.ts                  types not derived from schemas
    index.ts                  public exports of the feature (optional)
  components/                 shared components used by 2+ features
  ui/                         UI library entry: theme, providers, wrappers
  lib/
    api/                      HTTP client, ApiError, server client
    query/                    QueryClient + provider (if TanStack)
    utils/                    pure helpers
  hooks/                      shared client hooks
  types/                      shared types
  config/                     env parsing (env.ts), constants
  test/                       test helpers only (excluded from coverage)
public/                       static assets
```

## Placement table (write this into STRUCTURE.md with real paths)

| Creating | Goes to | Naming | Example |
|---|---|---|---|
| Page / route | `app/<route>/page.tsx` | kebab-case folder | `app/users/page.tsx` |
| Component used by one route | `app/<route>/_components/` | PascalCase.tsx | `app/users/_components/UsersFilter.tsx` |
| Feature component | `features/<f>/components/` | PascalCase.tsx | `features/users/components/UserTable.tsx` |
| Shared component (2+ features) | `components/` | PascalCase.tsx | `components/PageHeader.tsx` |
| UI wrapper / theme | `ui/` | PascalCase.tsx / theme.ts | `ui/theme.ts` |
| Server data access | `features/<f>/server/` | camelCase.ts, `import "server-only"` | `features/users/server/users.ts` |
| Server Action | `features/<f>/actions.ts` | verbNoun | `deleteUser` |
| Client query/mutation hook | `features/<f>/hooks/` | useXxx.ts | `useUsers.ts`, `useDeleteUser.ts` |
| Query keys / options | `features/<f>/queries.ts` | `userKeys`, `usersQueryOptions` | |
| Schema + type | `features/<f>/schemas.ts` | `UserSchema`, `type User` | |
| Route Handler | `app/api/<name>/route.ts` | | `app/api/auth/login/route.ts` |
| Shared hook | `hooks/` | useXxx.ts | `hooks/useDebounce.ts` |
| Utility | `lib/utils/` | camelCase.ts | `lib/utils/formatDate.ts` |
| Env access | `config/env.ts` | | |
| Test | next to file | `*.test.ts(x)` | `UserTable.test.tsx` |
| Test helper | `test/` | camelCase / render.tsx | `test/render.tsx` |
| Asset | `public/` | kebab-case | `public/logo.svg` |

## Move rules

- Route-only → feature: when a second route needs it.
- Feature → shared `components/`: when a second feature needs it, and it has no feature business logic.
- Never import from another feature's internals; import its `index.ts` or move the code to shared.

## Import directions

```
app  → features, components, ui, lib, hooks, types, config
features → components, ui, lib, hooks, types, config  (not other features' internals)
components → ui, lib, hooks, types
ui → lib, types
lib → types, config
client components ✗→ features/*/server, lib/api/server*   (enforced by "server-only")
```
