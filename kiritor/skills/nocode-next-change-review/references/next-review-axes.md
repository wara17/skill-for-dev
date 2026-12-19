# Next.js review axes, regression checks and checklist

## Axes: better or worse than before

Score each as ดีขึ้น / เท่าเดิม / แย่ลง / ไม่เกี่ยว. Anything but เท่าเดิม needs `path:line` evidence.

| Axis | Worse when | Better when |
|---|---|---|
| Correctness | A state that worked (loading, empty, error, not found) now breaks; wrong redirect; stale data shown | Bug fixed and a test proves it |
| Compatibility | Page or route handler removed/moved; response shape or status changed; props of a shared component changed without updating users; search param renamed | Additive; old links and callers keep working |
| Server / client boundary | `'use client'` pushed up a tree; secrets or server modules reachable from client code; server action exported non-async | Smaller client islands, `server-only` guards added |
| Data and cache | Page turned dynamic by accident; `no-store` everywhere; missing `revalidatePath`/`revalidateTag` after a mutation; query key changed without updating invalidation | Correct revalidation, fewer duplicate fetches |
| Security | Server action or route handler without auth or input validation; cookie flags weakened; tokens in client storage; open redirect; PII in logs | Validation and auth added, cookie HttpOnly/Secure/SameSite |
| Performance | Heavy library imported in a client component; images without `next/image` sizes; waterfalls (sequential awaits that could be parallel); large JSON passed to client components | Smaller bundle, streaming with `Suspense`, parallel fetches |
| Accessibility / UX | Interactive element without label/role; focus lost; no loading or error UI | Labels, keyboard support, proper boundaries |
| Convention fit | Breaks `AGENTS.md` / `docs/conventions/`: file placement, cross-feature imports, data-fetching rule, UI adapter, env access outside the env module | Brings old code in line |
| Readability / duplication | Copy-pasted components or fetch logic, long components, magic strings | Shared hook or helper, clearer names |
| Tests | Changed logic without tests, tests weakened, coverage gate lowered or bypassed | New tests for new and changed behaviour |

## Regression checks (React / Next)

- **Props and parameters:** required prop added, prop renamed or retyped; default removed. Every importer must change.
- **Default vs named export** switched: every import statement breaks.
- **Return shape:** server data function or route handler returns a different shape; `null` instead of throwing (or the reverse) changes what `error.tsx` / `not-found.tsx` shows.
- **Async request APIs:** `params`, `searchParams`, `cookies()`, `headers()` are async in Next 15+; mixing sync access breaks at runtime.
- **Rendering mode:** adding `cookies()`, `headers()`, `searchParams` or `no-store` makes a static page dynamic (slower, different caching); removing them can cache personalised data.
- **Revalidation:** a mutation path that stopped calling `revalidatePath`/`revalidateTag`, or a TanStack mutation that no longer invalidates the changed query key.
- **Middleware matcher:** routes newly covered (now redirected or blocked) or no longer covered (now unprotected).
- **Layout:** a change in `layout.tsx` affects every page below it, including `loading`/`error` behaviour and fonts/providers.
- **Hooks:** rules of hooks broken by a new early return; effect dependencies changed (loops or stale values).
- **Keys and lists:** list `key` changed to index; reordering bugs.
- **Hydration:** `Date.now()`, `Math.random()`, `window` access during render in server-rendered components.
- **Env:** a variable renamed or newly required without being added to every environment and to `.env.example` / the env schema.
- **Dependencies:** major upgrade of `next`, `react`, UI library or `@tanstack/react-query` with API changes.

## Tests: what counts as weakened

- Test file deleted, or fewer `it`/`test` calls.
- `expect` lines removed or relaxed (`toEqual` → `toBeDefined`, snapshot updated without a requirement).
- `.skip`, `.only`, `xit`, `.todo` added.
- Coverage thresholds lowered, `exclude` entries added, or `/* v8 ignore */` / `istanbul ignore` added.

Each needs a reason from the requirement, or it is a finding.

## Next.js checklist

- [ ] **Boundary:** each new `'use client'` is as low in the tree as possible; no server-only import or secret env reaches client code; `import "server-only"` on modules with secrets.
- [ ] **Data fetching:** follows `docs/conventions/data-fetching.md` (Server Component vs TanStack Query vs Server Action vs Route Handler); no fetch to the app's own route handlers from Server Components.
- [ ] **Cache:** intended static/dynamic mode per changed route; `revalidate`/tags consistent; mutations revalidate what they change.
- [ ] **Server actions:** async, input validated (zod), auth checked, errors returned in a shape the form handles, revalidate or redirect after success.
- [ ] **Route handlers:** methods, status codes and response shape; auth; input validation; CORS if called from elsewhere.
- [ ] **Middleware / proxy:** matcher covers exactly the protected routes; cookie handling per `docs/conventions/auth-security.md`; no heavy work.
- [ ] **Layouts and boundaries:** `loading`, `error`, `not-found` present where siblings have them; layout changes checked on every child page.
- [ ] **Metadata / SEO:** `metadata`/`generateMetadata` on new pages; titles; `robots` for private pages.
- [ ] **Env and config:** new variables in `.env.example` and the env schema; `next.config` changes (images, rewrites, headers, experimental) understood.
- [ ] **Dependencies:** majors have an upgrade note; no duplicate libraries; lockfile changed together with `package.json`.
- [ ] **UI:** uses the project's UI adapter (`docs/conventions/ui.md`); accessible labels; responsive.
- [ ] **MFE** (if `docs/conventions/mfe.md`): message contract between host and child unchanged or versioned; cookie owner unchanged.
- [ ] **Tests:** unit tests for changed logic; e2e for changed pages when the project has Playwright/Cypress; coverage gate unchanged.
