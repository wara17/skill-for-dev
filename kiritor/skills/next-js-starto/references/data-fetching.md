# Data fetching and mutations

Before writing this file for a project, check the installed Next version's docs in `node_modules/next/dist/docs/` (getting-started/fetching-data, mutating-data, caching; guides/data-security). Caching rules differ by version and by `cacheComponents` in next.config. Write what the installed version does.

Written for Next 15+ with React 19. For older apps, apply `version-gates.md` while copying: 13–14 have sync `params` and cached-by-default `fetch` (write the cache option explicitly) and use React 18 form hooks; Server Actions need 14 (or 13.4+ with the experimental flag); below 13.4 use the Pages Router notes there.

## Decision table (copy into docs/conventions/data-fetching.md, drop rows the project does not use)

| Situation | Use | Not |
|---|---|---|
| Data needed to render the page | Server Component calls a server data function (`features/<f>/server/*`) | `useEffect` + fetch |
| Same data in several server components of one request | Wrap the data function in `React.cache` | Prop-drilling or fetching twice |
| User-specific or request-time data (cookies, headers, searchParams) | Read in a component wrapped in `<Suspense>` (required with cacheComponents) | Reading cookies inside a `"use cache"` function |
| Data that can be cached | `"use cache"` + `cacheLife` (cacheComponents on) or `fetch` cache options / `unstable_cache` (off), with tags | Caching user-specific data in a shared cache |
| Client data that changes while the user is on the page: search-as-you-type, pagination without navigation, polling, infinite scroll, optimistic UI | TanStack Query hook in `features/<f>/hooks/` | `useEffect` + `useState` loading flags |
| Initial list rendered on server, then interactive on client | Server Component fetches, passes data as `initialData`, or prefetch + `HydrationBoundary` | Fetching the same list again on mount |
| Form submit / mutation inside this app | Server Action in `features/<f>/actions.ts`, then `revalidatePath`/`revalidateTag`/`updateTag` or `invalidateQueries` | Calling the backend from a client component with a token |
| Endpoint called by the browser, third parties, webhooks, file uploads, or when the browser must not see the backend | Route Handler `app/api/**/route.ts` (BFF) | Exposing backend URLs and tokens to the browser |
| Server Component needs data from own Route Handler | Call the server data function directly | `fetch('/api/...')` from a Server Component |

## Layers

```
Component (server)  → server data function (features/<f>/server) → lib/api/server-client → backend/DB
Component (client)  → hook (TanStack) → service fn (lib/api/http, same-origin /api or Server Action) → Route Handler → server-client → backend
Form (client)       → Server Action (validate + authorize) → server data function → backend/DB
```

- Components never call `fetch`/axios directly. They call a hook (client) or a data function (server).
- One HTTP client per side: `lib/api/http.ts` (browser-safe) and `lib/api/server-client.ts` (`import "server-only"`).
- Validate every response from outside the app with a zod schema before use. Types come from `z.infer`.
- Errors: throw `ApiError { status, code, message }` from the client layer. UI maps it to a message. Never show raw backend errors or stack traces.

## TanStack Query rules (only if the project uses it)

- One `QueryClient` per browser session, created in `lib/query/` with the `isServer` pattern; provider mounted once in the root layout.
- Query keys from a factory per feature: `userKeys.all`, `userKeys.list(filters)`, `userKeys.detail(id)`. No inline string arrays.
- Prefer `queryOptions()` objects in `queries.ts`; hooks wrap them.
- Default `staleTime` > 0 (for example 60s) to avoid refetch right after SSR.
- Mutations: `useMutation` → on success `invalidateQueries({ queryKey: userKeys.all })`. Optimistic updates only with rollback in `onError`.
- Server data stays in TanStack; do not copy it into zustand/redux/context.

## Server Actions rules

- A Server Action is a public HTTP endpoint. Every action: 1) authenticate, 2) authorize for this resource, 3) validate input with zod (`safeParse`), 4) call the data function, 5) return a small typed result `{ ok: true, data } | { ok: false, error }`. Never return raw DB/backend objects.
- Keep actions thin; business logic lives in `features/<f>/server`.
- Use `useActionState` for forms that show pending/error state.

## Example (users list + delete), shape only

```ts
// features/users/schemas.ts
export const UserSchema = z.object({ id: z.string(), name: z.string(), email: z.email() });
export type User = z.infer<typeof UserSchema>;

// features/users/server/users.ts
import "server-only";
export const getUsers = cache(async (q?: string) =>
  serverApi.get(`/users?q=${encodeURIComponent(q ?? "")}`, z.array(UserSchema)));

// features/users/actions.ts
"use server";
export async function deleteUser(input: unknown) {
  const session = await requireSession();                 // 1 authn
  const { id } = DeleteUserSchema.parse(input);           // 3 validate
  await assertCanDeleteUser(session, id);                 // 2 authz
  await removeUser(id);                                   // 4 data fn
  revalidatePath("/users");
  return { ok: true } as const;                           // 5 small result
}

// app/users/page.tsx (server)
export default function Page({ searchParams }) {
  return <Suspense fallback={<UsersSkeleton />}><UsersTable searchParams={searchParams} /></Suspense>;
}
```
