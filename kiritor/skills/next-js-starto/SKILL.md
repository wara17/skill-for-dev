---
name: next-js-starto
description: "Set up or refresh one shared set of AI coding rules for a Next.js repo: reads the project, shows a Stack Decision table (UI library, data fetching, TanStack Query, Server Actions, auth/BFF, forms, validation, state, testing with a coverage gate), asks only what it cannot detect, then writes AGENTS.md, CLAUDE.md, Copilot pointer, docs/codebase/CODEBASE.md, docs/codebase/STRUCTURE.md and docs/conventions/*, plus optional starter code. Run once per project, and again when the stack changes. `codebase` refreshes only CODEBASE.md (replaces codebase-summary-nextjs). Use for requests like \"next-js-starto\", \"set up Next.js conventions\", \"วางกฎโปรเจกต์ Next\", \"เริ่มโปรเจกต์ next\", \"ทำ AGENTS.md\", \"refresh conventions\", \"summarize codebase\", \"update CODEBASE.md\". Before project-wide work, run `codebase` if CODEBASE.md is missing or older than 2 weeks."
argument-hint: "[codebase] [claude|copilot|both] [new|existing|refresh]"
---

# Next.js Starto

Goal: after this skill runs, every later AI task in this repo (any skill, Claude or Copilot) reads the same short rules and writes code the same way.

Talk to the user in their language. Write the rule files in English (clear for every AI tool), unless the user asks otherwise.

Flow: **Scan → Decide (table) → Confirm → Write → Verify → Report.**
Never edit or create project files before the user confirms the plan in step 3.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

Two jobs, two kinds of file: `docs/codebase/CODEBASE.md` and `STRUCTURE.md` say what the code *is* and may be regenerated whenever stale; `docs/conventions/` and the AGENTS.md block say how code *should be written*: team decisions, changed only in a full run or a confirmed `refresh`, never in `codebase` mode.

## 0. Arguments and mode

- `codebase`: only generate or update `docs/codebase/CODEBASE.md` with `references/codebase.md` (step 1 scan, then write and verify that file). No questions, no confirmation, no convention changes. Run it automatically before project-wide work when CODEBASE.md is missing or older than 2 weeks.

- Target: `claude`, `copilot` or `both`. **Default `both`; do not ask.** Content lives in AGENTS.md only, so both costs nothing.
- Mode: detect it, do not ask.
  - **new**: no package.json, or a fresh scaffold with no feature code.
  - **existing**: real code, no `<!-- BEGIN:kiritor -->` block in AGENTS.md.
  - **refresh**: AGENTS.md already has the kiritor block. Re-run the scan, show only what changed, keep user edits. After an upgrade, compare the Next version recorded in `stack-decisions.md` with the scan, and propose the rule changes for every gate that opened in between (for example `await params` from 15, `proxy.ts` from 16). Ask before changing them.

## 1. Scan (read-only)

Run the detector first, it is fast and never prints secret values:

```bash
node <skill>/scripts/detect-stack.mjs <project-root>
```

Then read what the script cannot judge: package.json, tsconfig, next.config.*, the folder tree (2 levels), 2–3 representative feature files, existing AGENTS.md / CLAUDE.md / .github/copilot-instructions.md / docs/codebase/* / docs/conventions/*.

### Version first

The same skill serves old and new apps, so every rule is chosen for **this app's versions**. The scan's `## Versions` block reads the installed Next and React versions from the lockfile (the range in package.json is the fallback), names the era, and marks each gate ✅ / ⛔ / ❔. Use `references/version-gates.md`:
- **Version known:** write the rules of that era. Examples: no `await params` on 13–14; explicit `cache: 'no-store'` on 13–14 because fetch is cached by default; `useFormState` on React 18; `middleware.ts` below 16. Version-gated lines in the written docs name their version ("Next 15+").
- **Version unknown** (❔): ask before building the table. In `codebase` mode, write "Next.js: unknown" and add a Watch out line.
- **Newer than the table:** read the newer upgrade guide; add what changed as TODO rows.
- **Starter code** follows the scan's `starter code` line: offer it as written on 16, adapt it on 15, and below 15 write rules only.
- Node: compare the minimum the scan shows with the repo's `engines` / `.nvmrc`. A mismatch is ⚠️.

Version truth: if `node_modules/next/dist/docs/` exists, it holds the docs for the *installed* Next version. Read the relevant page there (fetching-data, mutating-data, caching, data-security, proxy) before stating any Next API rule. Your training data may be older than the project. Never invent versions, commands or libraries; mark unknowns `TODO`.

Monorepo (scan shows `monorepo: yes`): ask which app to set up (list the Next apps found), run the whole flow for that app with its folder as project root, and write the files there. Shared rules for all apps (MFE contract, theme) go into one shared doc that each app's AGENTS.md links to.

Micro-frontend (scan shows MFE signals, or the user says so): load `references/mfe.md`, add its rows to the table, and ask its questions together with the other ❓.

Not App Router (Pages Router only): say so, write only the generic parts (structure, clean code, UI), and mark data-fetching rules `TODO: Pages Router`. Both routers: new code goes in `app/`; say so in the rules.

## 2. Decide: show the Stack Decision table

Build the table from `references/decision-matrix.md`. One row per topic. Columns: **Topic | Found | Recommended | Status**. Status icons:

- ✅ keep what exists · ⚠️ problem, propose a change · ❓ user must choose · ➕ suggest adding · ➡️ hand off to another skill · ⏭️ not used

Rules for the table:
- Prefer what the project already uses. Only mark ⚠️ with a concrete reason (security, duplication, a pattern that breaks the chosen rules).
- Mixed patterns (for example 12 files import `antd` directly, 3 use `@/ui`): show the counts and mark ❓. Never pick for the user.
- Security findings from the scan (token in localStorage, secret-looking `NEXT_PUBLIC_` names, auth only in proxy) are always ⚠️ and always listed, even if the user did not ask.
- UI: detect the library; load only the matching adapter from `references/ui/adapters/`. If none is detected on a new project, ask with the options in `references/ui/ui-core.md`. If the library has no adapter, use ui-core only and ask the user for 3–5 key rules.
- Ant Design: also resolve **theme** (central theme file, recommended, no question needed) and **import policy** (flexible / strict; ❓ unless the code or AGENTS.md already shows it). See `references/ui/adapters/antd.md`.
- Testing: always a row. Use the unit runner the project already has (`testRunner.unit`: vitest or jest; Playwright/Cypress are e2e and do not count). Only when there is none (or both) ask which runner: vitest (recommended) or jest. Ask the coverage gate (95% recommended, or 100%) and, for existing code with few tests, the rollout option. Jest: copy the template tests, then run `node <skill>/scripts/vitest-to-jest.mjs src`. See `references/testing.md`.
- Starter code: one row per item in `references/starter-code.md` (API client, query provider, UI provider, example feature, ESLint boundaries). Each is ➕ (create), ✅ (exists, document it) or ❓ (duplicates, choose one).

Then ask **all** ❓ questions in one message, numbered, each with the recommended option first. Wait for answers.

## 3. Confirm the plan

Show: final table, the files to create, the files to change (with what changes), packages to install (if any), and anything marked TODO. Wait for an explicit yes. Installing packages always needs this yes.

## 4. Write

Read `references/output-files.md` for exact file contents and layout. Summary:

| File | Content |
|---|---|
| `AGENTS.md` | Short core rules inside `<!-- BEGIN:kiritor -->…<!-- END:kiritor -->`. Keep every other block (for example Next's own `nextjs-agent-rules` block) untouched. |
| `CLAUDE.md` | First line `@AGENTS.md`. Keep existing content below it. |
| `.github/copilot-instructions.md` | 3-line pointer to AGENTS.md and docs/conventions. Skip if target is `claude`. |
| `docs/codebase/STRUCTURE.md` | Folder tree + placement table (from `references/structure.md`). |
| `docs/codebase/CODEBASE.md` | Project summary (routes, features, data flow, integrations, commands), from `references/codebase.md`. Generate if missing, patch if stale. |
| `docs/conventions/stack-decisions.md` | The final table, each decision's reason, date, Next version. |
| `docs/conventions/data-fetching.md` | From `references/data-fetching.md`, trimmed to the chosen stack. |
| `docs/conventions/auth-security.md` | From `references/auth-security.md`. |
| `docs/conventions/ui.md` | ui-core + the chosen adapter only. Never include rules for a library the project does not use. |
| `docs/conventions/clean-code.md` | From `references/clean-code.md`. |
| `docs/conventions/testing.md` | From `references/testing.md`: tool, coverage gate, rules, patterns by file type. |
| `docs/conventions/mfe.md` | Only for MFE apps, from `references/mfe.md`: style, role, cookie/session ownership, message contract, security rules. |
| Starter code | Only items the user approved, from `assets/templates/`, adapted to the project's alias, folders and libraries. |

Rules while writing:
- Never overwrite. For an existing file, merge; show conflicts and let the user pick.
- Convention docs describe *this* project: remove sections for tools it does not use, replace example paths with real ones.
- Point at real code: if a good existing feature exists, name it as the reference example instead of creating `features/_example`.
- **Size cap:** the kiritor block (from `<!-- BEGIN:kiritor -->` to `<!-- END:kiritor -->`) is **at most 50 lines**. Over that, move details to `docs/conventions/*` and keep one line in AGENTS.md that points there. Add optional lines only when they apply.
- The whole AGENTS.md should stay **at most 100 lines**. If content that was already there (user rules, other tools' blocks) pushes it over, do not cut or move it yourself: list it in the report and propose moving it to `docs/conventions/`.
- In refresh mode, replace only content inside kiritor markers; leave user-written sections alone.

## 5. Verify

- Every path and command named in the written files exists (planned folders labelled "planned").
- Count lines: kiritor block ≤ 50 (fix it if not), whole AGENTS.md ≤ 100 (if not, note it for the report), CODEBASE.md ≤ ~150 per file.
- No env value, secret, host or token in any written file; variable names only.
- Run the project's type check, lint, `test:coverage` and build if starter code or test setup was added. The coverage gate must pass. Report failures honestly; fix only what this skill wrote.
- Dry-run the rules: answer this test prompt using only the written files, and show the answer: *"Add a users page with a searchable table and a delete button. Which files go where, how is the list fetched, how is delete done, which tests are needed?"* If the answer is vague, the rules are vague: fix them.

## 6. Report

Short: mode, final table, files created/changed, AGENTS.md size (kiritor block / whole file, in lines; ⚠️ with a proposal if the file is over 100), commands run and results, open TODOs, and next steps:
- ➡️ rows (for example "run the login skill when the backend auth spec is ready").
- "Uninstall older overlapping skills (nextjs-project-setup, nextjs-antd-setup, codebase-summary-nextjs) once you trust this one, so the AI does not pick two."
- "Re-run `/kiritor:next-js-starto` after changing UI library, auth model or major Next version."

## What this skill does not do

Build feature pages, implement a login flow, migrate existing code to the new rules, or upgrade Next. It writes rules and optional starter code, and it lists migration candidates for the user to schedule.
