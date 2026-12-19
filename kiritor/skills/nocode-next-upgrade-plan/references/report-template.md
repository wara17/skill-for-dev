# Upgrade plan report template (Next.js)

Write in the user's language; keep code, paths, versions and commands as they are. Every finding cites `path:line` or the package. Mark facts from the official guides you read with the source; mark the rest "from the skill's rules, not checked against the guide".

```markdown
# Upgrade plan: Next <from> → <to>, React <from> → <to> (<app>)

Router: <app / pages / both> · Package manager: <npm/pnpm/yarn/bun> · Online lookups: <yes / no> · try-build: <done / not run>

## 1. Summary
<3–5 sentences: target and why, number of steps, blockers, biggest behaviour change (caching), size.>

## 2. Current → target
| Item | Current (file) | Target | Must change? |
|---|---|---|---|
| next | 14.2.3 (package-lock) | 16.x | yes |
| react / react-dom | … | 19.x | yes |
| Node.js | 18 (Dockerfile:1), 20.11 (.nvmrc) | ≥ 20.9 everywhere | yes, align |
| TypeScript | … | … | … |

## 3. Blockers
- <package with no version accepting the target; replacement; effort>

## 4. Libraries
| Package | Now | Needed | Why | Effort |
|---|---|---|---|---|

## 5. Steps
### Step 1: Node 20 everywhere (.nvmrc, Dockerfile, CI, hosting)
### Step 2: Next 15 + React 19
- Versions: next, react, react-dom, @types/react, eslint-config-next, …
- Codemods: `npx @next/codemod@canary upgrade 15`, …
- Code to touch: `path:line` …
- Caching decisions: routes whose data must stay cached (list) → add `cache`/`revalidate`
- Done when: tsc, lint, tests, build, routes checked (list)
### Step 3: Next 16 …

## 6. Code changes by area
| Area | Rule | Hits | Files | Effort | Step |
|---|---|---|---|---|---|

## 7. Risks
- 🔴 <behaviour changes tests may not catch: caching defaults, bundler switch, proxy runtime, auth cookies>
- 🟡 …

## 8. Test plan
- Per step: typecheck, lint, unit, build output (static vs dynamic routes compared with before), e2e or manual pass of: <routes>, auth flows, forms/Server Actions.

## 9. Size
<S / M / L / XL per step and total, with what drives it.>

## 10. Unknowns
- <monorepo packages not scanned, private packages, libraries without peerDependencies, hosting platform constraints>
```
