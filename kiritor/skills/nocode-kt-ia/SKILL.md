---
name: nocode-kt-ia
description: "High-level or detailed impact analysis (IA) for a planned change in a Kotlin + Spring Boot project, without writing any code. Takes a requirement (chat text, Jira/Confluence, PR text) or a target (class, Class#method, endpoint, table, config key, topic), finds the code it touches and everything that depends on it, and reports affected files by layer, API/DB/message/config contracts, breaking changes, risk with reasons, size, tests to add and questions for the requirement owner. Read-only: never edits source; writes only the report, and only with `save`. Use before implementing, estimating or reviewing a change, for requests like \"impact analysis\", \"IA\", \"what does this change affect\", \"blast radius\", \"แก้ตรงนี้กระทบอะไรบ้าง\", \"วิเคราะห์ผลกระทบ\", \"ทำ IA ให้หน่อย\", \"ประเมินก่อนแก้\". Not for code already written (use nocode-kt-change-review), not for removing or reverting a feature (use revert-impact-assessment), not for Next.js."
argument-hint: "<requirement text | JIRA-KEY | Class | Class#method | /path | table:x | config:x | topic:x>... [quick] [depth=N] [save]"
---

# Kotlin / Spring Boot Impact Analysis (no code)

Goal: before anyone writes code, the user knows **what this change touches, what can break, how big it is, and what must be answered first**, with every claim traceable to a file and line.

Talk to the user in their language (Thai if they write Thai). Keep code, paths, commands and identifiers as they are.

Flow: **Input → Context → Seeds → Scan → Read & judge → Report → Self-check → (Save)**.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Hard rules

- **No code changes.** Never edit, create or delete source, test, config, build or migration files. Never run the build, tests, migrations, the app, or anything that writes to a database or network. Reading files, `git log`/`git diff`/`git grep`, and `<skill>/scripts/ia-scan.mjs` are allowed.
- The only file this skill may write is the report, and only when the user passed `save` (step 7).
- Never print secret values. Config is reported as **keys only**; the script never prints values. If you open `application*.yml`, quote keys, not values.
- Every finding cites `path:line`. If you could not confirm something by reading, put it under "ยังไม่ได้ตรวจ / ข้อจำกัด", not in the impact table.

## 1. Input

| Input | What to do |
|---|---|
| Plain text in chat | Use it. Restate it in 1–2 sentences. |
| Jira key / Confluence link | If the `requirement-version-resolver` skill is installed, run it first and use its clean text. Else use an Atlassian tool if one is connected. Else ask the user to paste the text. |
| PR / branch | Read its description and `git diff --stat <base>...<branch>` to find the touched files; those become seeds. |
| Targets (`OrderService`, `OrderService#cancel`, `/api/orders`, `table:orders`, `config:shop.order.max-items`, `topic:order-created`) | Use them directly as seeds. |
| Nothing | Ask what change is planned. Stop. |

Arguments: `quick` (high-level estimate, see below), `depth=N` (how far to follow types, default 2; use 1 for a quick check, 3 for shared/core code), `save` (write the report).

If the change is **already written** (the user asks what their branch or uncommitted code affects), say that `nocode-kt-change-review` compares it with the old code and ask whether to switch.

If the request is to **remove or revert** a feature, say that `revert-impact-assessment` covers that case and ask whether to continue here anyway.

## Quick mode (`quick`)

For a high-level estimate (planning, sizing a ticket, deciding whether to split), before anyone has looked at the code closely:
- Do steps 1–4 with `--depth 1`, then read only the depth-0 files and the controllers/listeners/jobs the scan lists. Skip the per-file reading of step 5 and the full checklist; check only the checklist headings API contract, Data, Integration and Security.
- Report only: TL;DR, change points, modules and layers touched (counts, not a file table), contracts, top 3 risks, questions, limits. Target 30–60 lines and title it "Impact Analysis (quick)".
- Say what a full run would add, and that after coding `nocode-kt-change-review` checks the real diff.

## 2. Context (cheap first)

1. If `docs/codebase/CODEBASE.md` (or `CODEBASE.md`) exists, read it: stack, layering, MVC/WebFlux, transaction convention, test command, ⚠️ Watch out. Note its `Last updated` date; older than 2 weeks → say so in the report (do not regenerate it, that is the job of `kt-springboot-starto codebase` or `codebase-summary-kt-springboot`).
2. If it does not exist, run the index once:

```bash
node <skill>/scripts/ia-scan.mjs <project-root> --index
```

It lists build files, modules, endpoints, entities, topics, scheduled jobs and outbound clients. Read the build file (`build.gradle.kts` / `pom.xml`) for Kotlin/Spring versions only if the change depends on them.

## 3. Seeds: turn the requirement into change points

From the requirement, list what will most likely have to change, as seeds:
- named or implied **endpoints** (`/api/orders`, GraphQL field names),
- **types** (service, entity, DTO, enum) and **functions** (`Class#method`),
- **tables / columns** (`table:orders`), **config keys** (`config:`), **topics** (`topic:`),
- business words with no code name yet (`text:refund`).

Find the code names by reading the index, CODEBASE.md, and `git grep -n` on the requirement's nouns. Keep 1–6 seeds; more usually means the requirement should be split.

**Stop and ask only if** you cannot tell which code the requirement means (two candidate services, a feature name with no match). Ask once, listing the candidates with paths, recommended one first. Otherwise state the seeds and continue.

## 4. Scan (script)

```bash
node <skill>/scripts/ia-scan.mjs <project-root> --seed <seed> [--seed <seed>...] --depth 2
```

Add `--json` if you want to post-process. The script prints, per seed, where it is declared, then every file that uses it (depth 0 = declares, 1 = uses directly, 2+ = through another type), grouped by layer, and sections for: endpoints in hit files, entities/tables, migrations/SQL, GraphQL/Avro/Proto schemas, topics/listeners, scheduled jobs, outbound clients, config files and keys, `@Transactional`/security/cache in hit files, tests that reference hit code, and **main types no test references**. It also prints a size bucket (S ≤5 main files and 1 module, M ≤20 and ≤2 modules, L otherwise).

Treat its output as **a candidate list, not the answer**: it is a regex scan and both over- and under-reports. If it prints `⚠ Stopped at --max-files`, narrow the seeds or lower `--depth`; never present a truncated list as complete.

## 5. Read and judge

Read every depth-0 and depth-1 main file at the lines given, and depth-2 files enough to decide whether they really change. For each file decide one of:
- **ต้องแก้** (must change) — the requirement cannot be met without editing it,
- **ต้องตรวจ** (verify) — behaviour may change through it; needs a test or a look,
- **ไม่กระทบ** (false positive) — drop it, and say why in one line if it looked relevant.

Then walk `references/kt-spring-checklist.md` against the hit files. It covers API contract, DTO/validation, JSON (Jackson, nullability, defaults), DB schema and migrations, JPA (lazy loading, cascades, `@Version`), transactions, coroutines/WebFlux, messaging, outbound clients, config/profiles, security, cache, scheduled jobs, multi-module/shared libraries, and consumers outside this repo. Only report items that apply; a checklist item that you could not verify goes under limits.

Score risk with `references/risk-rubric.md`: each finding gets 🔴 High / 🟡 Medium / 🟢 Low **with the reason from the rubric**, and the overall risk is the highest finding. Mark breaking changes explicitly and name who breaks (endpoint caller, topic consumer, other module).

Unknowns: tag each 🔴 (a guess here is expensive: contract values, error codes, enum values, field names, schema, money/state rules) or 🟡 (wording, labels, cosmetic). These tags match `dev-workflow`, so the list can be handed over as is.

## 6. Report

Write it with the layout in `references/report-template.md`. Sections, in order: TL;DR, requirement and assumptions, change points, impact table, contracts, breaking changes, data and migration, tests, risks, questions, limits, next step.

Rules:
- Lead with the TL;DR: overall risk, size, breaking yes/no, and one-line recommendation (go / go after answers / split / needs design).
- Impact table rows are files you read, with `path:line`, layer, why, and ต้องแก้/ต้องตรวจ. Group by module when there is more than one.
- Never estimate effort in hours or days; give size S/M/L and what drives it.
- Keep it decision-ready: target 60–150 lines. More than ~25 rows in the impact table → group by package and list only the must-change files individually.

## 7. Self-check, show, save

Before showing it, check:
1. Every `path:line` exists and says what the report claims.
2. Every 🔴 has a reason from the rubric.
3. Each endpoint, table, topic and config key listed is one the change really touches, not just one that lives in a hit file.
4. Limits list what was not checked (reflection, string-built names, other repos, consumers outside the repo, prod data volume).
5. No source file was changed: `git status --porcelain` shows nothing new except the report.

Show the full report in chat.

With `save`: write it to `.task/{ticket-or-branch-slug}-ia.md` (the slug rules and folder `dev-workflow` uses for `.task/{slug}-ac.md`, so both files sit together). If the file exists, show the difference and ask before overwriting. Never commit it.

Without `save`: end with one line offering to save it, and one line saying the next step is `dev-workflow` (which can read the report's questions and 🔴 list as its Gap Check input), and that once the code is written `nocode-kt-change-review` reads this report to check what is missing or extra.

## What this skill does not do

Write or change code, tests, migrations or config; review code already written (`nocode-kt-change-review`); run the build, tests or app; estimate in time; analyse removing a feature (`revert-impact-assessment`); analyse Next.js or other stacks; check repos or services outside the current project (it lists them as limits); regenerate CODEBASE.md.
