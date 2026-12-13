# Testing and coverage

Write this into `docs/conventions/testing.md`, trimmed to the project's tools. Goal: a coverage gate (default **95%**, or 100% if the user wants) that every later AI task keeps green, because every new file comes with its tests.

## Ask (one question, unless already decided)

"Coverage gate for lines, statements, functions and branches: **95%** (recommended) / **100%** / other?"

Existing project with code but few tests: also ask how to start (see "Existing projects").

## Tooling

| Found | Do |
|---|---|
| Nothing | ➕ vitest + @vitest/coverage-v8 + jsdom + Testing Library (react, user-event, jest-dom, dom) + @vitejs/plugin-react. Templates: `assets/templates/testing/` |
| vitest | ✅ keep; add `coverage.thresholds` and the missing setup pieces |
| jest | ✅ keep jest; set `coverageThreshold.global` to the chosen number, and use the same test patterns below. Do not migrate to vitest unless asked |

Notes from real installs (Next 16.5, vitest 5):
- create-next-app pins `@types/node@^20`; vitest 5 needs `^22` or newer. Bump `@types/node` to the project's Node major (≥22) in the same install.
- Add `coverage/**` to ESLint `globalIgnores` (the HTML report contains `eslint-disable` comments that produce warnings) and keep `/coverage` in .gitignore.
- Scripts: `"test": "vitest run"`, `"test:coverage": "vitest run --coverage"`, `"test:watch": "vitest"`.

Files from templates:
- `vitest.config.mts` (project root): alias `@` → `src`, jsdom, setup file, coverage include `src/**/*.{ts,tsx}`, thresholds = chosen number.
- `vitest.setup.ts` (root): jest-dom matchers, cleanup, `vi.mock("server-only")`, `matchMedia` / `ResizeObserver` stubs for UI libraries.
- `src/test/render.tsx`: `renderWithQuery`, `renderHookWithQuery` (QueryClient with the app's `queryDefaults`, no retries), `jsonResponse`.
- A `*.test.ts(x)` next to every template file (they reach 100% on the templates).

## Rules to write (docs/conventions/testing.md, short pointer in AGENTS.md)

1. **Every new or changed source file ships with its test in the same change.** Test file next to the source: `x.ts` → `x.test.ts`.
2. **`npm run test:coverage` must pass before a task is done.** It fails below {N}% for lines, statements, functions or branches.
3. **Never add to `coverage.exclude`, `/* v8 ignore */` or `istanbul ignore` to reach the number.** If code cannot be tested, it is designed wrong: move logic out of the untestable part. Allowed exclusions are already in the config (tests, `*.d.ts`, `src/test/**`).
4. Test behavior a user or caller sees, not implementation details. Each test name says the behavior.
5. Cover the unhappy paths: no session (401), invalid input, backend error, empty list, loading state. Branch coverage counts them.
6. Mock at the boundary only: `fetch`, `next/headers`, `next/cache`, `next/server` `connection`, `@/config/env`, and the module one layer down. Do not mock the unit under test.

## Patterns by file type (all used in the templates)

| File | How to test |
|---|---|
| Pure function, schema | Direct calls; valid and invalid input |
| `lib/api/http.ts`, `server-client.ts` | `vi.stubGlobal("fetch", fetchMock)`; return `jsonResponse(...)`; assert URL, method, headers, body, error mapping |
| Module that reads env at import | `vi.resetModules()` + `vi.stubEnv()` + dynamic `import()` |
| Server data function (`features/*/server`) | `vi.mock("@/lib/api/server-client")`; assert path and schema |
| Server Action | Mock `requireSession`, the data function, `next/cache`. Test: success, no session (data untouched), invalid input, unexpected error (safe message, nothing sensitive logged) |
| Route Handler | `// @vitest-environment node`; call `GET(new NextRequest(url))`; assert status and JSON; mock session + data function |
| Async Server Component | `render(await Component(props))`; mock its data function and heavy children |
| Page with Suspense | Mock the async section with a sync stub; render the page |
| Root layout (`<html>`) | `// @vitest-environment node`; `renderToStaticMarkup(<RootLayout>…)`; mock providers |
| `error.tsx` | Render with a fake error and `retry` spy; assert safe text and retry click |
| Client component | Testing Library + `userEvent`; mock its hooks to drive every state (loading, empty, error, pending) |
| TanStack hook | `renderHookWithQuery`; mock `http`; assert data, key, invalidation |
| Hook with timers | `vi.useFakeTimers()` + `act(() => vi.advanceTimersByTime(ms))` |
| Provider | Render a probe child that uses the context |
| Branch on `isServer` | Mock `@tanstack/react-query` with a getter for `isServer`, `vi.resetModules()` between cases |

## Existing projects (code without tests)

A 95% gate on day one fails CI. Offer:

| Option | How | When |
|---|---|---|
| **A. Gate new code, ratchet the rest** (recommended) | Global thresholds = current numbers (run coverage once, round down), `thresholds.autoUpdate: true` so they only go up; per-folder 95% for new code: `thresholds: { "src/features/**": { lines: 95, … }, "src/lib/**": {…} }` | Big legacy codebase |
| B. Gate everything now | Global {N}% and write the missing tests first | Small codebase, team agrees to spend the time |

Record the choice and the current numbers in stack-decisions.md. Never lower a threshold to make CI pass.

## CI

Suggest (do not add without asking) a CI step: `npm ci && npm run lint && npm run typecheck && npm run test:coverage && npm run build`.
