---
name: nocode-kt-upgrade-plan
description: "Plan a Spring Boot / Kotlin / Java / library upgrade in a Kotlin + Spring Boot project (Gradle Kotlin or Groovy DSL, version catalogs, Maven) without editing anything. Reads the current Boot, Kotlin, Java, Gradle/Maven and Spring Cloud versions and every declared dependency, picks or takes a target, then reports the steps (2.7 before 3.x, 3.5 before 4.x), the Java/Kotlin/Gradle/Cloud versions the target needs, libraries that block or must move (springfox, springdoc, Sleuth, javax, hibernate-types, QueryDSL, Flyway 10 modules, springmockk, Jackson 3, ...), versions pinned over the Boot BOM, the code, config keys and build lines that break or are deprecated with path:line, OpenRewrite recipes, risks, a test plan and a size per step. Optional --online lookups on Maven Central and an optional try-build in a temporary worktree. Use for \"อัปเกรด spring boot\", \"ขึ้น boot 3 / 4\", \"ขึ้น java 21\", \"อัป lib ตัวนี้กระทบอะไร\", \"upgrade plan\", \"is it safe to bump springdoc\". Next.js uses nocode-next-upgrade-plan."
argument-hint: "[boot=<target>] [java=<n>] [kotlin=<v>] [lib=<group:artifact or name>] [online] [try-build] [save] [module=<dir>]"
---

# Spring Boot + Kotlin Upgrade Plan (no code)

Goal: before anyone touches a version, the user knows **where they are, where to go, what blocks it, what in the code breaks at each step (with `path:line`), how to do it in safe steps, how to test each step and how big it is**.

Talk to the user in their language (Thai if they write Thai). Keep code, paths, versions, coordinates and commands as they are.

Flow: **Target → Scan (script) → Official notes → Libraries → Code → Steps → (try-build) → Risks & tests → Size → Report → (Save)**.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Hard rules

- **No changes in the user's tree.** Never edit build files, code or config; never run Gradle/Maven, install, commit or check out there. Allowed: reading files, read-only git, `<skill>/scripts/kt-upgrade.mjs` (with its rules in `<skill>/scripts/kt-rules.mjs` and `<skill>/scripts/versions.mjs`, a copy shared with `nocode-next-upgrade-plan` and kept identical by a test), and fetching public release notes.
- Recipes, codemods and the properties migrator are **commands for the user**, never run here.
- `try-build` only in a temporary `git worktree` (step 6), removed afterwards.
- Never print secrets or config values: key names only. Versions and coordinates are fine.
- Separate **fact** (official notes you read, or what the compiler said in try-build) from **rule** (the skill's table) from **guess**.

## 0. Arguments and target

| Argument | Meaning |
|---|---|
| none | Scan, then propose a target: the newest line every blocker allows (with `online`, the latest release on Maven Central), and the route to it. Ask once to confirm the target before the long work. |
| `boot=3.5` / `boot=4.0.2` | Target Spring Boot line or version. |
| `java=21`, `kotlin=2.2.0` | Target Java / Kotlin (otherwise the minimum the Boot target needs). |
| `lib=<name>` | A single library upgrade: where it is declared, where it is imported, its latest version, what changes (read its release notes), what else must move with it. Boot stays unless needed. |
| `online` | Look up the latest releases on Maven Central (`repo1.maven.org`). |
| `try-build` | Compile on the target in a temporary worktree (step 6). |
| `save` | Write the report to `.task/{slug}-upgrade.md`. |
| `module=<dir>` | Multi-repo or a sub-project: run on that folder. |

Ask only what is needed: if production runs a fixed Java (container image, platform), confirm it supports the target Java.

## 1. Context

Read, if present: `docs/codebase/CODEBASE.md`, `README` sections on build/run, CI files (`.github/workflows`, `Jenkinsfile`, `.gitlab-ci.yml`) for the Java/Gradle used in CI, Dockerfiles for the runtime image, `buildSrc/` or convention plugins (versions often live there).

## 2. Scan (script)

```bash
node <skill>/scripts/kt-upgrade.mjs <repo-root> [--boot <target>] [--java <n>] [--kotlin <v>] [--lib <name>] [--online] [--json]
```

It prints:
- **Current**: Boot (plugin, parent POM, BOM, catalog, `settings.gradle` pluginManagement; when only a corporate parent POM is found, the report names it: ask the user which Boot version it brings, never guess), Kotlin, Java (toolchain, `jvmTarget`, `sourceCompatibility`, POM properties, `.java-version`, `.sdkmanrc`, `.tool-versions`, Dockerfile), Gradle/Maven wrapper, Spring Cloud — each with `file:line`.
- **Target and steps**, with a warning when the target is newer than the skill's table.
- **Required versions** (Java, Kotlin, Gradle, Maven, Cloud train) ✅/❌, and what the target BOM manages (Framework, Security, Hibernate, Flyway, Jackson, springdoc pairing).
- **Libraries**: rules for known blockers and required majors (from `<skill>/scripts/kt-rules.mjs`).
- **Versions pinned over the Boot BOM**.
- **Latest releases** (with `--online`).
- **Code, config and build to change**: rules between the current and target versions with hits (`path:line`, test files marked), 🔴 removed / 🟡 behaviour / ⚪ deprecated, and the fix.
- **Automated help**: OpenRewrite recipes per step; properties migrator.

It reads build files with regexes, so dynamic versions, convention plugins and transitive dependencies are partly or not resolved. Treat every line as a lead and read the build files yourself.

## 3. Official notes

For each step, read the official migration guide / release notes listed in `references/spring-boot-upgrade.md` (fetch them; raw wiki markdown is easiest). Use them to confirm the script's rules and to add what the rules do not cover for **this** codebase. If a page cannot be fetched, say so and continue from the rules.

## 4. Libraries

For every declared dependency that is not managed by the Boot BOM, and for every library rule that fired:
- Which version works with the target (release notes, compatibility tables, `online` latest).
- Whether it is a **blocker** (no compatible version: replace it — e.g. Springfox → springdoc, Sleuth → Micrometer Tracing, legacy OAuth → Spring Security OAuth2).
- What changes in its API for this code: find usages (`git grep -n "<package>"`) and list them.
- Pinned managed versions: recommend removing the version unless there is a reason (a CVE fix newer than the BOM): ask the user if unsure.

With `lib=<name>` this section is the main report: declared where, imported where, current → latest, breaking changes between them that touch this code, what must move together (BOMs, plugins), and the steps.

## 5. Code, config, build

Confirm each 🔴 and 🟡 hit by reading the file. Group by area (Jakarta, Security, Web/MVC, persistence/Hibernate, config keys, observability, HTTP clients, tests, build). For each area: what to change, an example from this codebase, effort, which step. Look for what regexes cannot see:
- Security config semantics (matchers order, dispatcher types, CSRF on new endpoints).
- Hibernate 6/7 query changes: read custom `@Query`, Criteria and native queries.
- ID generation (`GenerationType.AUTO` sequences) against existing tables and migrations.
- JSON output differences (Jackson 3 defaults, date formats) that clients depend on.
- Tracing propagation format shared with other services.

## 6. `try-build` (optional)

Only with `try-build`. In a temporary worktree (`git worktree add <scratchpad>/kiritor-upgrade-<short-sha> HEAD`), and only there:
1. Change the versions for the **first step only** (wrapper, Boot plugin/parent, Kotlin plugin, Java toolchain, Cloud BOM, the libraries the step needs).
2. Run `./gradlew compileKotlin compileTestKotlin --offline` first and without `--offline` if needed (or `./mvnw -q -DskipTests compile test-compile`). Record the compiler errors: they are the exact list for that step. Map each to a rule or add it.
3. Optionally run the unit tests and record failures.
4. `git worktree remove --force <path>`, even on failure.

If dependencies cannot download (network, private repository credentials), stop and list it as a limit. Never change the user's tree.

## 7. Steps

Use the script's steps and `references/spring-boot-upgrade.md`. Each step: version changes, code changes (areas from step 5), automated help, and **done when** (compile, tests, app start, smoke endpoints / consumers / jobs). Put build tooling and Java first; fix deprecations on the last minor before each major jump. Keep each step shippable on its own when possible.

## 8. Risks, tests, size

- Risks: 🔴 / 🟡 with the reason (behaviour changes tests may not catch, shared contracts with other services, data/ID generation, security rules). Use the same tags as `dev-workflow`.
- Test plan per step: which test suites, which endpoints/listeners/jobs to smoke (find them with `nocode-kt-ia` style search: controllers, `@KafkaListener`, `@Scheduled`), contract checks with other services.
- Size per step S/M/L/XL with what drives it (hit counts, blockers, files touched).

## 9. Report, self-check, save

Use `references/report-template.md`. Target 100–250 lines.

Self-check:
1. The current versions come with `file:line`, and conflicting values (two Java versions) are called out.
2. Every blocker has a replacement and an effort.
3. Every 🔴 hit was read, and the fix applies to this code.
4. Each step has a "done when".
5. Facts from official notes are marked with their source; rule-only items are marked as such.
6. No secret or config value appears; `git status --porcelain` is unchanged.

Show the full report in chat. With `save`: write `.task/{slug}-upgrade.md` (ask before overwriting; never commit it). Hand-off: `dev-workflow` implements one step at a time using the report as the requirement; after each step, `nocode-kt-change-review` checks what changed and what to test.

## What this skill does not do

Change versions or code; run builds or tests in the user's tree; run OpenRewrite or the properties migrator; check CVEs (suggest `./gradlew dependencyCheckAnalyze` / OWASP Dependency-Check or the GitHub dependency graph); plan Next.js upgrades (`nocode-next-upgrade-plan`).
