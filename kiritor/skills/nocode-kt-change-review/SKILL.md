---
name: nocode-kt-change-review
description: "Review a change already made in a Kotlin + Spring Boot repo against the code before it, without editing anything. Compares the base branch with this branch, a chosen commit or range, or uncommitted work, then reports what was added, what old code was touched and whether existing behaviour still works (callers not updated, removed functions still called, weakened tests), which API endpoints to test and whether tests cover them, contract changes (REST/GraphQL, DB, migrations, config, topics), better/worse by axis with evidence, risks, completeness against the requirement / IA / AC, how to fix, and a merge verdict. Read-only: writes only the report, and only with `save`. Use for \"review what I changed\", \"เทียบกับของเดิม\", \"แก้แล้วพังอะไรไหม\", \"ต้องเทส API ไหนบ้าง\", \"มี IA อะไรต้องจัดการ\", \"ทำครบไหม\", \"check my branch before PR\". Kotlin/Spring only."
argument-hint: "[branch | commit=<sha>|<a>..<b> | wip | wip-only | pr=<n>] [base=<ref>] [depth=N] [run-tests] [save] [requirement text | JIRA-KEY]"
---

# Kotlin / Spring Boot Change Review (no code)

Goal: after a change is written, the user knows **what changed compared with before, whether anything that used to work is now broken, which APIs to test, what is risky or missing, and what to fix before merge**, each point with `path:line`.

Talk to the user in their language (Thai if they write Thai). Keep code, paths, commands and identifiers as they are.

Flow: **Range → Context → Scan → Old code still works? → API to test → Contracts → Better/worse → Complete? → Risks & fixes → Verdict → Report → (Save)**.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Hard rules

- **No code changes.** Never edit, create, delete, stage, commit, stash, reset or check out anything in the user's working tree. Allowed: reading files, read-only git (`diff`, `log`, `show`, `merge-base`, `status`, `fetch` into a new ref), and `<skill>/scripts/change-review.mjs` / `<skill>/scripts/ia-scan.mjs` (a copy of the scanner in `nocode-kt-ia`, kept identical by a test). `<skill>/scripts/git-range.mjs` holds the range logic shared with `nocode-next-change-review`.
- Fixes are **suggestions in the report** (what to change, where, an example snippet), never applied.
- Tests run only with `run-tests`, and only in a temporary `git worktree` (step 4b). Never run the app, migrations or anything that writes to a shared database.
- Never print secret values: config is reported as keys only.
- Every finding cites `path:line`. What you could not confirm goes under limits.

## 0. Pick what to compare

| Argument | Compares | Use when |
|---|---|---|
| `branch` | merge-base(base, HEAD) ↔ HEAD | the branch is done, before a PR |
| `commit=<sha>` / `commit=<a>..<b>` | `<sha>^` ↔ `<sha>`, or `<a>` ↔ `<b>` | check one commit or a range |
| `wip` | merge-base(base, HEAD) ↔ working tree (committed + uncommitted + untracked) | mid-work, everything so far |
| `wip-only` | HEAD ↔ working tree | only what is not committed yet |
| `pr=<n>` | the PR's base ↔ its head | reviewing a PR |

"Before" is always the **merge-base**, not the tip of the base branch, so work merged to main by others does not show up as this change. Base is found from `origin/HEAD`, then `main`, `master`, `develop`; `base=<ref>` overrides.

No argument: run the script in `auto` mode. It picks `wip-only` (only uncommitted work) or `branch` (only commits), and prints `NEEDS_CHOICE` when both exist: then ask once, options in this order: **wip (recommended)**, branch, wip-only. `NOTHING_TO_REVIEW`: say so and stop.

`pr=<n>`: get the PR with `gh api repos/{owner}/{repo}/pulls/<n>` (base ref, head ref and sha). If the head is the current branch, use `branch` with `base=origin/<base ref>`. Otherwise fetch without checking out: `git fetch origin pull/<n>/head:kiritor-review-pr-<n>`, then `commit=<merge-base>..kiritor-review-pr-<n>`; the script warns that callers are scanned on the files on disk, so say in limits that callers come from the current checkout. Tell the user the local ref was created; delete it only if they ask.

## 1. Context

Read, if present (skip silently if not):
- `docs/codebase/CODEBASE.md`: layering, MVC/WebFlux, transaction and error conventions, test command, ⚠️ Watch out.
- `.task/{slug}-ia.md` (from `nocode-kt-ia`) and `.task/{slug}-ac.md` (from `dev-workflow`). Slug: ticket key or branch name as those skills use it; if unsure, list `.task/` and pick the files matching the branch, or ask.
- The requirement: text in the user's message, a Jira key (use `requirement-version-resolver` if installed), or the PR description.

No requirement and no AC/IA: still review, but the "complete?" section can only judge the code against itself; say so.

## 2. Scan (script)

```bash
node <skill>/scripts/change-review.mjs <repo-root> [--mode auto|branch|commit|wip|wip-only] [--base <ref>] [--commit <sha>|<a>..<b>] [--depth 2]
```

It prints: the compared range; changed files (existing vs new, untracked); **old code touched** per function (signature, annotations, body) with callers and the callers this change **did not update**; removed functions and types with callers still left; new code; **API to test** (`[direct]` = the handler calls the touched function, `[possible]` = reached through another type) with tests that cover each endpoint or `NONE`; endpoints added/removed; entities, migrations, schemas, config keys, topics, build files; **tests weakened** (deleted, fewer `@Test`, assertions removed) and tests added; endpoints reached and main types no test references. Add `--json` to post-process.

It is a regex scan. Treat every line as a lead to confirm by reading, and read the real diff (`git diff <from> <to> -- <file>`, or without `<to>` for the working tree) for every changed main file.

## 3. Old code: does existing behaviour still work?

This is the core of the review. For each **old function touched** and each **removed** function or type:

1. Read the before and after (`git show <from>:<file>` vs the new file) and write down what changed in behaviour: return value, exceptions, null handling, validation, DB writes, events sent, external calls, transaction boundary, cache, defaults, ordering, performance.
2. Decide whether the change is **intended**: traced to the requirement, an AC item, or the IA. Not traceable → **unintended**, report it as a regression risk.
3. Check every caller the script lists: does it still compile and still get what it expects? Callers listed as "NOT updated" and removed functions with callers left are ❌ until shown otherwise. Use `references/review-axes.md` "Regression checks" for Kotlin/Spring traps (non-null params, default args, `@Transactional` self-invocation, `when` without `else`, Jackson, JPA lazy loading).
4. Tests: is there a test that calls it? Was that test changed in this diff? A weakened test (assertion removed or relaxed, test deleted) on code whose behaviour changed is a red flag: say whether the requirement justifies it.

Verdict per function: ✅ ไม่กระทบ / ⚠️ ต้องตรวจหรือเพิ่ม test / ❌ พังหรือเสี่ยงพัง, with the fix.

### 4b. `run-tests` (optional)

Only with `run-tests`, only for `branch`, `commit` and `pr` modes (uncommitted work cannot be put in a worktree without changing the user's tree; for `wip` modes say so and suggest committing first or running tests themselves).

1. `git worktree add <scratchpad>/kiritor-review-<short-sha> <to>` (a temp folder outside the repo).
2. Run the test command from CODEBASE.md (or the one in the build/CI file) there. Record pass/fail per test class.
3. **Old tests on new code:** in the same worktree, `git checkout <from> -- <test dirs>` (only inside the worktree) and run again. Old tests that now fail or no longer compile show behaviour that changed; match each to an intended change or flag it as a regression.
4. `git worktree remove --force <path>` at the end, even on failure.

If the tests need services (DB, Docker, Kafka) that are not available, stop that step and report it as a limit; do not try to start them.

## 5. API to test

From the script's "API to test" section, confirm each line by reading the handler. List in the report, per endpoint: method + path (or GraphQL field), why it is affected (which touched function), `direct`/`possible` after reading, tests that cover it, and **what to test**: the happy path, the case the change targets, the error/edge cases the old behaviour handled (so a regression would show), and auth if security changed. Add endpoints added in this change. Endpoints removed or with a changed path are breaking changes: list callers you know of and say that outside callers were not checked.

Also list non-HTTP entry points reached: `@KafkaListener`, `@Scheduled`, `@EventListener`, `@Async`; they need tests too.

## 6. Contracts and data

Using the script's contract sections and the diff, report before → after for: REST/GraphQL request/response fields and status codes, GraphQL schema, DB (entity vs migration: entity changed without a migration is flagged by the script; check nullability, defaults, next Flyway version, backfill, rolling-deploy compatibility), config keys in every profile, topics and message shape, outbound clients, security rules, build dependencies. Mark each additive or breaking.

## 7. Better or worse?

Score each axis in `references/review-axes.md` as ดีขึ้น / เท่าเดิม / แย่ลง / ไม่เกี่ยว, with evidence (`path:line`) for anything but "เท่าเดิม": correctness, compatibility, error handling, performance, security, transactions/concurrency, convention fit (CODEBASE.md), readability/duplication, tests. Never score without evidence. Separate **new problems from this change** from **old problems that were already there** (list those apart; they do not count against this change).

## 8. Complete?

- **AC:** each item from `.task/{slug}-ac.md` or the requirement: done (where) / partly / not done.
- **IA vs actual** (when `.task/{slug}-ia.md` exists): must-change files the IA listed that were not changed (**missing**), files changed that the IA did not list and the requirement does not explain (**extra**, scope creep), and each 🔴 risk the IA raised: handled or not.
- **Loose ends:** TODO/FIXME added in the diff, commented-out code, debug logging, unused new code (new function no one calls), new config keys without values in all profiles.

## 9. Risks, fixes, verdict

Score risks with `references/risk-rubric.md` (same rubric as `nocode-kt-ia`), each with the rubric reason. For every ❌ and ⚠️ give a concrete fix: file, what to change, a short example. Order fixes: must fix before merge, should fix, nice to have.

Verdict, one of: **พร้อม merge** / **แก้ก่อน merge** (list the must-fix items) / **ควรทำใหม่หรือแยกงาน** (why).

## 10. Report, self-check, save

Write it with `references/report-template.md`. Target 80–200 lines; group by package when a table passes ~25 rows.

Self-check before showing:
1. The first line says exactly what was compared (range label from the script).
2. Every ❌ has a caller or test that proves it, and a fix.
3. Every endpoint in "API to test" was confirmed by reading its handler.
4. Intended vs unintended is backed by a requirement/AC/IA reference or marked as an assumption.
5. `git status --porcelain` is the same as before the review (only the report is new, with `save`).

Show the full report in chat. With `save`: write `.task/{slug}-review.md`; if it exists, show the difference and ask before overwriting; never commit it. Without `save`: offer it in one line.

## What this skill does not do

Edit code, tests, config or migrations; apply fixes; commit, stash, or check out in the user's tree; run the app or migrations; run tests without `run-tests`; review other stacks; check services or repos outside this one (listed as limits). For a pre-change, high-level estimate use `nocode-kt-ia`.
