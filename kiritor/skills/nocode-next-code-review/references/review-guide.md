# Review guide (Next.js)

This guide covers security and how code is written. Business rules, requirements and missing features are out of scope (see SKILL.md).

## 1. Security

For each entry point (page that reads by id, server action, route handler, `proxy`/`middleware`), follow the input to where it is used. State the attack in one sentence: who sends what, and what they get. No attack, no finding.

| Check | Hole | Fix |
|---|---|---|
| Session on every entry point | Checked only in `proxy`/`middleware`, a layout or the UI. Actions and handlers are called directly, and layouts do not re-run on every navigation | Check in the data function or at the start of the action/handler |
| Ownership (IDOR) | Record read or changed by `id` from the client, with only "is logged in" checked | Query by id **and** the session's user, or compare the owner; same answer for "not yours" and "not found". If the backend enforces it, the caller's token must be forwarded: check that it is |
| Input is untrusted | `params`, `searchParams`, body, headers, cookies, action arguments and hidden fields used as they arrive. Types do not exist at runtime | Schema at the entry; allow-list for sort, filter and field names; never spread the body into an update |
| Injection and SSRF | Input inside a SQL string, a shell command, a file path, or the URL of a server-side `fetch` (`../`, `?`, a full URL) | Parameterized query; validate the id format and `encodeURIComponent`; fixed host list |
| XSS | `dangerouslySetInnerHTML`, `href`/`src` from user input (`javascript:`), markdown or CMS HTML unsanitized | Render as React; sanitize; allow only `http(s):` and relative links |
| CSRF | State-changing `GET`, or a cookie-authenticated route handler without `Origin` check. Server actions compare `Origin` themselves, unless `allowedOrigins` is too wide | POST only; `SameSite` cookie plus `Origin` check |
| Cookies and tokens | Token in localStorage, URL or props; session cookie without `httpOnly`, `secure`, `sameSite` | HttpOnly cookie set on the server; tokens stay on the server |
| Data sent to the browser | Whole DB/backend object as props to a client component or in an action's return value: every field is readable | Map to the fields shown; `import "server-only"` on the data layer |
| Shared memory and cache | User data in a module variable, or in a shared cache without the user in the key | No module state per user; `no-store` or a key per user |
| Errors and logs | Raw backend error or stack returned; tokens, bodies or personal data logged | Generic message out, details in server logs without secrets |
| Abuse | Login, OTP, upload, email or AI endpoints without rate or size limits | Limit per user/IP; check size and type on the server |
| Headers and config | No CSP or `frame-ancestors` where framing matters; `remotePatterns` with `**`; CORS `*` with credentials | Set in `next.config` or `proxy`; exact hosts |
| Versions | Next/React release with a known advisory | Suggest `npm audit` (or the lockfile's manager). Do not claim an advisory from memory: say it is unverified |

## 2. Writing principles

Walk these while reading. Each row is a question about the writing; report it only with a concrete cost.

### Component design

| Principle | Smell | Better |
|---|---|---|
| One responsibility | One component fetches, transforms, decides and renders | Data function (server) or hook (client) + plain function for rules + component that renders |
| Composition over configuration | `showHeader`, `isCompact`, `variant2`: boolean props that multiply | `children`/slots, or separate components sharing parts |
| Small, honest props | Passes a whole object to use two fields; props that contradict each other | Pass what is used; union type for exclusive states |
| No needless layers | Component, hook or wrapper that only forwards | Inline it. Extract when it has a name and a reason, not after a line count |
| Drilling | The same prop passed through three components that ignore it | Compose with `children` first; context only for data that changes rarely |

### Hooks and state

| Principle | Smell | Better |
|---|---|---|
| Rules of hooks | Hook after an early return, in a condition or loop | Hooks at the top, or split the component (🔴) |
| Do not store what can be computed | `fullName` state kept in step by an effect | Compute while rendering |
| Effects are for the outside world | Effect that reacts to a click, or sets state from state | Do it in the event handler; compute while rendering |
| Clean up | Listener, timer, subscription or request without cleanup | Return a cleanup; `AbortController` for requests |
| State close to its use | State at page level for one input | Move it down; filters and tabs that should survive reload go in the URL |
| One owner per value | Server data copied into state or a store | Query cache or server props are the owner |
| Impossible states | `isLoading`, `isError`, `data` as three booleans | One status union, or the query library's status |
| Memo with a reason | `useMemo`/`useCallback` everywhere | Remove unless measured or needed for a stable reference; check whether React Compiler is on |

### Next.js

| Principle | Smell | Better |
|---|---|---|
| Server by default, small client islands | `'use client'` at the top of a tree for one button | Move it to the leaf; pass server content as `children` |
| Fetch where it is used, on the server | Page fetches everything and drills it down | Fetch in the section; `React.cache` removes duplicates; `Suspense` per slow part |
| Thin entry files | `page.tsx` or `route.ts` with 200 lines of logic | Entry reads params and calls a feature function |
| Explicit rendering and cache | Dynamic or cached by accident; `cookies()` in the root layout | State the intent; keep request data out of shared caches and module variables (🔴 when user data is shared) |
| Minimal data over the boundary | Whole backend object passed to a client component | Map to the fields used |
| Use the platform | Own code for what `next/link`, `next/image`, `loading`, `error`, `notFound`, `metadata`, `<form action>` do | The built-in one |
| Pure render | `Date.now()`, `Math.random()`, `window` during render | Server value as prop, or after mount (hydration mismatch) |

### Clean code

| Principle | Smell | Better |
|---|---|---|
| Names say what it is | `data2`, `handleClick2`, `utils.ts`, `flag` | Named after the thing: `overdueInvoices`, `onCancel`, `isOpen` |
| One level at a time | Function mixes fetching, parsing and formatting | Steps with names; early return instead of deep `if` |
| No magic values | `status === "3"`, `60000`, repeated route strings | Constant or union type next to the feature |
| One place per piece of knowledge | Same fetch, mapping or schema written twice | Shared function. Two look-alikes that change for different reasons may stay apart |
| No early abstraction | Generic helper with one caller and four options | Write the direct version |
| Pure logic outside UI | Rules or formatting inside JSX | Pure function in the feature: testable without rendering |
| Consistent | Two ways to fetch, style or handle errors side by side | Follow the one the repo documents or uses most |
| Dead code | Unused exports, commented-out blocks, stale flags | Delete; git remembers |

### Structure, types, errors, tests

| Principle | Smell | Better |
|---|---|---|
| Dependencies point one way | `lib` imports a feature; feature A imports the inside of feature B; cycles | app → features → shared; share through a public entry |
| Parse at the edge | `as User` on an API response | Schema at the edge, `z.infer` for the type |
| Types describe reality | Everything optional, `string` for a fixed set | Union types, required fields, no `!` to silence |
| Errors handled where someone can act | `try/catch` around everything, error turned into `null` | Expected failures returned as typed results, the rest thrown to `error.tsx` |
| Check responses | `await r.json()` without `r.ok` | One client that checks and throws a typed error |
| Tests check behaviour | Tests of internal state, big snapshots, everything mocked | What the user sees or the function returns; query by role |

## 3. Leads from the scan

Confirm in the code first. "Fine when" means drop the lead.

### Security

| Rule | Hurts because | Fine when | Fix (and its cost) |
|---|---|---|---|
| `token-storage` | Any XSS can read the token and use it elsewhere | The value is not a credential (a design token, a flag) | HttpOnly cookie set by a route handler or action. Cost: client code can no longer read it, calls go through the server |
| `public-secret` | The value is in the JS bundle for everyone | It is a publishable key meant for browsers (maps, analytics, Stripe `pk_`) | Drop the prefix, use it server-side only, **rotate the key**. Cost: a server call in between |
| `hardcoded-secret` | Anyone with repo access has it, and git history keeps it | It is a cookie name, test id or public id | Env var read on the server, and rotate it. Removing the line is not enough |
| `action-no-auth` | A server action is a public POST endpoint; hiding the button does not protect it | Public by design (login, contact form; then look for rate limiting), or the check is inside a function it calls (read it) | Check session **and** ownership of the resource at the start, with the repo's own helper. Cost: one session read per call |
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
| `component-in-component` | A new component type each render: its state resets, inputs lose focus | It is a render function that is called, not used as `<X />` | Move it to module level and pass props |
| `derived-state-effect` | Extra render with a stale value first; two sources of truth | Syncing with something outside React | Compute it while rendering (`useMemo` only if slow); to reset state, use `key` |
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
| `many-states` | States that change together get out of step | Truly independent fields | Derive what can be derived, group the rest in `useReducer` or a hook. Cost: indirection |
| `many-props` | Hard to use right; often two components in one | Thin wrapper of a UI library | Split, pass `children`, or group into one object |
| `nested-ternary` | Hard to read, easy to change wrongly | Two short branches, formatted on lines | Early return, lookup object, or small component |
| `long-component` | Hard to test and to change safely | Long but flat (a big form, a table of columns) | Split by responsibility, not by line count |
| `long-file` | Same; merge conflicts | Generated or data | Split by feature |
| `deep-relative-import` | Breaks when files move; often a sign of crossing features | No alias configured | Path alias |
| `console-log` | Noise; may print personal data | Script, or the project's logger is console | Remove, or the project's logger |
| `todo` | Forgotten work | Linked to a ticket | Finish it or make a ticket. Report only those that matter now |
| `no-test-entry` | Writes to data change without a safety net | Covered by e2e or through another module (check) | Test valid, invalid, not allowed, backend failure |
| `no-test-logic` | Regressions go unseen | Thin wrapper | Test the branches, not the lines |

A project with no tests at all is one finding, not one per file.

## 4. Strengths worth naming

Name what others should copy: a guarded data layer, schemas at the edges, small client islands, clear feature folders, pure functions apart from UI, tests of behaviour. Say **why it helps here**. Using the framework normally is not a strength.
