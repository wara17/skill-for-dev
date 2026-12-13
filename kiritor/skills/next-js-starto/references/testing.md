# Testing and coverage

Write this into `docs/conventions/testing.md`, trimmed to the project's tools. Goal: a coverage gate (default **95%**, or 100% if the user wants) that every later AI task keeps green, because every new file comes with its tests.

## Runner first: use what the project already has

Read `testRunner` from `detect-stack.mjs --json` (unit runner, its config, whether a coverage gate is set, test file count, e2e tools).

| `testRunner.unit` | Do | Ask |
|---|---|---|
| `vitest` | ✅ keep vitest. Add or check `coverage.thresholds`; add missing setup pieces | gate only |
| `jest` | ✅ keep Jest. Do not migrate to vitest unless the user asks. Set `coverageThreshold.global`; convert the template tests (below) | gate only |
| `both` | ❓ which one is the main runner for unit tests; the other stays as it is | runner + gate |
| `null` (none) | ❓ **"Unit test runner: vitest (recommended: faster, TypeScript/ESM without extra setup, coverage built in) / jest (team already knows it)?"** | runner + gate |

Playwright and Cypress are **e2e** tools, not unit runners: keep them, and still treat the unit runner as missing if only they exist.

Already has a gate (`coverageGate: true`)? Show the current numbers; ask only if they are below the chosen gate.

## Ask (in the same round as the other questions)

1. Runner, only when the table above says so.
2. "Coverage gate for lines, statements, functions and branches: **95%** (recommended) / **100%** / other?"
3. Existing code with few tests: how to start (see "Existing projects").

## Install

| Runner | Dev dependencies | Config from templates | Scripts |
|---|---|---|---|
| vitest | `vitest @vitest/coverage-v8 @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @testing-library/dom @types/node@>=22` | `testing/vitest.config.mts`, `testing/vitest.setup.ts` → root | `"test": "vitest run"`, `"test:coverage": "vitest run --coverage"`, `"test:watch": "vitest"` |
| jest | `jest jest-environment-jsdom jest-fixed-jsdom @types/jest @testing-library/react @testing-library/user-event @testing-library/jest-dom @testing-library/dom` | `testing/jest.config.mjs` (uses `next/jest`), `testing/jest.setup.ts` → root | `"test": "jest"`, `"test:coverage": "jest --coverage"`, `"test:watch": "jest --watch"` |

Existing runner: merge only the missing pieces into its config (alias `@`, setup file, coverage include/exclude, thresholds); do not replace the config.

**Jest: convert the template tests after copying them.** They are written for vitest but avoid vitest-only APIs, so the conversion is a rename. Run:

```bash
node <skill>/scripts/vitest-to-jest.mjs src
```

It removes `import … from "vitest"`, turns `vi.*` into `jest.*` and `@vitest-environment` into `@jest-environment`, and reports (exit 2) any API without a Jest equivalent instead of guessing. Tested: the templates reach 100% on Jest 30 too.

Notes from real installs (Next 16.5):
- vitest 5: create-next-app pins `@types/node@^20`; vitest 5 needs `^22` or newer. Bump it to the project's Node major (≥22) in the same install.
- Jest: plain `jest-environment-jsdom` has no `fetch`/`Response`; `jest-fixed-jsdom` adds them. Jest reads `@jest-environment` only from a `/** */` block comment, so templates use that form.
- Add `coverage/**` to ESLint `globalIgnores` (the HTML report contains `eslint-disable` comments that produce warnings) and keep `/coverage` in .gitignore.

## Writing tests that run on both runners

The templates follow these, and new tests should too (it keeps a later switch cheap):
- Mock variables used inside a `vi.mock` factory are named `mock…` and read lazily (arrow or getter), because the mock call is hoisted above them: `vi.mock("@/config/env", () => ({ get env() { return mockEnv; } }))`. No `vi.hoisted`.
- Env: set and delete `process.env` keys, restore the original object in `afterEach`. No `vi.stubEnv`.
- Globals: assign `globalThis.fetch = fetchMock`, restore in `afterEach`. No `vi.stubGlobal`.
- Environment per file: `/** @vitest-environment node */` (block comment).
- Matchers: `toHaveBeenCalledTimes(1)`, not `toHaveBeenCalledOnce()`.
- Server vs browser branches: one test file per environment instead of mocking `isServer`.

Files from templates:
- `vitest.config.mts` or `jest.config.mjs` (project root): alias `@` → `src`, jsdom, setup file, `clearMocks` + `restoreMocks`, coverage include `src/**/*.{ts,tsx}`, thresholds = chosen number.
- `vitest.setup.ts` or `jest.setup.ts` (root): jest-dom matchers, `server-only` mocked, `matchMedia` / `ResizeObserver` stubs for UI libraries.
- `src/test/render.tsx`: `renderWithQuery`, `renderHookWithQuery` (QueryClient with the app's `queryDefaults`, no retries), `jsonResponse`.
- A `*.test.ts(x)` next to every template file (they reach 100% on the templates, on vitest and on Jest).

## Rules to write (docs/conventions/testing.md, short pointer in AGENTS.md)

1. **Every new or changed source file ships with its test in the same change.** Test file next to the source: `x.ts` → `x.test.ts`.
2. **Order of work:**
   - **Test first (TDD)** for logic: schemas, server data functions, Server Actions, Route Handlers, hooks, utilities. Write the failing test (red), write the code until it passes (green), then clean up (refactor).
   - **Bug fix: a failing test that reproduces the bug comes first**, then the fix. The test stays as the regression guard.
   - **UI (components, pages, layouts): code first, test right after in the same change.** Markup changes too often during the work for tests-first to pay off.
3. **`npm run test:coverage` must pass before a task is done.** It fails below {N}% for lines, statements, functions or branches.
4. **Never add to `coverage.exclude` (vitest), `coveragePathIgnorePatterns` / `!` entries in `collectCoverageFrom` (Jest), `/* v8 ignore */` or `istanbul ignore` to reach the number.** If code cannot be tested, it is designed wrong: move logic out of the untestable part. Allowed exclusions are already in the config (tests, `*.d.ts`, `src/test/**`).
5. Test behavior a user or caller sees, not implementation details. Each test name says the behavior.
6. Cover the unhappy paths: no session (401), invalid input, backend error, empty list, loading state. Branch coverage counts them.
7. Mock at the boundary only: `fetch`, `next/headers`, `next/cache`, `next/server` `connection`, `@/config/env`, and the module one layer down. Do not mock the unit under test.

## Patterns by file type (all used in the templates)

| File | How to test |
|---|---|
| Pure function, schema | Direct calls; valid and invalid input |
| `lib/api/http.ts`, `server-client.ts` | `globalThis.fetch = fetchMock` (restore after); return `jsonResponse(...)`; assert URL, method, headers, body, error mapping |
| Module that reads env at import | `vi.resetModules()` + set/delete `process.env` keys + dynamic `import()`; restore `process.env` after |
| Server data function (`features/*/server`) | `vi.mock("@/lib/api/server-client")`; assert path and schema |
| Server Action | Mock `requireSession`, the data function, `next/cache`. Test: success, no session (data untouched), invalid input, unexpected error (safe message, nothing sensitive logged) |
| Route Handler | `/** @vitest-environment node */`; call `GET(new NextRequest(url))`; assert status and JSON; mock session + data function |
| Async Server Component | `render(await Component(props))`; mock its data function and heavy children |
| Page with Suspense | Mock the async section with a sync stub; render the page |
| Root layout (`<html>`) | `/** @vitest-environment node */`; `renderToStaticMarkup(<RootLayout>…)`; mock providers |
| `error.tsx` | Render with a fake error and `retry` spy; assert safe text and retry click |
| Client component | Testing Library + `userEvent`; mock its hooks to drive every state (loading, empty, error, pending) |
| TanStack hook | `renderHookWithQuery`; mock `http`; assert data, key, invalidation |
| Hook with timers | `vi.useFakeTimers()` + `act(() => vi.advanceTimersByTime(ms))` |
| Provider | Render a probe child that uses the context |
| Branch on `isServer` | Two files: `x.test.ts` (jsdom = browser) and `x.server.test.ts` with `/** @vitest-environment node */` |

## Existing projects (code without tests)

A 95% gate on day one fails CI. Offer:

| Option | How | When |
|---|---|---|
| **A. Gate new code, ratchet the rest** (recommended) | Global thresholds = current numbers (run coverage once, round down). vitest: `thresholds.autoUpdate: true` so they only go up; per-folder 95% for new code: `thresholds: { "src/features/**": { lines: 95, … } }`. Jest: same idea with `coverageThreshold: { global: {…current}, "./src/features/": { lines: 95, … } }`; raise `global` by hand when numbers go up | Big legacy codebase |
| B. Gate everything now | Global {N}% and write the missing tests first | Small codebase, team agrees to spend the time |

Record the choice and the current numbers in stack-decisions.md. Never lower a threshold to make CI pass.

## CI

Suggest (do not add without asking) a CI step: `npm ci && npm run lint && npm run typecheck && npm run test:coverage && npm run build`.
