---
name: nocode-bug-trace
description: "Trace a bug from a pasted stack trace, log excerpt, error message or production digest to the code and the commit that most likely caused it, without editing anything. Works for Kotlin / Spring Boot (JVM traces, Java too), Next.js (Node, browser, dev overlay, webpack/Turbopack and .next paths) and Go (panics, fatal errors, go test output; callers found by name); other languages get the git-only part (message search, blame, pickaxe). Reports the root cause in the exception chain, the failing line and function, git blame and the history of those lines, where the message is thrown, suspect commits ranked with reasons, known error patterns with likely causes, other callers and endpoints/routes on the same path to retest, tests that cover it, a fix, the test to add, and a git bisect command to run yourself. Read-only: never runs the app, never connects to logs or production, writes only the report and only with `save`. Use for \"หาสาเหตุ bug\", \"error นี้มาจากไหน\", \"ใครแก้ตรงนี้\", \"commit ไหนทำพัง\", \"trace this stack trace\", \"why does this NPE / TypeError / Go panic happen\", \"digest error in prod\"."
argument-hint: "<stack trace | log | error message> [stack=kotlin|next|go] [since=<date>] [until=<date>] [good=<ref>] [bad=<ref>] [run-tests] [save] [JIRA-KEY]"
---

# Bug Trace (no code)

Goal: from the error the user has, they know **where it fails, why, which change most likely caused it, what else on that path may be broken, and how to fix and guard it**, each point with `path:line` or a commit sha, and how sure we are.

Talk to the user in their language (Thai if they write Thai). Keep code, paths, commands and identifiers as they are.

Flow: **Input → Context → Trace (script) → Read the failing code → Causes → Suspect commits → Same path → Fix & test → Report → (Save)**.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Hard rules

- **No code changes.** Never edit, create, delete, stage, commit, stash, reset or check out anything in the user's working tree. Allowed: reading files, read-only git (`log`, `show`, `blame`, `grep`, `diff`, `rev-list`), and `<skill>/scripts/bug-trace.mjs` with its helpers: `<skill>/scripts/patterns.mjs` (error patterns), and copies kept identical by a test: `<skill>/scripts/ia-scan.mjs` (from `nocode-kt-ia`), `<skill>/scripts/next-review.mjs` and `<skill>/scripts/git-range.mjs` (from `nocode-next-change-review`).
- **No running the app, no outside systems.** Do not start the app, call its APIs, open its database, or fetch logs, traces or dashboards. Use only what the user pasted. If more is needed, say exactly what to paste.
- **No `git bisect` here**: it checks out commits. Print the command for the user to run.
- Tests run only with `run-tests`, only in a temporary `git worktree` (step 7b).
- **Mask what the user pasted**: tokens, cookies, passwords, emails, phone numbers, ids of real customers become `<token>`, `<email>`, `<id>` in the report. Never print config or env values: key names only. Author names only, never emails.
- Every cause is marked **Confirmed** (seen in code or git), **Likely** or **Ruled out**. Never present a guess as the cause.

## 0. Input

Accept any of: a full stack trace (best), a log excerpt, a single error message, a browser console error, a Next `digest`, a Go `panic:` with its goroutine dump, a failing test output (JUnit, Jest/Vitest, `go test`), or a description ("กดยกเลิก order แล้ว 500").

Ask once, only if missing and needed:
- The **full** trace if only the first line was pasted (the root cause is usually the last `Caused by:`).
- **When it started** or the last version that worked → `since=` or `good=` (tag, branch, sha). Without it, history is not limited.
- For a production Next error with only a digest: the **server log line with that digest**.
- Which environment, and whether it happens always or sometimes (sometimes → concurrency, data, timing).

If the user gives only a description, skip the script's frame part: find the entry point (endpoint, page, button handler) by searching the code, and trace from there by reading.

## 1. Context

Read, if present: `docs/codebase/CODEBASE.md` (from `kt-springboot-starto` / `next-js-starto` or the codebase-summary skills), `AGENTS.md`, and `.task/{slug}-ac.md` / `.task/{slug}-review.md` if the bug follows a recent task.

## 2. Trace (script)

Save the pasted text to a file in your scratchpad (not in the repo), then:

```bash
node <skill>/scripts/bug-trace.mjs <repo-root> --trace <file> [--stack auto|kotlin|next|go] [--since <date>] [--until <date>] [--good <ref>] [--bad <ref>] [--frames 5] [--json]
```

`--text "<message>"` or `-` (stdin) also work. Run it on the module/app root that the trace belongs to (the folder with `build.gradle.kts`/`pom.xml`, `next.config.*` or `go.mod`).

It prints:
- **Error**: every exception in the chain and the root cause (last `Caused by:`), the digest if any.
- **Known patterns**: matches from `<skill>/scripts/patterns.mjs` with likely causes and what to check.
- **Frames in this repo**: framework frames (Spring, Hibernate, Jackson, Netty, Next, React, node_modules, proxies, Go runtime/stdlib/`GOROOT`/`pkg/mod`) are counted, not listed. Each app frame is mapped to a file (JVM: package + file name; JS: webpack-internal, Turbopack `[project]`, absolute and `file://` paths, `.next/server` route files; Go: the function/file line pairs of the goroutine dump, closures `.func1` folded into their function) with the code around the line, the enclosing function, `git blame` of the line and its neighbours, the commits that changed that line (`git log -L`) and the file. Compiled or guessed files are marked **line not reliable**.
- **Unmapped app frames**: frames that look like app code but are not in this repo (another service, a shared library, minified code).
- **Where the message is thrown**: literal parts of the message (ids and numbers removed) found with `git grep`, with who last changed that line.
- **Pickaxe**: commits that added or removed names quoted in the message (`git log -S`).
- **Suspect commits (ranked)** with the reasons behind each score. The repo's first commit is halved (it added everything).
- **Same code path**: for Kotlin, other callers of `Class#method` and the endpoints, listeners and jobs that reach it (shared `ia-scan.mjs`); for Next, importers of the function and the pages, route handlers, layouts and middleware that reach it (shared `next-review.mjs`); for Go, files that call the function by name (`git grep`, not type-checked) and which of them are HTTP handlers or consumers; tests that touch it (for Go also `_test.go` files in the same package that name it).
- **Bisect**: a command block when `--good` is given.

It is regex parsing plus git. Treat every line as a lead and confirm by reading.

Other languages (Python, PHP, Ruby, ...): the frame mapping, patterns and same-path parts do not apply; the message search, blame and pickaxe still do. Map frames by hand from the trace and use `git blame -L` / `git log -L` the same way.

## 3. Read the failing code

For the first app frame under the root cause (then the next one or two):
1. Read the whole enclosing function, not only the line. Note which value on the line can be in the state the error describes (null, empty, wrong type, missing key, closed transaction).
2. Walk **one step back** to where that value comes from: the caller's frame, the repository/API call, the request DTO, props/params. Read those too.
3. For a "line not reliable" frame, read the whole route/component file and find the code that matches the error, and say the line is inferred.
4. If no frame maps to this repo, start from "Where the message is thrown", then from the entry point named in the log (URL, topic, job name).

## 4. Causes

Use the matched patterns and the catalogue: `references/kotlin-bugs.md`, `references/next-bugs.md` or `references/go-bugs.md`, one section per pattern id with how to confirm and the usual fix. List 1–4 candidate causes. For each, the evidence (code, data shape, config key, commit) and the status. Prefer the cause that explains **all** of the error (type, message, the frame where it fails, and "always vs sometimes").

Data problems are real causes: if the code is correct only for data that the system can produce otherwise (missing row, old records without a new field, a client sending another shape), say so.

## 5. Suspect commits

Start from the script's ranking, then read each top candidate (`git show <sha> -- <file>`):
- Does the diff touch the failing line or the value that reaches it?
- Does its date fit when the bug started (`since=` / `good=`)?
- Was it a refactor that changed behaviour (null handling, ordering, a removed check, a new `!!`, a changed default, a dependency bump)?

Mark each **Confirmed** (the diff introduces the failing behaviour), **Likely** or **Not related**. If nothing is convincing, say so and give the bisect command:

```bash
git bisect start <bad> <good>
git bisect run <command that exits non-zero when the bug happens>
git bisect reset
```

Suggest the test command from step 8 as the `run` command when one exists. Uncommitted changes in blame ("not committed yet") point to the user's own work in progress: say so.

## 6. Same code path

From the script's "Same code path", confirm by reading which callers pass the same kind of input (they fail the same way) and which entry points to retest: endpoints (method + path), listeners (topic), jobs, pages and route handlers (route), middleware matcher. Tests that touch it: if none, that's 🔴 — the fix must come with a test.

## 7. Fix

1. The **smallest safe fix** at the right place (often the producer of the bad value, not the line that crashes), with file and a short example.
2. The **guard** that keeps it from coming back: validation at the edge, a clear domain error, a constraint, a type change.
3. What **not** to do: catch-and-ignore, `?.` everywhere, `!!` swapped for `?: ""`, `suppressHydrationWarning` on everything, turning on `open-in-view`, raising timeouts without a cause.
4. If data in an environment is already bad, say what needs a data fix (a script for the user to write and review), separately from the code fix.

### 7b. `run-tests` (optional)

Only with `run-tests`. Create `git worktree add <scratchpad>/kiritor-bug-<short-sha> <bad or HEAD>`, run only the tests listed under "tests touching it" (Gradle: `./gradlew test --tests '<Class>'`; Next: the project's test runner with the file path; Go: `go test ./<pkg> -run '<TestName>'`, add `-race` for race or concurrent-map bugs) and report pass/fail. A passing test means the tests miss the case: that is the test to add. Remove the worktree at the end (`git worktree remove --force <path>`), even on failure. Uncommitted work cannot be copied into a worktree without touching the user's tree: for "not committed yet" bugs, say so and skip.

## 8. Test to add

Give one or two tests that reproduce the bug: name, given / when / then, where the file goes (next to the existing tests found), and which mock or fixture provides the bad data. This test also serves as the `git bisect run` command.

## 9. Report, self-check, save

Use `references/report-template.md`. Target 60–150 lines.

Self-check:
1. The root cause is the right exception in the chain, not a wrapper.
2. The failing line was read, and the cause explains it.
3. Every cause has a status and evidence; no guess reads as fact.
4. Suspect commits were opened, not only ranked.
5. No secret, token, email or customer id from the pasted log appears in the report; author names only.
6. `git status --porcelain` is unchanged (only the report is new, with `save`).

Show the full report in chat. With `save`: write `.task/{slug}-bug.md` (slug from the Jira key or a short name of the bug); ask before overwriting; never commit it. Without `save`: offer it in one line. To fix it next, hand over to `dev-workflow` with the report as the requirement; after the fix, `nocode-kt-change-review` / `nocode-next-change-review` checks nothing else broke.

## What this skill does not do

Edit code; apply the fix; run the app, call its APIs, read its database or fetch logs and traces from any system; run `git bisect`; run tests without `run-tests`; trace into other repos or services (listed as unmapped frames and limits); deobfuscate minified production code without source maps.
