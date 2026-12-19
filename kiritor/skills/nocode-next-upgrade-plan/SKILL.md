---
name: nocode-next-upgrade-plan
description: "Plan a Next.js / React / Node.js / library upgrade in a Next.js app (App or Pages Router, npm/pnpm/yarn/bun) without editing anything. Reads the installed Next, React, TypeScript and every dependency (lockfile), the Node version from .nvmrc, engines, Dockerfile and CI, picks or takes a target, then reports the steps (one major at a time), the Node/React/TypeScript the target needs, libraries that block or must move (antd + React 19, next-auth, Testing Library, enzyme, react-query v3, styled-components, eslint, @types/react, ...), with --online whether each package's installed and latest versions accept the target in peerDependencies, the code, config, scripts and files that break or change behaviour with path:line (async params/cookies, fetch and GET caching, middleware → proxy, next lint, Turbopack vs webpack config, parallel route defaults, React 19 removals), official codemods, risks, a test plan and a size per step. Optional try-build in a temporary worktree. Use for \"อัปเกรด next\", \"ขึ้น next 15 / 16\", \"ขึ้น react 19\", \"อัป lib ตัวนี้กระทบอะไร\", \"upgrade plan\", \"is antd ready for React 19\". Spring Boot uses nocode-kt-upgrade-plan."
argument-hint: "[next=<major>] [react=<major>] [node=<version>] [lib=<package>] [online] [try-build] [save] [app=<dir>]"
---

# Next.js Upgrade Plan (no code)

Goal: before anyone bumps a version, the user knows **where they are, where to go, which packages block it, what in the code breaks or behaves differently at each step (with `path:line`), how to do it in safe steps, how to test each step and how big it is**.

Talk to the user in their language (Thai if they write Thai). Keep code, paths, versions, package names and commands as they are.

Flow: **Target → Scan (script) → Official guides → Libraries & peers → Code → Steps → (try-build) → Risks & tests → Size → Report → (Save)**.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Hard rules

- **No changes in the user's tree.** Never edit `package.json`, lockfiles, config or code; never run `npm install`/`pnpm`/`yarn`/`bun`, build, commit or check out there. Allowed: reading files, read-only git, `<skill>/scripts/next-upgrade.mjs` (with its rules in `<skill>/scripts/next-rules.mjs` and `<skill>/scripts/versions.mjs`, a copy shared with `nocode-kt-upgrade-plan` and kept identical by a test), and fetching public guides and npm metadata.
- Codemods are **commands for the user**, never run here.
- `try-build` only in a temporary `git worktree` (step 6), removed afterwards.
- Never print env values: names only.
- Separate **fact** (official guide you read, npm metadata, compiler output from try-build) from **rule** (the skill's table) from **guess**.

## 0. Arguments and target

| Argument | Meaning |
|---|---|
| none | Scan, then propose a target: the newest major the blockers allow (with `online`, the latest on npm), and the route. Ask once to confirm before the long work. |
| `next=16` | Target Next major (or version). |
| `react=19`, `node=22` | Target React major / Node version (otherwise the minimum the Next target needs; Pages-only apps may keep React 18 on Next 15). |
| `lib=<package>` | A single package upgrade: where it is imported, installed vs latest, peerDependencies, breaking changes in its release notes that touch this code, what must move with it. Next stays unless needed. |
| `online` | Read npm metadata (`registry.npmjs.org`): latest Next, and peerDependencies of each package's installed and latest versions. Strongly recommended. |
| `try-build` | Install and build on the target in a temporary worktree (step 6). |
| `save` | Write the report to `.task/{slug}-upgrade.md`. |
| `app=<dir>` | Monorepo: the Next app folder (the one with `next.config.*`). Run once per app. |

Ask only what is needed: the hosting platform and its Node version (Vercel project setting, container image) if not visible in the repo.

## 1. Context

Read, if present: `AGENTS.md` and `docs/conventions/*.md` (from `next-js-starto`), `docs/codebase/CODEBASE.md`, CI workflows, Dockerfiles, the hosting config (`vercel.json`, `netlify.toml`), and in a monorepo the workspace root `package.json` (shared versions, overrides/resolutions).

## 2. Scan (script)

```bash
node <skill>/scripts/next-upgrade.mjs <app-root> [--next <major>] [--react <major>] [--node <version>] [--lib <package>] [--online] [--json]
```

It prints:
- **Current**: next/react/typescript (installed version from the lockfile, else the range), Node from `engines`, `.nvmrc`, `.node-version`, `.tool-versions`, Dockerfiles and CI; router type, config file, package manager.
- **Target and steps**, with a warning when the target is newer than the skill's table.
- **Required versions** ✅/❌ (Node, React, TypeScript).
- **Libraries**: rules for known blockers and required majors (from `<skill>/scripts/next-rules.mjs`).
- **peerDependencies vs target** (with `--online`): ✅ installed accepts, ✅? only latest checked, ⬆️ upgrade needed, ⛔ even latest does not accept (blocker), ? not on npm (private or renamed).
- **Code, config and files to change**: rules between the current and target majors with hits, 🔴 removed / 🟡 behaviour / ⚪ deprecated, and the fix. Sync request APIs are reported until 16 even when already on 15.
- **Codemods** for the steps, filtered to those whose rule fired.

It reads files with regexes (aliases, re-exports, generated code not followed). Treat every line as a lead and read the files yourself.

## 3. Official guides

For each step read the official upgrade guide and, for React 19, the React upgrade guide (sources in `references/next-upgrade.md`; the markdown in the Next repo is easiest to fetch). Confirm the rules and add what they do not cover for **this** app. If a page cannot be fetched, say so and continue from the rules.

## 4. Libraries and peers

For every ⛔ / ⬆️ / ? package and every library rule that fired:
- Which version accepts the target (peerDependencies, release notes); whether it is a **blocker** (no version: replace, wait, or a temporary override with the risk named).
- What changes in its API for this code: find usages (`git grep -n "from '<pkg>"`) and list them.
- Packages that must move together (`eslint-config-next` and `@next/*` with `next`; `@types/react*` with `react`; antd with its React 19 patch).
- Packages with no React/Next peer can still break (they may use removed React APIs): check the ones that render UI.

With `lib=<package>` this section is the main report.

## 5. Code, config, files

Confirm each 🔴 and 🟡 hit by reading the file. Group by area: request APIs (params, searchParams, cookies, headers), caching and data fetching, routing (middleware/proxy, parallel routes), config, build tooling (Turbopack/webpack, lint), images, React 19, tests. For each: what to change, an example from this codebase, effort, step, and whether a codemod covers it. Look for what regexes cannot see:
- Pages and route handlers whose data must stay cached after the caching defaults change: list them with the option to add.
- Auth: cookies read in proxy/middleware, server actions and route handlers; session libraries' support for the target.
- Webpack-only plugins or loaders (SVGR, MDX, aliases) that need a Turbopack equivalent.
- `generateMetadata` / `generateStaticParams` using `params`.

## 6. `try-build` (optional)

Only with `try-build`. In a temporary worktree (`git worktree add <scratchpad>/kiritor-upgrade-<short-sha> HEAD`), and only there:
1. Bump the versions for the **first step only** with the project's package manager (`npm install next@15 react@19 react-dom@19 ...` / `pnpm add ...`), using the lockfile manager the repo uses.
2. Optionally run the codemods for that step there, to see how much they fix.
3. Run `tsc --noEmit`, the lint script, the test script, and `next build`. Record errors: they are the exact list for that step. Compare the build output's route table (static ○ / dynamic ƒ) with a build of the current version if time allows.
4. `git worktree remove --force <path>`, even on failure.

If install needs private registry credentials or the network refuses, stop and list it as a limit. Never change the user's tree.

## 7. Steps

Runtime first (Node everywhere), then one Next major per step with React and the packages that follow it, blockers resolved before the step that needs them. Each step: versions, codemods, manual code changes, caching decisions, and **done when** (typecheck, lint, tests, build, routes and flows checked).

## 8. Risks, tests, size

- Risks 🔴 / 🟡 with the reason (caching changes nobody tests, bundler switch, proxy runtime, auth cookies, hydration from React 19 changes, third-party UI kits). Same tags as `dev-workflow`.
- Test plan per step: which routes to check (pages, route handlers, server actions — find them with `nocode-next-change-review`'s route listing or the build output), auth flows, forms, images, and the static/dynamic route table compared with before.
- Size per step S/M/L/XL with what drives it.

## 9. Report, self-check, save

Use `references/report-template.md`. Target 100–250 lines.

Self-check:
1. Current versions are the installed ones when a lockfile exists, with the source; conflicting Node versions are called out.
2. Every ⛔ package has a plan.
3. Every 🔴 hit was read and the fix applies here; caching changes are listed per route.
4. Each step has a "done when".
5. Facts from official guides and npm are marked with their source; rule-only items are marked as such.
6. No env value appears; `git status --porcelain` is unchanged.

Show the full report in chat. With `save`: write `.task/{slug}-upgrade.md` (ask before overwriting; never commit it). Hand-off: `dev-workflow` implements one step at a time using the report; after each step, `nocode-next-change-review` checks what changed and which routes to test.

## What this skill does not do

Change versions or code; install, build or run codemods in the user's tree; check CVEs (suggest `npm audit` / `pnpm audit` or the GitHub dependency graph); plan Spring Boot upgrades (`nocode-kt-upgrade-plan`).
