# Adapter: Ant Design

Verify setup steps and props against the official docs for the installed antd major version (5 and 6 differ in some APIs). Never claim an API exists without checking.

## Two decisions

**1. Theme**: central `src/ui/theme.ts` passed to one root `ConfigProvider`. Recommended always; no question. If no brand values are known, create it with library defaults and `// TODO: brand tokens`.

**2. Import policy**: ❓ unless already clear.

Detect first:
- AGENTS.md records a policy → use it, no question.
- Pages/features import only from `@/ui` → propose strict, confirm in one line.
- Direct `from "antd"` everywhere → propose flexible, confirm in one line.
- Mixed → show counts, ask.

Explain when asking:

| Option | Means | Fits |
|---|---|---|
| flexible | Check `@/ui` first; direct `import { Button } from "antd"` allowed | small–medium projects, speed, team knows antd |
| strict | Pages/features import UI only from `@/ui`; ESLint blocks `antd` outside `src/ui` | large projects, company design system, may swap library later |

Strict note: plain re-exports are enough to start; it eases a library change but does not remove API migration work.

## Compatibility: Next.js `cacheComponents` (check first)

Tested with Next 16.5 + antd 6.7 + @ant-design/nextjs-registry 1.3: with `cacheComponents: true` (the create-next-app default since 16.x), the build fails on every route because antd calls `Math.random()` / `Date.now()` during render (`AntdRegistry` → `createCache`, antd `App`). Options:

| Option | Result | Use |
|---|---|---|
| **A. `cacheComponents: false`** (also set `partialPrefetching: false` if present; it requires cacheComponents) | Normal SSR: HTML contains antd markup and its CSS. Caching uses the "without cache components" model (`fetch` cache options, `unstable_cache`, route segment config). | **Recommended** for antd apps |
| B. Keep it on and wrap the provider in `<Suspense>` | Builds, but every route below the provider renders only in the browser (no SSR HTML, no SSR CSS) | Only if the user accepts client-only rendering |

If `cacheComponents` is on and antd is used (detector flags `antdWithCacheComponents`), make this a ⚠️ row, recommend A, and change next.config only after confirmation. Then write data-fetching.md for the non-cacheComponents model (read `guides/caching-without-cache-components.md` in the installed Next docs). Re-check this when antd or Next releases a fix: build once with it on.

## Setup (App Router), only what is missing, after confirmation

- Packages: `antd`, `@ant-design/nextjs-registry` (use the project's package manager).
- One provider in `src/ui/AntdProvider.tsx` ("use client"): `AntdRegistry` → `ConfigProvider theme={theme}` → antd `App`. Mount once in root layout. Reuse existing providers instead of adding a second.
- With Tailwind: follow antd's official CSS layer order guide for the installed versions.
- create-next-app's `globals.css` ships a `prefers-color-scheme: dark` block that fights antd's light theme: flag it as a TODO (remove, or add antd's dark algorithm on purpose).
- Strict policy: enable `antdPattern` in `eslint/boundaries.mjs` (blocks `antd`, `antd/*`, `@ant-design/*` outside `src/ui`).
- Template: `assets/templates/ui/antd/`.
- Check `npm ls @ant-design/cssinjs` (or the pnpm/yarn equivalent): antd and the registry can resolve different versions. Tested Next 16.5 + antd 6.7.3 + registry 1.3.0 with 2.1.2/2.2.0 side by side: SSR CSS was still complete. If the first paint is unstyled, dedupe by adding `@ant-design/cssinjs` at antd's version as a direct dependency.

## Rules to write (section `## Ant Design` in ui.md, short pointer in AGENTS.md)

- Import policy: **{flexible|strict}** (chosen {date}, reason: …).
- Order of customization: component props → theme token / component token → `classNames`/`styles` props → CSS Modules. CSS Modules are fine for layout.
- Read tokens in components with `theme.useToken()`; never hardcode values that have tokens.
- `message`, `modal`, `notification`: use `App.useApp()` (static `message.success()` does not read the theme/context).
- Do not override `.ant-*` classes. If unavoidable and approved, scope under a project class and comment why.
- Forms: antd `Form` with `rules`; for shared validation, keep the zod schema in `features/<f>/schemas.ts` and validate again on the server.
- Tables: server pagination/sorting via URL `searchParams` or TanStack Query; columns defined outside the render function (or memoized).
- Add `"use client"` on small components using antd interactivity; test sub-components such as `Form.Item` at the server/client boundary.
- Server Components cannot use dotted sub-components (`Typography.Title`, `Form.Item`, `Layout.Content`…): the build fails. Use them inside client components, or add a small client wrapper in `@/ui` (for example `PageHeader`).
- Wrappers only for shared composition, shared behavior, or limiting options. Not for every component.
- Optional antd MCP: `@ant-design/cli` provides `antd mcp`. Configure only if the user wants it; do not claim it works until a tool call succeeds.
- Figma mapping (if used): `docs/codebase/figma-antd-map.md`, only from data actually read.
