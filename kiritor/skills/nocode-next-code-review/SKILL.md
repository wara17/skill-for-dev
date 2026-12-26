---
name: nocode-next-code-review
description: "Review Next.js code for security and how it is written (principles, not business logic) without editing anything: is it good or bad, where, why, what to fix and how. App or Pages Router, TS or JS. Works on code as it is (whole app, folder, file, route) or on a change just made (uncommitted, branch, commit, PR). Reports strengths, a grade per axis (security, component design, hooks and state, server/client boundary, data and cache, clean code, types, errors, performance, accessibility, tests), and for each problem path:line, the pros and cons of the current code, the fix with before/after code, the pros and cons of the fix, and effort, then a fix order. Rules follow the installed Next version. Writes only the report, only with `save`. Use for \"review my Next code\", \"is this good code?\", \"โค้ดนี้ดีไหม\", \"รีวิวโค้ด Next\", \"ตรงไหนควรแก้ แก้อย่างไร\", \"เขียนถูกหลักไหม\", \"ข้อดีข้อเสียของโค้ดนี้\". Did a change break pages: nocode-next-change-review. Requirements: nocode-ac-plan."
argument-hint: "[all | <path>... | wip | wip-only | branch | commit=<sha>|<a>..<b> | pr=<n>] [base=<ref>] [app=<dir>] [focus=<axis>,...] [save]"
---

# Next.js Code Review (no code)

Goal: judging **how the code is written**, the user knows **what is good and should stay, what is bad and why, how to fix it, what each fix costs, and what to do first**, each point with `path:line`.

Talk to the user in their language (Thai if they write Thai). Keep code, paths, commands and identifiers as they are.

Flow: **Scope → Context → Scan → Read → Judge → Trade-offs and fixes → Report → (Save)**.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## In scope, out of scope

Two subjects of equal weight: **is it secure**, and **is it well written**. The test for both: would an experienced Next.js/React developer who knows nothing about this business call it safe and well written?

| In scope (how it is written) | Out of scope (what it does for the business) |
|---|---|
| Component split, props, hooks, state placement, server/client boundary | Whether the feature, flow or screen is the right one |
| Fetching, caching and revalidation patterns | Whether totals, statuses, limits or rules are right |
| Names, size, duplication, coupling, folder structure | Whether the requirement / AC is met or something is missing |
| Types, error-handling patterns, tests as code | Which role may do what, wording, currency, display format |
| Security: session and ownership checks present on every entry point, input validation, XSS, CSRF, SSRF, open redirect, secrets, cookies, data exposed to the browser | The access policy itself: which role should be allowed to do what |

- Never report an out-of-scope item as a finding, and never let it affect a grade. Do not ask for the requirement.
- Where business code is badly **written** (rules inside JSX, magic status strings, the same rule in three places), review the writing: where it should live and how to name it. Take the rule itself as correct.
- A missing check is a security finding (anyone can change an id and reach another user's record). What the rule should be is not: if the repo does not show it, name the check needed and leave the rule as a question.
- Fixes keep behaviour the same unless the behaviour is itself the technical defect (race, leak, stale cache). Say so when it changes.
- Something out of scope that looks seriously wrong: one line under "นอกขอบเขต", no analysis.

## Hard rules

- **No code changes.** Never edit, stage, commit, stash, reset or check out anything in the user's tree, and never install packages or run the app there. Allowed: reading files, read-only git, `git fetch` into a new ref, and `<skill>/scripts/code-scan.mjs`. Fixes are suggestions in the report.
- **The script gives leads, not findings.** Report a lead only after reading the code around it. Drop the ones that are fine.
- **No taste.** A finding needs a concrete consequence: who is hurt, when, how. "I would write it differently" is not one. If the project's own conventions choose a pattern, that pattern is right unless it causes harm.
- **Be honest in both directions.** Do not invent problems to fill an axis, and do not praise to soften. "No problem found" is a valid result. Strengths need `path:line` too.
- Never print secret or env values, only names. Never open `.env*` files other than `.env.example`.

## 0. Scope

| Argument | Reviews | Script option |
|---|---|---|
| `all` | the whole app as it is | none |
| `<path>...` | those files or folders (a route like `/orders` → its folder under `app/`) | `--path a,b` |
| `wip` | everything on this branch, uncommitted work included | `--mode wip` |
| `wip-only` | uncommitted work only | `--mode wip-only` |
| `branch` | commits of this branch against the base | `--mode branch` |
| `commit=` | one commit or a range | `--commit` |
| `pr=<n>` | a pull request | `--commit <merge-base>..<fetched ref>` |

No argument: take the scope from the user's words ("what I just did" → a change; "this project" → `all`; a named file → that path). If the words do not say, run `--mode auto`:
- it prints a review: go on with that change, and say `all` is available,
- `NEEDS_CHOICE`: ask once, options in this order: **wip (recommended)**, branch, wip-only, all,
- `NOTHING_TO_REVIEW`, no git repo, or no base branch: review `all`.

`pr=<n>`: get base and head from `gh api repos/{owner}/{repo}/pulls/<n>`, `git fetch origin pull/<n>/head:kiritor-review-pr-<n>` (no checkout), and tell the user this local ref was created.

Monorepo: pass the Next app folder (the one with `next.config.*`) as the root. Several apps and none named: ask which.

Pasted code with no repo: skip the scan, review the paste, and list what cannot be seen (callers, version, config) as limits.

`focus=security,performance,...` limits the axes. A 🔴 found outside the focus is still reported.

## 1. Context

Read, if present: `AGENTS.md`, `CLAUDE.md`, `docs/conventions/*.md` (the baseline for convention fit), `docs/codebase/CODEBASE.md`, `package.json`, `next.config.*`, `tsconfig.json`, ESLint config.

## 2. Scan

```bash
node <skill>/scripts/code-scan.mjs <app-root> [--path <a>,<b>] [--mode auto|branch|wip|wip-only] [--base <ref>] [--commit <sha>|<a>..<b>] [--app <dir>] [--all] [--json]
```

It prints the Next and React versions, numbers, signs of good practice, and leads by severity with a rule id. In a change, `[new]` is on a line the change wrote and `[existing]` was there before. Lists are capped at 8 per rule; use `--all` for a rule you want in full. (`scripts/next-review.mjs` parses modules and imports, `scripts/git-range.mjs` picks the range; both are shared with `nocode-next-change-review`.)

Version unknown: ask which version the app runs before judging anything version-dependent. Never assume the newest.

## 3. Read the code

The scan cannot see design: whether responsibilities, names and boundaries make sense. That is this step, and most of the value.

- **Change or path scope:** read every file in scope in full, plus the files they import from this repo when a judgement depends on them.
- **`all`:** read every file with a high lead; the root layout, `proxy`/`middleware`, session/auth code, the HTTP client, env module; **every** server action and route handler (these are the public entry points); the shared components, hooks and helpers with the most importers (their style is copied everywhere); then two or three complete features from page to backend call. Say in the report which parts were read and which were only scanned.

While reading, walk `references/review-guide.md`: security (section 1) and the writing principles (section 2), then the lead table (section 3: when each lead is real, when it is fine, how to fix it).

## 4. Judge

**Severity** of each confirmed problem, by consequence, not by the script's default:

| Level | Meaning |
|---|---|
| 🔴 ต้องแก้ | Security hole, or breaks a rule of React or Next so it fails or leaks: hooks called conditionally, server code or a secret in the client, public endpoint without a session, ownership or input check, XSS, user data in shared memory or cache |
| 🟡 ควรแก้ | Works, but against the principle with a real cost: hard to change or test, duplicated logic, needless effect or state, slow page, hidden error, unusable by keyboard |
| 🟢 แก้ได้ก็ดี | Small cost: readability, naming, tidy-up |

Same cause in many places is **one** finding with a count and the worst places, not many findings.

**Grade per axis:** ดี (no 🔴/🟡), พอใช้ (🟡 only), ต้องปรับปรุง (any 🔴, or 🟡 as a repeated habit), ไม่เกี่ยว (nothing to judge), ยังไม่ได้ตรวจ (outside `focus` or not read). No numeric score.

**Overall:** the most serious axis decides. For a change, judge on `[new]` problems; put `[existing]` ones in their own list so nobody is blamed for old code.

## 5. Trade-offs and fixes

For every 🔴 and 🟡:

1. **ตอนนี้เป็นอย่างไร:** `path:line` and a short excerpt.
2. **หลักการที่เกี่ยว:** name it in a few words (single responsibility, state should be derived, ...).
3. **ข้อดีของที่เป็นอยู่:** why someone would write it this way (simple, fast to ship, avoids a server round trip). If there is truly none, write "ไม่มี".
4. **ข้อเสีย:** the concrete situation where it hurts.
5. **แก้อย่างไร:** before/after code that fits this repo: its real names, helpers, libraries and Next version. Reuse what the repo has before proposing anything new; a new dependency must be named as a cost.
6. **ข้อดี / ข้อเสียของการแก้:** what improves, and what it costs or risks (more files, behaviour change, cache to reason about, callers to update). A fix without any cost is rare: look again.
7. **ขนาดงาน:** S (one file), M (a few files), L (design change or many callers). Never hours or days.
8. **ตรวจว่าแก้ถูก:** the test or manual check that proves it.

When two reasonable fixes exist, compare them in a small table and **recommend one with the reason**. When keeping the current code is the better deal, say so and say when to revisit.

🟢 items: one line each (place, problem, fix).

**Order of work:** 🔴 first, then by benefit against size. Group fixes that touch the same files, and point out one that makes others unnecessary.

## 6. Report

Use `references/report-template.md`. Length follows the findings: keep excerpts to the lines that matter, and with more than 10 🟡 detail the 10 that matter most and list the rest in one line each.

Self-check before showing it:
1. Every finding was read in the code, and its `path:line` is right.
2. Every 🔴 and 🟡 has pros, cons, a fix with code, the fix's cost, and a size.
3. No advice contradicts the installed Next version or the project's conventions.
4. After-code is consistent with itself: imports exist, server code is not imported by client code, awaits are right.
5. Every server action and route handler in scope was checked against the security table, and the report says how many.
6. Every finding is about security or how the code is written; none judges a business rule or asks for a feature.
7. No secret or env value anywhere.
8. `git status --porcelain` is unchanged (except the report, with `save`).

Show the full report in chat. With `save`: write `.task/{slug}-code-review.md` (slug from the branch, path or `all`); ask before overwriting; never commit it. Without `save`: offer it in one line.

Hand-off: `dev-workflow` can implement the order of work from the saved report; afterwards `nocode-next-change-review` checks that nothing old broke.

## What this skill does not do

Judge business logic, requirements or missing features; edit code; run the app, tests, linters or builds; measure real performance (Lighthouse, bundle size) or do a penetration test; check services outside this repo. List what matters of these as limits.
