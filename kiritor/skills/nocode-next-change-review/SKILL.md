---
name: nocode-next-change-review
description: "Review a change already made in a Next.js repo (App or Pages Router, TypeScript or JavaScript) against the code before it, without editing anything. Compares the base branch with this branch, a commit or range, or uncommitted work, then reports what was added, which old exports were touched and whether existing pages still work (importers not updated, removed exports still imported, weakened tests, lowered coverage gates), which routes to test (pages, route handlers, server actions, middleware; layouts expanded to every page under them) and whether tests cover them, route contract changes, server/client boundary problems, rendering and cache changes, env vars, dependency upgrades, better/worse by axis, completeness against the requirement / AC, fixes and a merge verdict. Read-only: writes only the report, and only with `save`. Use for \"review my Next changes\", \"เทียบกับของเดิม\", \"แก้แล้วหน้าไหนพัง\", \"ต้องเทสหน้าไหน route ไหน\", \"ทำครบไหม\", \"check my branch before PR\". Next.js only; Kotlin uses nocode-kt-change-review."
argument-hint: "[branch | commit=<sha>|<a>..<b> | wip | wip-only | pr=<n>] [base=<ref>] [app=<dir>] [run-checks] [save] [requirement text | JIRA-KEY]"
---

# Next.js Change Review (no code)

Goal: after a change is written, the user knows **what changed compared with before, whether any page, route or action that used to work is now broken, which routes to test, what is risky or missing, and what to fix before merge**, each point with `path:line`.

Talk to the user in their language (Thai if they write Thai). Keep code, paths, commands and identifiers as they are.

Flow: **Range → Context → Scan → Old code still works? → Routes to test → Next-specific checks → Better/worse → Complete? → Risks & fixes → Verdict → Report → (Save)**.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Hard rules

- **No code changes.** Never edit, create, delete, stage, commit, stash, reset or check out anything in the user's working tree, and never run `npm install` there. Allowed: reading files, read-only git (`diff`, `log`, `show`, `merge-base`, `status`, `fetch` into a new ref), and `<skill>/scripts/next-review.mjs`.
- Fixes are **suggestions in the report**, never applied.
- Checks (typecheck, lint, tests, build) run only with `run-checks`, and only in a temporary `git worktree` (step 4b). Never start the dev server against real services.
- Never print env values: report variable names only. Never open `.env.local` or other real env files except to list key names.
- Every finding cites `path:line`. What you could not confirm goes under limits.

## 0. Pick what to compare

Same modes as `nocode-kt-change-review` (the script shares `<skill>/scripts/git-range.mjs` with it):

| Argument | Compares | Use when |
|---|---|---|
| `branch` | merge-base(base, HEAD) ↔ HEAD | the branch is done, before a PR |
| `commit=<sha>` / `commit=<a>..<b>` | `<sha>^` ↔ `<sha>`, or `<a>` ↔ `<b>` | one commit or a range |
| `wip` | merge-base(base, HEAD) ↔ working tree (committed + uncommitted + untracked) | mid-work, everything so far |
| `wip-only` | HEAD ↔ working tree | only what is not committed yet |
| `pr=<n>` | the PR's base ↔ its head | reviewing a PR |

"Before" is the **merge-base**, not the tip of the base branch. Base is found from `origin/HEAD`, then `main`, `master`, `develop`; `base=<ref>` overrides.

No argument: run in `auto` mode. It picks `wip-only` or `branch`, and prints `NEEDS_CHOICE` when both apply: ask once, options in this order: **wip (recommended)**, branch, wip-only. `NOTHING_TO_REVIEW`: say so and stop.

`pr=<n>`: `gh api repos/{owner}/{repo}/pulls/<n>` for base and head. If the head is the current branch, use `branch` with `base=origin/<base ref>`. Otherwise `git fetch origin pull/<n>/head:kiritor-review-pr-<n>` (no checkout) and `commit=<merge-base>..kiritor-review-pr-<n>`; importers then come from the current checkout, so say so in limits. Tell the user the local ref was created.

Monorepo: run the script on the Next app folder (the one with `next.config.*`), or pass `app=<dir>` when the app router folder is not `app/` or `src/app/`. If several apps changed, review each.

## 1. Context

Read, if present:
- `AGENTS.md` and `docs/conventions/*.md` (written by `next-js-starto`): structure, import boundaries, data fetching, auth/security, UI adapter, testing and coverage gate, MFE. These are the convention baseline for step 7.
- `docs/codebase/CODEBASE.md` (from `next-js-starto` or `codebase-summary-nextjs`).
- `.task/{slug}-ac.md` (from `dev-workflow`) and `.task/{slug}-ia.md` if an IA exists.
- The requirement: the user's message, a Jira key (`requirement-version-resolver` if installed), or the PR description.

## 2. Scan (script)

```bash
node <skill>/scripts/next-review.mjs <app-root> [--mode auto|branch|commit|wip|wip-only] [--base <ref>] [--commit <sha>|<a>..<b>] [--app <dir>]
```

It resolves imports (relative, `index`, `.js`→`.ts`, `tsconfig`/`jsconfig` `paths`) and prints:
- the compared range and changed files with their Next kind (page, layout, route-handler, server-action, middleware, client-component, component, hook, lib, test, env, package, next-config, test-config) and route,
- **old code touched**: top-level declarations whose signature or body changed, or that stopped being exported, with importers (through re-exports and namespace/dynamic imports) and the importers this change **did not update**,
- **removed declarations** still imported,
- **routes to test**: `[direct]` when the entry file is changed or imports the touched export, `[possible]` when reached further up the import graph or through a layout (expanded to every page under it), with tests that import the entry or name its path, or `NONE`,
- pages, route handlers and methods added/removed, server actions changed (validation, auth check, revalidate found or not), middleware/proxy and its `matcher`, `next.config`,
- **server/client boundary**: directive changes, client files reading non-`NEXT_PUBLIC_` env, client files importing server-only modules (directly or through a module that imports `server-only`), non-async exports in `'use server'` files, actions without validation or auth,
- **rendering and cache**: pages now calling `cookies()`/`headers()` (become dynamic), route segment config (`dynamic`, `revalidate`, ...), `fetch` cache options, TanStack Query keys, `metadata` export,
- env var names added/removed/newly read, `package.json` dependency changes (major/minor/patch, core packages, loose versions),
- tests weakened (deleted, fewer tests, assertions removed, `.skip`/`.only` added), tests added, coverage gate lowered or bypassed (thresholds, `exclude`, ignore pragmas).

It is a regex parse, not the TypeScript compiler. Treat every line as a lead, and read the real diff (`git diff <from> <to> -- <file>`) for every changed source file.

## 3. Old code: does existing behaviour still work?

For each old declaration touched or removed:

1. Read before and after (`git show <from>:<file>`): props or parameters, return shape, thrown errors, null/undefined handling, side effects (fetch, mutations, cookies, redirects), cache behaviour, rendered output that tests or users rely on.
2. **Intended or not**: traced to the requirement, an AC item or the IA, or else an unintended regression.
3. Importers listed as "NOT updated" and removed exports still imported are ❌ until shown otherwise; confirm each by reading (TypeScript would fail to compile; JavaScript fails at runtime).
4. Tests: is there a test that imports it, and was that test weakened in this diff?

Use `references/next-review-axes.md` "Regression checks" for Next/React traps. Verdict per declaration: ✅ / ⚠️ / ❌ with the fix.

### 4b. `run-checks` (optional)

Only with `run-checks`, only for `branch`, `commit` and `pr` (uncommitted work cannot be copied into a worktree without touching the user's tree; for `wip` modes say so).

1. `git worktree add <scratchpad>/kiritor-review-<short-sha> <to>`; install with the project's lockfile manager there only (`npm ci`, `pnpm install --frozen-lockfile`, `yarn install --immutable`, `bun install --frozen-lockfile`).
2. Run what the project defines, in this order, recording each result: `tsc --noEmit` (or the `typecheck` script), `lint`, `test:coverage` (or `test`), `build`. TypeScript errors are the exact list of broken importers: map each to the change that caused it.
3. **Old tests on new code:** in the worktree only, `git checkout <from> -- <test files and folders>` and run the tests again. Old tests that fail show behaviour that changed; match each to an intended change or flag it.
4. `git worktree remove --force <path>` at the end, even on failure.

If install or build needs network or secrets that are missing, stop that step and list it as a limit.

## 5. Routes to test

Confirm each line of the script's "Routes to test" by reading the entry file. Per route: path (page) or method + path (route handler), why it is affected, `direct`/`possible` after reading, tests that cover it, and **what to test**: the case the change targets, the states the page had before (loading, empty, error, not found, unauthorized) so a regression would show, mobile/desktop if layout or UI changed, and auth/redirect if middleware or session code changed. Include new pages and handlers, server actions changed (test the form or caller), and every route the middleware `matcher` now covers or no longer covers. Pages or handlers removed are breaking: links, bookmarks, external callers.

## 6. Next-specific checks

Walk `references/next-review-axes.md` "Next.js checklist" against the changed files: server/client boundary, data fetching and caching, server actions, route handlers, middleware/proxy and auth cookies, layouts and boundaries (`loading`/`error`/`not-found`), metadata/SEO, env and config, dependencies (major Next/React upgrades: read the upgrade guide), bundle size of client components, accessibility of changed UI, MFE contracts when `docs/conventions/mfe.md` exists. Report only items that apply.

## 7. Better or worse?

Score each axis in `references/next-review-axes.md` as ดีขึ้น / เท่าเดิม / แย่ลง / ไม่เกี่ยว, with evidence for anything but เท่าเดิม. Convention fit is judged against `AGENTS.md` / `docs/conventions/` when they exist. Keep problems that were already there before this change in a separate list.

## 8. Complete?

- **AC / requirement:** each item done (where) / partly / not done.
- **IA vs actual** when an IA file exists: missing, extra, IA risks handled or not.
- **Loose ends:** `TODO`/`FIXME` added, `console.log` left, commented-out code, new exports nobody imports, new env vars missing from `.env.example` or the env schema, new pages without `loading`/`error` where siblings have them.

## 9. Risks, fixes, verdict

Score risks with `references/risk-rubric.md` (Next.js version), each with the rubric reason. For every ❌ and ⚠️ give a concrete fix (file, what to change, short example). Order: must fix before merge, should fix, nice to have.

Verdict: **พร้อม merge** / **แก้ก่อน merge** (must-fix list) / **ควรทำใหม่หรือแยกงาน** (why).

## 10. Report, self-check, save

Use `references/report-template.md`. Target 80–200 lines.

Self-check:
1. The first line says exactly what was compared.
2. Every ❌ has an importer, route or test that proves it, and a fix.
3. Every route in "Routes to test" was confirmed by reading.
4. No env value appears anywhere in the report.
5. `git status --porcelain` is unchanged (only the report is new, with `save`).

Show the full report in chat. With `save`: write `.task/{slug}-review.md`; ask before overwriting; never commit it. Without `save`: offer it in one line.

## What this skill does not do

Edit code, tests or config; apply fixes; install packages or run anything in the user's tree; run checks without `run-checks`; open the app in a browser; check services or repos outside this one (listed as limits); review Kotlin (`nocode-kt-change-review`).
