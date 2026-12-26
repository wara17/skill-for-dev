---
name: nocode-solution-options
description: "Read-only solution options for a requirement. Give it a requirement (pasted text, a file, or a ticket the user pasted) and it lists the realistic ways to build it (usually 2 to 4), each with how it works, the files or components it touches in this repo, pros, cons, effort, risk, cost to run and to change later, and when to pick it. It compares them in one table against criteria the user can weight, recommends one with the reason and what would change the choice, and lists the questions that decide between options. Grounded in the current repo when there is one (stack, versions, existing patterns and libraries); works without a repo too. Never edits code. Use for \"nocode-solution-options\", \"มีกี่วิธี\", \"ทำได้กี่แบบ\", \"ข้อดีข้อเสีย\", \"เสนอทางเลือก\", \"เลือกวิธีไหนดี\", \"solution options\", \"how many ways can we do this\", \"pros and cons\", \"compare approaches\", \"trade-offs\"."
argument-hint: "<requirement text or file> [options=<n>] [weights=<criterion:weight,...>] [no-repo] [adr] [save]"
---

# Solution options (no code changes)

Goal: from one requirement, show the team **how many realistic ways there are to build it, what each costs and risks, and which one to pick and why**, so they can decide before anyone writes code.

Talk to the user in their language. Write the report in the user's language too. Keep code names, paths, library and product names in English.

## Hard rules
- **Read-only.** Never edit, create, delete, stage, commit, stash, reset or check out anything in the user's working tree. Never run install, build, tests or the app. Read-only git and file reads only.
- The only file this skill may write is its report, and only with `save`: `.task/{slug}-options.md` (with `adr`, also `.task/{slug}-adr.md`). Never commit them.
- **Real options only.** Each option must be buildable in this repo with its stack and versions, or say exactly what it would add (library, service, infra). No straw men put in only to lose: if an option is clearly bad, drop it and say in one line why it was dropped.
- **No invented facts.** Never invent files, endpoints, library features, prices or benchmarks. Anything not in the requirement, the repo, or a source you read is an **assumption** or a **question**, labelled as such. Effort is a range (S / M / L, or days), not a promise.
- Never copy secrets, tokens, env values or customer data into the report.
- Recommend, never decide. The choice belongs to the team.

`<skill>` below means this skill's directory.

## 0. Input

- **Requirement:** the text the user pasted, or a file path they named. If there is none, ask for it. If it is too vague to have options (no goal, no who/what), ask up to 3 short questions first, all in one message; otherwise go on and list assumptions.
- `options=<n>`: how many options to show (default: as many as are really different, 2 to 4; never pad to reach a number).
- `weights=...`: weight the criteria, e.g. `weights=effort:3,risk:2,scale:1`. Default weights are in `references/criteria.md`. If the requirement states a priority ("ต้องเสร็จสัปดาห์นี้", "must handle 10k rps"), weight it up and say so.
- `no-repo`: ignore the working directory; answer from the requirement alone.
- `adr`: also write the choice as an Architecture Decision Record (`references/report-template.md`, ADR section) with status "Proposed".

## 1. Understand the requirement

Write back, short:
- **Goal:** what must be true when it is done, in one or two lines.
- **Must / should / won't:** split the requirement. Mark anything you added as an assumption.
- **Constraints:** deadline, scale (users, rows, rps), latency, security or compliance, budget, team skills, systems it must talk to. Unknown ones become questions.
- **Decision drivers:** the 2–4 things that will really decide between options (e.g. "must be live in 1 sprint", "data must not leave our DB").

## 2. Read the repo (skip with `no-repo` or when there is no repo)

Read only what helps to judge the options:
- `docs/codebase/CODEBASE.md`, `AGENTS.md`, `CLAUDE.md`, `docs/conventions/*`, `docs/adr/*` if present: layering, rules, past decisions. An option that breaks a written rule or ADR must say so.
- Build files for stack and versions: `package.json`, `build.gradle(.kts)`, `pom.xml`, `go.mod`, lockfiles. An option that needs a newer version than installed must say so.
- 1–3 places that already do something similar (search by the requirement's nouns and verbs). Reusing an existing pattern or library is often an option by itself and usually the cheapest.
- Infra hints: `docker-compose*`, `Dockerfile`, `k8s/`, `helm/`, `.github/workflows/`, `application*.yml`, `.env.example` (key names only). These tell you what already runs (queue, cache, scheduler, DB) and what would be new.

Note each fact with its source (`path:line` or file). Keep the reading short: this is for choosing, not for planning every file.

## 3. Find the options

Use `references/option-patterns.md` to make sure the main shapes were considered, then keep only the ones that fit:
- Start from the **simplest thing that meets the must-haves**, often reuse or extend what exists.
- Add options that differ in a **real trade-off** (build vs buy, sync vs async, now vs scalable, client vs server, config vs code). Two options that differ only in a library name are one option with a note.
- Include **"don't build / do less"** when it is realistic (manual process, existing tool, feature flag off, smaller scope) and say what it gives up.
- Drop options that break a hard constraint. List them under "Considered and dropped" with one line each.

For each kept option write (template in `references/report-template.md`):
1. **Name** and one-line summary.
2. **How it works:** 3–6 steps or a small flow (`A → B → C`). A mermaid diagram only if the flow has more than 3 parts.
3. **What it touches in this repo:** files, modules, tables, config, with new vs change. New dependencies or infra, with the version that fits the stack.
4. **Pros** and **cons**: concrete and about this requirement and repo ("reuses `NotificationService`, no new infra"), not generic ("flexible").
5. **Effort** (S/M/L with a day range and what drives it), **risk** (low/med/high with the reason), **cost to run** (infra, licence, ops work), **cost to change later** (how hard to move to another option).
6. **Fits when:** the situation where this is the best choice.
7. **Open questions** that only matter for this option.

## 4. Compare and recommend

Use `references/criteria.md`:
- One table: options × criteria, each cell a short word plus score 1–5, and a weighted total. Show the weights used.
- **Recommendation:** the option, in 2–4 lines why, tied to the decision drivers. If the totals are close (within ~10%), say it is a judgement call and name the deciding question.
- **What would change the choice:** "If traffic goes above X, pick B", "If we may use a paid service, pick C".
- **Path between options:** whether you can start with one and move to another later, and what to do now so that move stays cheap.
- **Questions that decide:** numbered, each with the option it points to for each answer.

## 5. Report

Use `references/report-template.md`. Order: summary (options in one line each + recommendation) → requirement as understood → options → comparison table → recommendation → questions → considered and dropped → sources read. Drop empty sections.

With `save`: write `.task/{slug}-options.md`, where slug is a ticket id if one is in the requirement, else the branch name, else `options-{date}`. With `adr`, also write `.task/{slug}-adr.md`. Tell the user the paths. Never commit them.

After the report, offer the next step in one line: plan the chosen option with `/kiritor:nocode-kt-ia` (Kotlin), `/kiritor:nocode-ac-plan` for test cases, or build it with the team's implementation workflow.

## What this skill does not do

It does not write code, tests, migrations or config, run anything, fetch tickets from Jira or other tools, look up live prices, or make the decision for the team.
