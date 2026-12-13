# Auth and security

This file sets the rules. Implementing login/logout is a separate task (➡️ the login skill, for example `nextjs-login-flow`), because it needs the backend's auth spec.

## Auth model (record the one this project uses)

| Model | When | Session lives in | Browser calls |
|---|---|---|---|
| BFF (recommended with a separate backend) | Backend returns a token in JSON | HttpOnly cookie set by a Route Handler | Own `/api/*` and Server Actions only |
| Backend cookie | Backend sets HttpOnly cookie itself | Backend's cookie | Backend directly (same-origin or CORS with credentials) |
| Auth library in Next (Auth.js, better-auth, Clerk…) | Next owns users/DB or uses a provider | Library's cookie | Library endpoints |

Write the chosen row and the actual cookie names/paths (names only) into auth-security.md. If unknown: `TODO: confirm with backend`.

## Rules (always write these)

1. Tokens never reach browser JavaScript: no localStorage/sessionStorage, no non-HttpOnly cookie, no token in a JSON response to the browser, no token in a URL.
2. Session cookies: `httpOnly`, `secure` in production, `sameSite: "lax"` (or `"strict"`), narrow `path`, `maxAge` from the backend spec. Set and delete with the same options.
3. Code that touches tokens or secrets starts with `import "server-only"`. Server client reads the cookie on each request; never keep a token in a module-level variable.
4. `proxy.ts` (Next 16+; `middleware.ts` before 16) is a first gate for page navigation only. Every Server Component data function, Server Action and Route Handler checks the session again (Data Access Layer pattern). Having a cookie does not mean it is valid.
5. Every Server Action and state-changing Route Handler: authenticate, authorize the specific resource, validate input with zod. Route Handlers that change state check `Origin` (CSRF) unless the framework already does it (Server Actions do).
6. Return the minimum: map backend objects to DTOs; never pass full user/DB records to client components.
7. Env: secrets have no `NEXT_PUBLIC_` prefix. Read env through `config/env.ts` with zod validation; server-only env in a server-only module.
8. Logging: never log passwords, tokens, auth codes, `Authorization`/`Cookie` headers, full request bodies, or full axios error objects (they contain headers).
9. Redirect targets from query strings (`?next=`) must be relative paths inside the app.
10. Dangerous HTML: no `dangerouslySetInnerHTML` with user content unless sanitized.
11. Dependencies: ask before adding packages; prefer well-known ones.
12. Micro-frontend: one owner sets the session cookie; tokens never travel via postMessage or URLs; postMessage targets an exact origin; listeners check `event.origin` and validate data. Details in references/mfe.md.

## Scan findings to always surface as ⚠️

- token written to localStorage/sessionStorage
- `NEXT_PUBLIC_*SECRET*|*TOKEN*|*KEY*|*PASSWORD*`
- auth checks only in proxy/middleware
- Server Actions without validation or auth check
- MFE risks from the scan (postMessage `"*"`, message listener without origin check, iframe child without `frame-ancestors`, multi-zones + Server Actions without `allowedOrigins`)
- `middleware.ts` on Next 16+ (renamed to `proxy.ts`; do not rename without being asked, just note it)
