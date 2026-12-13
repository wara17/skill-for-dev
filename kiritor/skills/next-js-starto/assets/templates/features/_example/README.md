# _example feature (reference pattern)

Copy this shape for new features, then delete this folder once a real feature follows it
and update the reference path in AGENTS.md.

| File | Side | Role |
|---|---|---|
| schemas.ts | both | zod schemas + types (single source) |
| server/items.ts | server | data access via serverApi, `import "server-only"` |
| actions.ts | server | Server Action: authn → validate → authz → data fn → revalidate → small result |
| queries.ts | client | query key factory + queryOptions |
| hooks/*.ts | client | TanStack hooks used by components |
| components/*.tsx | both | render only |
| app/example-items/page.tsx | server | page: Suspense + server data |
| app/api/example-items/route.ts | server | BFF endpoint for the client search |

UI uses plain elements on purpose; replace with the project's UI library.
