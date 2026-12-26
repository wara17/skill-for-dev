# Review guide (Next.js)

## 1. Leads from the scan

Confirm in the code first. "Fine when" means drop the lead.

### Security

| Rule | Hurts because | Fine when | Fix (and its cost) |
|---|---|---|---|
| `token-storage` | Any XSS can read the token and use it elsewhere | The value is not a credential (a design token, a flag) | HttpOnly cookie set by a route handler or action. Cost: client code can no longer read it, calls go through the server |
| `public-secret` | The value is in the JS bundle for everyone | It is a publishable key meant for browsers (maps, analytics, Stripe `pk_`) | Drop the prefix, use it server-side only, **rotate the key**. Cost: a server call in between |
| `hardcoded-secret` | Anyone with repo access has it, and git history keeps it | It is a cookie name, test id or public id | Env var read on the server, and rotate it. Removing the line is not enough |
| `action-no-auth` | A server action is a public POST endpoint; hiding the button does not protect it | Public by design (login, contact form; then look for rate limiting), or the check is inside a function it calls (read it) | Check session **and** ownership of the resource at the start. Cost: one session read per call |
| `action-no-validation` | TypeScript types do not exist at runtime; the client can send anything | The called function validates | `schema.safeParse(input)`, return a typed error. Cost: a schema to maintain |
| `handler-no-auth` | Same as an action, and without the framework's origin check | Webhook with signature check, public endpoint | Session or signature check; check `Origin` when cookies authenticate a write |
| `handler-no-validation` | Bad input reaches the backend or crashes with a 500 | Body is passed as is to a backend that validates, and errors are mapped | Schema, answer 400 |
| `dangerous-html` | XSS when any part comes from users or a CMS | Constant markup, JSON-LD with `<` escaped | Render as React, or sanitize on the server. Cost: a sanitizer dependency, some markup lost |
| `open-redirect` | Phishing link that starts on your domain | Target is checked against a list | Accept only paths that start with one `/` (not `//` or `/\`) |
| `post-message-star` | Any page that frames or opens this one can read the message | The data is public | Exact target origin from config |

### Server/client boundary

| Rule | Hurts because | Fine when | Fix (and its cost) |
|---|---|---|---|
| `client-server-only` | Build fails, or server code ends up in the bundle | The chain goes through a type-only path the scan misread | Split the module: shared types/constants apart from server functions; or call a server action |
| `client-env` | `undefined` in the browser | Replaced at build through `next.config` `env` | Read on the server and pass as a prop, or rename to `NEXT_PUBLIC_` if it really is public |
| `async-client-component` | Not supported by React in the browser | Never | Fetch in a server parent, or a query hook |
| `client-page` | The whole page's code goes to the browser; data can only load after hydration; no `metadata` export | App-like screen behind login where everything is interactive (still weigh it) | Server page plus small client islands. Cost: more files, props must be serializable |
| `needless-use-client` | Ships code for nothing | Imported only by client components, or a deliberate boundary for a library | Remove the directive; check its importers |

### Data and cache

| Rule | Hurts because | Fine when | Fix (and its cost) |
|---|---|---|---|
| `effect-fetch` | Empty first paint, request waterfall, races when input changes, hand-written loading/error | Fire-and-forget (analytics), browser-only source | Page data: fetch in the server component. Data that changes while on the page: the project's query library. Cost: moves code across the boundary |
| `self-api-fetch` | Extra HTTP hop, absolute URL problems, cookies not forwarded | Never needed on the server | Call the same data function directly |
| `sequential-await` | Total time is the sum, not the longest | The second must not run if the first fails; order matters | `Promise.all`, or `Suspense` per section. Cost: `Promise.all` fails as a whole; use `allSettled` when a part is optional |
| `implicit-fetch-cache` | Before Next 15 it is cached: users can see old data | The page is already dynamic, or static is intended | State it: `cache: "no-store"` or `next: { revalidate, tags }` |
| `action-no-revalidate` | User saves and still sees the old value | The client invalidates its queries, or nothing shown changes | `revalidatePath` / `revalidateTag` (check the signature for the installed version) or query invalidation |

### Next version, errors, React

| Rule | Hurts because | Fine when | Fix (and its cost) |
|---|---|---|---|
| `sync-params` | Next 15 warns, Next 16 breaks on sync access | The type is for a normal component, not a page | Type as `Promise<…>` and `await`; `use()` in client components. Codemod: `next-async-request-api` |
| `middleware-name` | Deprecated name on 16 | It relies on the edge runtime, which `proxy` does not offer | Rename to `proxy`; check the runtime. Low urgency |
| `empty-catch` | Failure looks like success and nobody can debug it | A comment explains why ignoring is right | Handle, or log and rethrow. In server code do not swallow `redirect()` / `notFound()`: they work by throwing |
| `no-error-boundary` | One failed fetch shows the default error page | Static page that cannot fail | `error.tsx` at the segment that can recover, `global-error.tsx` once. Report as one finding |
| `hooks-lint-off` | Usually hides a stale value or a loop | A commented, checked reason | Fix the dependencies, move the function inside, or drop the effect |
| `index-key` | State and inputs move to the wrong row when the list changes | Static list never reordered, filtered or edited | Stable id from the data |

### Performance, accessibility

| Rule | Hurts because | Fine when | Fix (and its cost) |
|---|---|---|---|
| `raw-img` | Full-size download, layout shift | SVG, data URL, email, no optimizer on the host | `next/image` with `sizes`; `remotePatterns` for remote hosts. Cost: optimizer load or price |
| `heavy-client-import` | Slower load on phones | Already behind `next/dynamic` on demand | Smaller library, single-function import, `next/dynamic`, or do the work on the server |
| `click-no-role` | Not reachable by keyboard or screen reader | A real button inside does the same | `<button type="button">` or `<Link>`. Cost: reset styles |
| `img-no-alt` | Screen readers read the file name | Never; decorative images take `alt=""` | Add `alt` |

### Types, maintainability, tests

| Rule | Hurts because | Fine when | Fix (and its cost) |
|---|---|---|---|
| `ts-suppress` | Hides later errors on that line or file too | Known library bug, with a comment | Fix the type, else `@ts-expect-error` with a reason |
| `any-type` | Errors move from compile time to users; worst on API responses | Generic plumbing at one place | `unknown` + schema at the edge, `z.infer` inside |
| `long-component` | Hard to test and to change safely | Long but flat (a big form, a table of columns) | Split by responsibility, not by line count |
| `long-file` | Same; merge conflicts | Generated or data | Split by feature |
| `deep-relative-import` | Breaks when files move; often a sign of crossing features | No alias configured | Path alias |
| `console-log` | Noise; may print personal data | Script, or the project's logger is console | Remove, or the project's logger |
| `todo` | Forgotten work | Linked to a ticket | Finish it or make a ticket. Report only those that matter now |
| `no-test-entry` | Writes to data change without a safety net | Covered by e2e or through another module (check) | Test valid, invalid, not allowed, backend failure |
| `no-test-logic` | Regressions go unseen | Thin wrapper | Test the branches, not the lines |

A project with no tests at all is one finding, not one per file.

## 2. What the scan cannot see

Ask these while reading.

- **Correctness:** null and empty cases; money and dates (time zone, rounding); double submit; two requests answering out of order; pagination edges; what happens when the backend returns 401, 404, 500 or is slow.
- **Authorization:** can user A read or change B's record by changing an id? Is a check only in `proxy`/`middleware`? Are whole backend/DB objects passed to client components (every field is visible in the browser)?
- **Cache safety:** is user-specific data inside a shared cache (`"use cache"`, `unstable_cache`, cached `fetch`, module-level variables)? Is personal data kept in a module variable on the server (shared between users)? Does each write refresh every place that shows the data?
- **Rendering:** is each page static or dynamic on purpose? `cookies()`/`headers()` in a root layout makes everything dynamic. Slow parts behind `Suspense`? `Date.now()`, `Math.random()`, locale formatting or `window` during render (hydration mismatch)?
- **State:** state that could be computed; server data copied into a store; filters that belong in the URL; effects used to sync state to state.
- **States in the UI:** loading, empty, error, no permission, long text, small screen. Do forms show pending and field errors, and keep the input after a failure?
- **Structure:** does business logic live in components? Do features import each other's internals? Same fetch, mapping or validation written twice? Abstractions with one user?
- **Names and size:** can a new team member tell what it does without the author?
- **Tests:** do they check behaviour, or only that it renders? Any that cannot fail?
- **SEO (public pages):** metadata, canonical, `notFound()` returning a real 404.
- **Pages Router:** `getServerSideProps` where static would do, too much data in props (visible in `__NEXT_DATA__`), auth in every `getServerSideProps` and API route.

## 3. Strengths worth naming

Name what others should copy: a guarded data layer, schemas at the edges, small client islands, clear feature folders, tests on the risky parts, errors users can act on. Say **why it helps here**. Using the framework normally is not a strength.
