# Next.js bug catalogue

One section per pattern id from `scripts/patterns.mjs`. Each section says **how to confirm** the cause from code and git only (no app run, no production access) and **the usual fix**. Never stop at the pattern: confirm it at the failing `path:line`.

General reading rules for JavaScript traces:
- Dev server traces use `webpack-internal:///(rsc)/./src/...` (server components), `(ssr)` (client components rendered on the server) or `(app-pages-browser)` (browser). The prefix tells you **where** it ran.
- Turbopack uses `[project]/src/...`. Both map to source lines directly.
- Production traces point at `.next/server/...` or `/_next/static/chunks/...`: compiled, minified. The script maps the route file but marks the **line unreliable**. Ask for the dev reproduction or source maps rather than guessing a line.
- A production Server Component error shows only `digest: "..."` in the browser. The real stack is in the server log line with that digest: ask the user to paste it.
- Frames in `node_modules/next/dist`, `react-dom`, `react-server-dom-*` are framework: the cause is the first frame of ours.
- Browser (Firefox/Safari) traces use `fn@url:line:col`; the Next overlay shows `src/file.tsx (12:5) @ fn`.

## nx-undefined-prop
Confirm: on the failing line, which value is `undefined`? Trace it back: API response shape changed, `await` missing (a Promise has no `.amount`), optional data not handled, `params`/`searchParams` read wrongly, array empty. `git log -S<prop>` finds when the shape changed.
Fix: handle the empty case (`?.`, early return, `notFound()`); validate API responses (zod) at the boundary; fix the shape on the producer.

## nx-not-function
Confirm: default vs named import mismatch; a module that changed its exports (`git log -L` on the export); calling a value from a Server Component in a Client Component (functions can't cross the boundary); circular imports giving `undefined` at load time.
Fix: correct import; pass data, not functions, to client components (or use a Server Action); break the cycle.

## nx-not-defined
Confirm: `window`, `document`, `localStorage`, `navigator` used at module top level or during render of a component that also renders on the server (including client components during SSR).
Fix: read them in `useEffect`; `typeof window !== "undefined"` guard; `dynamic(() => import(...), { ssr: false })` from a client component.

## nx-ref
Confirm: a variable or import missing (renamed export, removed import, typo), or a global expected but not provided in that runtime.
Fix: restore the import/export; `tsc --noEmit` would catch it — suggest running it.

## nx-hydration
Confirm: render output differs between server and client: `Date.now()`, `Math.random()`, `new Date().toLocaleString()`, locale/timezone formatting, `typeof window` branches in render, invalid HTML nesting (`<div>` in `<p>`, `<a>` in `<a>`), browser extensions changing the DOM.
Fix: compute in `useEffect`; pass the value from the server; fix nesting; `suppressHydrationWarning` only for unavoidable text like timestamps.

## nx-dynamic-usage
Confirm: a route that is (or was) static calls `cookies()`, `headers()`, `searchParams`, or `fetch(..., { cache: "no-store" })`. Check route segment config (`export const dynamic`, `revalidate`) and recent changes that added the call.
Fix: mark the route dynamic on purpose (`export const dynamic = "force-dynamic"` or `connection()`), or move the dynamic read into a smaller client/streamed part.

## nx-async-apis
Confirm: Next 15+ made `params`, `searchParams`, `cookies()`, `headers()`, `draftMode()` async. The failing code reads them without `await` (`params.id`). Check `package.json` next version and whether an upgrade landed recently (`git log -p -- package.json`).
Fix: `const { id } = await params`; `const c = await cookies()`; run the official codemod (as a command for the user).

## nx-request-scope
Confirm: `cookies()`/`headers()` called outside a request: at module top level, in `generateStaticParams`, in a cached function (`unstable_cache`/`"use cache"`), or in a background task.
Fix: read request data in the route and pass it as an argument.

## nx-client-props
Confirm: a Server Component passes a function, class instance, `Date`, `Map`, or a Prisma/DB object with methods to a `"use client"` component.
Fix: pass plain JSON; convert dates to strings; use a Server Action for callbacks.

## nx-needs-client
Confirm: `useState`, `useEffect`, event handlers, `createContext` or a client-only library used in a file without `"use client"` (Server Component by default in `app/`).
Fix: add `"use client"` to the smallest component that needs it; keep data fetching on the server.

## nx-server-only
Confirm: a client component imports (directly or through a barrel/index file) a module with `import "server-only"`, DB clients, `fs`, or secrets. The import chain: use the script's "same code path" output or `nocode-next-change-review`.
Fix: split the module; import server code only from server components or actions; avoid barrels that mix both.

## nx-redirect-caught
Confirm: `redirect()`/`notFound()` throw special errors; a `try/catch` around them swallows or logs them (`NEXT_REDIRECT`, `NEXT_NOT_FOUND` in logs).
Fix: call them outside `try`, or rethrow with `unstable_rethrow(err)`.

## nx-digest
Confirm: the browser only has the digest. Ask the user for the server log line with that digest (Vercel/host logs) and re-run the trace on it. Meanwhile, use the route and the time window to list recent commits on that route's files.
Fix: depends on the real error; add `error.tsx` that logs useful context without secrets.

## nx-action-missing
Confirm: "Failed to find Server Action" after a deploy: the browser has an old build. Also multiple instances with different builds, or a missing `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (name only) across instances.
Fix: user reloads; consistent builds across instances; set the encryption key for multi-instance deploys.

## nx-module-not-found
Confirm: path alias (`tsconfig` `paths`) vs the import; case sensitivity (works on macOS, fails on Linux CI); file moved (`git log --follow --diff-filter=R`); package not in `package.json`/lockfile.
Fix: fix the path or case; add the dependency; update the alias.

## nx-hooks
Confirm: hook called conditionally, in a loop, after an early return, or in a Server Component; two React copies (check lockfile for duplicate `react`); invalid hook call from a library.
Fix: call hooks at the top level of a client component; dedupe React.

## nx-fetch
Confirm: relative URL in a Server Component (`fetch("/api/x")` has no origin on the server); base URL env key missing (name only); calling your own route handler from a server component instead of the function; network/DNS in that environment.
Fix: call the server function directly; absolute URL from config; timeouts and error handling.

## nx-json
Confirm: `response.json()` on an HTML error page (404/500 or a login redirect) or an empty body (204). Check the URL and status before parsing.
Fix: check `res.ok` and `content-type`; handle 204; fix the URL.

## nx-chunk
Confirm: `ChunkLoadError` after a deploy (old tabs), CDN/basePath/assetPrefix misconfigured, or ad blockers.
Fix: reload on chunk error; correct `assetPrefix`; keep old assets for a while after deploys.

## nx-image
Confirm: the image host is not in `images.remotePatterns` in `next.config.*`.
Fix: add the exact host/path pattern; avoid wildcards for all hosts.

## nx-edge
Confirm: `middleware.ts` or a route with `runtime = "edge"` imports something that uses Node APIs (`fs`, `crypto` Node-only parts, `Buffer`, DB drivers).
Fix: use Web APIs; move the work to a Node runtime route; use an edge-compatible client.

## nx-env
Confirm: the key is read as `process.env.X` but not defined in that environment (compare with `.env.example`, names only); client code reading a key without `NEXT_PUBLIC_` (it's `undefined` in the browser); `NEXT_PUBLIC_` values are inlined at build time, so changing them needs a rebuild.
Fix: define the key; rename with `NEXT_PUBLIC_` only if it's safe to expose; validate env at startup.

## nx-auth
Confirm: 401/403 from our route handler, middleware matcher, or upstream API; cookie not sent (`credentials`, `SameSite`, domain); session expired; middleware matcher changed recently (`git log -L` on `config.matcher`).
Fix: correct matcher and cookie settings; refresh flow; clear error to the user.

## nx-key
Confirm: list rendered without `key` or with the index as key while items reorder.
Fix: stable ids as keys.

## nx-cors
Confirm: a browser call to another origin (or our API on another domain) without `Access-Control-Allow-Origin`; preflight (`OPTIONS`) not handled; credentials with `*`. For Next route handlers, check an `OPTIONS` export and headers in `next.config.*` or middleware.
Fix: allow the exact origins; handle `OPTIONS`; or call through a same-origin route handler.
