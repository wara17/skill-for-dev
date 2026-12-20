---
name: kt-springboot-starto
description: "Set up or refresh one shared set of AI rules and the codebase summary for a Kotlin + Spring Boot repo. It scans versions and how the code really does things (architecture, HTTP client RestTemplate/RestClient/WebClient/Feign, data access, errors, DTO mapping, config, coroutines, logging, messaging, tests) and shows a Decision table with counts. Choices are gated by the Spring Boot version. It asks only what it cannot detect, then writes AGENTS.md, CLAUDE.md, a Copilot pointer, docs/codebase/CODEBASE.md, STRUCTURE.md and docs/conventions/*. `codebase` refreshes only CODEBASE.md (replaces codebase-summary-kt-springboot). Use for \"kt-springboot-starto\", \"set up Spring Boot conventions\", \"วางกฎโปรเจกต์ Kotlin/Spring\", \"ทำ AGENTS.md\", \"summarize codebase\", \"update CODEBASE.md\". Before project-wide work, run `codebase` if CODEBASE.md is missing or older than 2 weeks."
argument-hint: "[codebase|refresh] [claude|copilot|both] [module=<path>] [boot=<version>]"
---

# Kotlin Spring Boot Starto

Goal: after this skill runs, every later AI task in this repo (any skill, Claude or Copilot) reads the same short rules and the same project summary, and writes code that fits **this repo's Spring Boot version**.

Talk to the user in their language. Write the files in English (clear for every AI tool), unless the user asks otherwise.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

Two jobs, two kinds of file:
- **CODEBASE.md / STRUCTURE.md** say what the code *is*. They may be regenerated whenever they are stale.
- **docs/conventions/** and the AGENTS.md block say how code *should be written*. These are team decisions. Change them only in a full run or a `refresh` that the user confirms. Never change them in `codebase` mode.

## 0. Arguments and mode

- `codebase`: only generate or update `docs/codebase/CODEBASE.md` (steps 1 and 4c, then verify). No questions, no convention changes. This is the mode to run automatically before project-wide work when CODEBASE.md is missing or older than 2 weeks.
- `refresh`: re-run on a repo that already has the kiritor block. Show only what changed (new Boot line, new library, new mixed usage), keep user edits. After an upgrade the scan lists the gates **opened since** the Boot version recorded in `stack-decisions.md`: propose the matching rule changes (for example `@MockBean` → `@MockitoBean` at 3.4) and ask before changing them.
- Target: `claude`, `copilot` or `both`. **Default `both`; do not ask.** Content lives in AGENTS.md, so both costs nothing.
- `module=<path>`: for a multi-module build, run for one module. Shared rules go in the root.
- `boot=<version>`: the Spring Boot version, when the scan cannot find it (for example it comes from a corporate parent POM). Passed to the scanner as `--boot`.
- Without `codebase` or `refresh`, detect the mode:
  - **new**: no Kotlin or Java main code yet.
  - **existing**: code, no `<!-- BEGIN:kiritor -->` block in AGENTS.md.
  - **refresh**: AGENTS.md has the kiritor block.

Flow (full run): **Scan → Decide (table) → Confirm → Write → Verify → Report.**
Never edit or create project files before the user confirms the plan in step 3. In `codebase` mode the confirmation is not needed: the file is a generated summary.

## 1. Scan (read-only)

```bash
node <skill>/scripts/detect-kt-stack.mjs <repo>          # add --json for the raw result
```

The scanner never prints config values, only key names. It imports `scripts/kt-upgrade.mjs`, `scripts/kt-rules.mjs` and `scripts/versions.mjs`, which are shared copies from nocode-kt-upgrade-plan, for version detection. Its own rules are in `scripts/starto-rules.mjs`. It reports:
- versions and the files they come from, and the **version gates**: which features exist on this Boot line
- architecture style and top packages, plus layer violations
- per convention axis: counts and files for each choice, `consistent` / `mixed` / `none`, and a default recommendation for this Boot line
- risks, endpoints, services, entities and ID strategy, migrations and their naming, config profiles and key groups
- test, build and lint commands, from the build files and CI
- git HEAD, Conventional Commits share, CODEBASE.md age and the sections changed since its commit, and existing AI files

Then read what the script cannot judge:
- the build files and `settings.gradle(.kts)`
- the `@SpringBootApplication` class
- 2–3 representative features end to end: controller → service → repository, a client and a test
- the exception handler
- the security config
- existing AGENTS.md, CLAUDE.md, `.github/copilot-instructions.md`, `docs/codebase/*` and `docs/conventions/*`

### Version first

The same skill serves old and new repos, so every rule is chosen for **this repo's versions**. Settle them before building the table:
- **Boot found:** use it. The scan shows the era (2.x / 3.x / 4.x), which gates are open (✅) or closed (⛔), and the Kotlin gates.
- **Boot not found** (scan says "version not found", gates show ❔, gated advice says "ask"): never guess. Ask the user which Boot version the repo runs on, naming the parent POM the scan found. Then re-run with `--boot <version>`. In `codebase` mode, write "Spring Boot: unknown (managed by {parent})" and add a Watch out line instead of asking.
- **Several Boot versions declared** (modules disagree): ask which module this run is for (`module=`), or write rules per module.
- **Older than the gate table** (Boot 1.x–2.x): fine. All gates are closed, rules use what exists on that line (javax, RestTemplate, `@MockBean`), and modern choices go only into "Revisit after an upgrade". Never push a modern API into an old repo.
- **Newer than the gate table:** gates up to the table's last line are open. Read the release notes of the newer lines and add what changed as TODO rows. Do not assume nothing changed.
- **Java and Kotlin** narrow the rules further: virtual threads need Java 21; `Enum.entries` and `data object` need Kotlin 1.9; K2 (Kotlin 2.0) prefers KSP over kapt.

Use `references/version-gates.md`. If web access is available, confirm any gate you rely on against the release notes it links. Never invent versions, commands or libraries; mark unknowns `TODO`.

No build file (Gradle or Maven): say so, and stop unless mode is new.

## 2. Decide: show the Decision table

Build the table from `references/decision-matrix.md`. One row per topic. Columns: **Topic | Found (counts) | Recommended for Boot X.Y | Status**.

Status icons: ✅ keep · ⚠️ problem, propose a change · ❓ user must choose · ➕ suggest adding · 🕰️ legacy: keep, do not add new · ⏭️ not used

Rules for the table:
- Prefer what the project already uses. Mark ⚠️ only with a concrete reason: a security issue, a feature that does not exist on this Boot line, a pattern that breaks the chosen architecture, or a deprecated API.
- **Version-gated choices.** Never recommend a choice whose gate is closed. Example: RestClient on Boot 3.1. When a newer choice exists and the old one is legacy, use three tiers per topic:
  - **New code:** the modern choice (RestClient on 3.2+).
  - **Legacy:** the old choice stays where it is, and is moved when that file is touched or during an upgrade (RestTemplate).
  - **Forbidden:** what must not be added at all, if the team wants such a rule (for example a second HTTP client library).
- **Mixed usage** (for example 12 RestTemplate and 3 RestClient): show the counts and the files, and mark ❓. Never pick for the user. Offer the recommended option first.
- Risks from the scan (field injection, javax on Boot 3, WebSecurityConfigurerAdapter, @Transactional in controllers, `!!`, runBlocking, printStackTrace, println) are always listed.
- Layer violations from the scan are always listed, as ⚠️ with the files.
- Topics with no usage and no need: ⏭️, one line.

Then ask **all** ❓ questions in one message, numbered, each with the recommended option first. Wait for the answers.

## 3. Confirm the plan

Show:
- the final table
- the files to create, and the files to change (with what changes)
- the migration candidates (files that use a legacy choice); listed only, not changed
- anything marked TODO

Wait for an explicit yes.

## 4. Write

Read `references/output-files.md` for exact layout and templates.

a. **AGENTS.md** kiritor block (≤ 50 lines), **CLAUDE.md** (`@AGENTS.md` first line), **`.github/copilot-instructions.md`** pointer (skip for target `claude`).

b. **docs/conventions/** (one file per area, trimmed to this project):

| File | From |
|---|---|
| `stack-decisions.md` | The final table, the reason for each decision, the Boot line it applies to, migration candidates |
| `architecture.md` | `references/structure.md` (the chosen style, dependency direction) |
| `api-and-errors.md` | `references/api-and-errors.md` |
| `integration.md` | `references/integration.md` (HTTP clients, messaging, resilience, observability) |
| `data-access.md` | `references/data-access.md` |
| `kotlin-style.md` | `references/kotlin-style.md` |
| `testing.md` | `references/testing.md` |
| `security.md` | `references/security.md` |

c. **docs/codebase/CODEBASE.md**: generate or update it with `references/codebase.md`. Large or multi-module repos get one `summary-{module}.md` per module.

d. **docs/codebase/STRUCTURE.md**: the package tree, the placement table and the import directions for the chosen style, from `references/structure.md`, with real package names.

Rules while writing:
- Never overwrite. Merge into existing files, show conflicts, and let the user pick.
- Convention docs describe *this* project: remove sections for tools it does not use, and use real package names and real reference classes. "Copy the pattern of `OrderController` → `OrderService` → `OrderRepository`" beats a generic example.
- Every version-gated rule states its Boot line, for example "RestClient (Boot 3.2+)", so `refresh` knows what to revisit after an upgrade.
- Keep the kiritor block ≤ 50 lines and AGENTS.md ≤ 100 lines. Move detail into `docs/conventions/*`. Content already in the file (user rules, other tools' blocks) that pushes it over 100 is not cut: report it and propose a move.
- In refresh mode, replace only the content inside kiritor markers and the sections this skill owns.
- This skill writes rules and docs only. It does not change code, build files or dependencies. Migration work goes to a normal task.

## 5. Verify

- Every path, class and command named in the written files exists. Planned folders are labelled "planned".
- Line counts: kiritor block ≤ 50 (fix it if not), whole AGENTS.md ≤ 100 (if not, note it for the report). CODEBASE.md ≤ ~150 lines per file.
- No config value, secret, host or token appears in any written file. Key names only.
- Dry-run the rules: answer this test prompt using only the written files, and show the answer: *"Add an endpoint that fetches a customer's credit score from an external API and stores it. Which packages and files, which HTTP client, how are errors returned, how is the transaction placed, which tests?"* If the answer is vague, or names a choice the version gates forbid, fix the rules.

## 6. Report

Keep it short:
- the mode, the Boot line, and the final table
- the files created and changed
- the size of the AGENTS.md block and of the whole file, in lines
- the age of CODEBASE.md, and whether it was generated, patched or left as is
- the migration candidates and open TODOs

Next steps:
- "Re-run `/kiritor:kt-springboot-starto refresh` after a Boot upgrade: gated rules (RestClient, @MockitoBean, HTTP service clients, Jackson 3) change."
- "`/kiritor:nocode-kt-upgrade-plan` plans the upgrade itself; `/kiritor:nocode-kt-change-review` checks changed code; both read these files."
- "Uninstall `codebase-summary-kt-springboot` and `codebase-summary-kotlin-springboot` once you trust this skill, so the AI does not run two summary skills."

## What this skill does not do

It does not build features, migrate existing code to new rules, upgrade Spring Boot or edit build files. It writes rules and the summary, and lists the migration candidates for the user to schedule.
