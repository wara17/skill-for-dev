# Clean code

Write these into docs/conventions/clean-code.md. Keep the examples; AI follows examples better than prose. Adjust names to the project's existing style if it differs consistently.

## Rules

1. **TypeScript strict.** No `any`; use `unknown` + zod at boundaries. No non-null `!` unless proven.
2. **Server Components by default.** `"use client"` only on the smallest interactive leaf, never on a whole page or layout without a reason.
3. **Components render, they do not fetch or decide business rules.** Data comes from props (server) or a hook (client). Business rules live in `features/<f>/server` or pure functions.
4. **Small units.** Component > ~150 lines or > ~5 props of config: split. Function does one thing; name says what.
5. **Naming.** Components `PascalCase`, hooks `useXxx`, actions verb-first (`createUser`), booleans `is/has/can`, event props `onXxx`, handlers `handleXxx`. Files match their main export.
6. **No magic values.** Status strings, routes, query keys, limits go to constants or enums near the feature.
7. **Every async UI has loading, empty and error states.** Use `loading.tsx`/`error.tsx` or Suspense + error boundary on server; query states on client.
8. **Errors are handled where they can be acted on.** No empty `catch`. No `console.log` left in code; use the project logger if one exists.
9. **Reuse before create.** Search `components/`, `ui/`, `lib/`, `hooks/` and the feature before writing a new helper.
10. **Imports** follow docs/codebase/STRUCTURE.md directions; use the path alias (`@/…`), not long `../../..`.
11. **Comments explain why, not what.** Delete commented-out code.
12. **Tests** ship with every new or changed file and keep the coverage gate green; see docs/conventions/testing.md. Test behavior, not implementation.

## Examples

```tsx
// ✗ Bad: page is a client component, fetches in useEffect, token in localStorage, no error state
"use client";
export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  useEffect(() => {
    fetch(API_URL + "/users", { headers: { Authorization: localStorage.getItem("token")! } })
      .then((r) => r.json()).then(setUsers);
  }, []);
  return <Table dataSource={users} />;
}

// ✓ Good: server page, data function, typed, suspense, client only where needed
export default function UsersPage() {
  return (
    <Suspense fallback={<UsersSkeleton />}>
      <UsersSection />
    </Suspense>
  );
}
async function UsersSection() {
  const users = await getUsers();          // features/users/server, validated with zod
  if (users.length === 0) return <EmptyState title="No users yet" />;
  return <UserTable users={users} />;      // "use client" inside, only for row actions
}
```

```ts
// ✗ Bad: inline keys, server data copied into a store
useQuery({ queryKey: ["users", page], queryFn: () => axios.get(`/users?page=${page}`) });
useEffect(() => { if (data) store.setUsers(data); }, [data]);

// ✓ Good
export const userKeys = {
  all: ["users"] as const,
  list: (f: UserFilters) => [...userKeys.all, "list", f] as const,
  detail: (id: string) => [...userKeys.all, "detail", id] as const,
};
export const usersQueryOptions = (f: UserFilters) =>
  queryOptions({ queryKey: userKeys.list(f), queryFn: () => fetchUsers(f) });
export const useUsers = (f: UserFilters) => useQuery(usersQueryOptions(f));
```
