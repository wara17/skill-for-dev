# CODEBASE.md: generate and update

Goal: one compact file (about 150 lines at most) that later tasks load instead of re-reading the repo. It describes what the code **is**. Rules on how code *should* be written live in `docs/conventions/` and are only linked from here.

Location: `docs/codebase/CODEBASE.md` (monorepo: inside the app folder). If an old one sits at the repo root, update it there and propose moving it.

## Mode check (first)

- Missing → **Generate**.
- The user asks to regenerate or rescan → **Generate**. Trust the user: small but architectural changes, such as a new auth model in 3 files, are invisible to file counts.
- Exists → read the commit in its header, then run `git diff --name-only {sha}..HEAD` (read-only). More than ~30% of the files in `src/` or `app/` changed, the router or package manager changed, or no git or commit is available → **Generate**. Otherwise → **Update**.

## Generate

Use the scan (`detect-stack.mjs`), then read code to confirm. Do not copy source, do not explain components line by line.

```markdown
# CODEBASE.md
> Last updated: {YYYY-MM-DD}, generated from commit {short sha} by /kiritor:next-js-starto
> Rules for writing code: docs/conventions/ (decisions: docs/conventions/stack-decisions.md)

## Stack
- Next.js {v} ({App Router | Pages | both}{, cacheComponents}) · React {v} · TypeScript {strict?} · {pm}
- UI: {library + theme file} · Data: {Server Components, TanStack Query, SWR…} · Forms/validation: {…} · State: {…}
- Backend: {own DB via … | separate API at env `NAME` (BFF)} · Auth: {model, session storage}

## Structure
{top folders with one-line purpose}. Reference feature: `{path}`.
Details: docs/codebase/STRUCTURE.md

## Routes
{route groups and pages: `/orders` (list, server data), `/orders/[id]` (detail), … ; list every route only if fewer than ~20}
- Route Handlers: {`/api/...` with one-line purpose}
- Server Actions: {feature → action names}
- Proxy / middleware: {what it guards}

## Features
{feature folder → what it does, its server data functions, client hooks, key components}

## Data flow
- Page load: {server function → API client → backend}
- Client data: {TanStack hooks, query keys pattern}
- Mutations: {Server Actions | Route Handlers | service calls}, cache revalidation: {revalidatePath/Tag, invalidateQueries}

## Integrations
- API clients: {`src/lib/api/...` → backend}
- Env variables: {names only, grouped: public `NEXT_PUBLIC_*`, server-only} (never values)
- Other: {analytics, i18n, MFE role…}

## Testing
- {runner + Testing Library + e2e}; coverage gate {N%}
- Run: `{pm} run test` · coverage: `{pm} run test:coverage` · e2e: `{…}`
- Lint/typecheck/build: `{…}`

## Conventions in use (facts, not rules)
- Commit/branch naming: {Conventional Commits | "none observed"}
- Mixed usage: {for example antd direct imports 12 / via @/ui 3}: the decided standard is in docs/conventions/stack-decisions.md

## ⚠️ Watch out
- **{area}**: {risk or ambiguity} → {what to do}
```

Rules:
- Commit: use `git rev-parse --short HEAD` literally. No git → `unknown`, plus a Watch out line: "staleness tracked by date only".
- Mixed or ambiguous facts (both routers, two HTTP clients, two state libraries) go in **Watch out**, never presented as "the" convention.
- Never write env values, secrets, hosts, tokens or user data. Variable names only.

## Large apps (monorepo, or more than ~40 features)

```
docs/codebase/CODEBASE.md            ← overview, links
docs/codebase/summary-{area}.md      ← routes, features and data flow of one area
```

## Update

1. From the `git diff --name-only {sha}..HEAD` list, map files to sections:
   - `app/**/page|layout` → Routes
   - `app/api/**` and actions → Routes
   - `features/**` → Features
   - `lib/api/**` and env files (names) → Integrations
   - `package.json` → Stack and Testing
   - `proxy.ts` / `middleware.ts` → Routes
   - tests → Testing
2. Patch only those sections. Read the changed files, not the whole repo.
3. Bump `Last updated` and the commit in the header every time the file is edited.

## Staleness rule

CODEBASE.md is stale when it is missing, or its `Last updated` date is more than 14 days old. Then run `/kiritor:next-js-starto codebase` before project-wide work. Keep this number in sync with the line in AGENTS.md.
