# Micro-frontends (MFE)

Load this only when the scan shows MFE signals (`micro-frontend:` line) or the user says the app is part of an MFE. Write the result into `docs/conventions/mfe.md` and one line in AGENTS.md. Each app in an MFE runs this skill on its own; shared rules (cookie names, message contract, theme package) must be identical across apps, so record them in one place and copy.

## Ask first (one message, only what the scan cannot tell)

1. Which MFE style? (detected → confirm in one line)
2. This app's role: host (shell/portal) or child (embedded/zone)?
3. Same domain for all apps (path-based, e.g. `portal.x.com/billing`)? Same site with subdomains? Different sites?
4. Who owns login: the host only, or each app? Cookie name and path shared?
5. Shared UI: one design system package/theme for all apps, or each app styles itself?

## Styles

| Style | How | Fits | Next.js notes |
|---|---|---|---|
| **Multi-zones** (official) | Each app owns URL paths; host `rewrites` paths to other zones; zones set `assetPrefix` | Separate teams/deploys, full-page sections | Links across zones use `<a>`, not `<Link>`. Server Actions need `experimental.serverActions.allowedOrigins` with the user-facing domain. Paths must be unique per zone. Read `guides/multi-zones.md` in the installed docs. |
| **iframe** | Host page embeds a child app in `<iframe>` | Strong isolation, legacy apps, different stacks | See iframe rules below. Child often uses `basePath`. |
| Module federation / single-spa | Runtime-loaded JS from other apps | - | Not supported well by App Router. Do not introduce; if found, flag ⚠️ and keep as is. |

## iframe rules (same domain)

Same origin (same scheme + host + port, path-based) is the simplest and safest setup:
- The HttpOnly session cookie is sent to the child automatically (first-party). No token passing needed. Never send tokens through `postMessage` or the iframe URL.
- Same site but different subdomain: `SameSite=Lax` cookies are still sent; set the cookie `Domain` deliberately and only if both apps must share it.
- Different sites: third-party cookie rules apply (blocked/partitioned in modern browsers). Avoid; ask the user.

Security:
1. Child sets `Content-Security-Policy: frame-ancestors 'self'` (or the exact host origins) via `next.config` `headers()`. Without it any site can frame the child (clickjacking).
2. `postMessage(data, targetOrigin)`: always an exact origin (`window.location.origin` for same origin), never `"*"`.
3. Every `message` listener checks `event.origin` against an allowlist and validates `event.data` with a zod schema (discriminated union on `type`) before acting.
4. Message contract lives in one shared file/package: `{ type: "billing:paid", payload: … }`, versioned. Both sides import the same schema.
5. Do not use `sandbox` with both `allow-scripts` and `allow-same-origin` thinking it isolates; for same-origin children it does not.

UX contract (decide and write down):
- Height: child posts its content height (`ResizeObserver`) and host sets the iframe height, or the iframe fills a fixed layout region.
- Navigation: child routes inside itself; host URL sync via messages (`nav:changed`) if deep links matter.
- Overlays: antd Modal/Drawer/message render inside the iframe only. Full-screen overlays need a host-side message (`ui:openModal`) or accept the limit.
- Theme: same theme tokens in both apps (shared package or copied `theme.ts`); dark mode signalled by message.
- Logout/session expiry: one app detects 401 → message `auth:expired` → host performs logout and redirects the top window.
- Loading/error: host shows a skeleton until child posts `ready`; timeout fallback.

## Multi-zones rules

- Host: one rewrite per zone path + its static prefix. Zone: `assetPrefix` unique per zone.
- Cross-zone navigation with `<a href>`; same-zone with `<Link>`.
- Shared session cookie: same name, path `/`, set by one owner (usually the host or an auth zone); other zones only read it on the server.
- Server Actions in any zone: `allowedOrigins` includes the user-facing domain.
- Shared code (UI kit, schemas, message contract) via a monorepo package or private npm package, versioned.

## Effect on other skills

The rules files say the app is an MFE and its role, so later tasks (other skills, plain prompts) follow them. Tell the user:
- `nextjs-login-flow` lists MFE as out of scope: in an MFE, run it only in the app that owns login, and give it the decisions from `docs/conventions/mfe.md` (cookie name, path, domain, who logs out).
- Feature skills work as normal inside each app; cross-app work (message contract, shared theme) must change both sides.
