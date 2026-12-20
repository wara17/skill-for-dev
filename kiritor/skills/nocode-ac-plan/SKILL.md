---
name: nocode-ac-plan
description: "Read-only acceptance-criteria analysis for Kotlin + Spring Boot and Next.js repos. Give it AC (pasted text or a file). For each AC it shows the AC rewritten as Given/When/Then, what is vague or missing, the work per layer with likely files, test cases (happy, negative, boundary, permission) with the test level, synthetic sample data built from the real request DTOs and zod schemas, and the expected results. When code was already changed, it also lists behaviour the change adds that no AC covers and proposes new AC, plus AC the change does not seem to touch. Never edits code. Use for \"nocode-ac-plan\", \"วิเคราะห์ AC\", \"AC ต้องทำอะไรบ้าง\", \"test case จาก AC\", \"ควรมี AC เพิ่มไหม\", \"analyze acceptance criteria\", \"test plan for this story\"."
argument-hint: "<AC text or file> [plan|branch|wip|wip-only|commit=<sha>] [base=<ref>] [qa] [csv] [save]"
---

# AC plan (no code changes)

Goal: from the acceptance criteria, tell the team **what to build, how to test it, with which data, and what result to expect**. If code was already written, also show **which behaviour has no AC yet** so the AC can be completed.

Talk to the user in their language. Write the report in the user's language too. Keep code names, paths and test names in English.

## Hard rules
- **Read-only.** Never edit, create, delete, stage, commit, stash, reset or check out anything in the user's working tree. Never run install, build, tests or the app. Read-only git only.
- The only file this skill may write is its report, and only with `save`: `.task/{slug}-ac-plan.md` (plus `.task/{slug}-test-cases.csv` with `csv`). Never commit them.
- **Sample data is synthetic.** Never copy real customer data, production values, secrets, tokens or env/config values into the report, even if the user pastes logs or the repo contains them. Use `example.com` emails, fake names, and test-only ids.
- Never invent endpoints, fields or rules. Anything not in the AC or the code is a **question** or an **assumption**, labelled as such.

`<skill>` below means this skill's directory.

## 0. Input

- **AC:** the text the user pasted, or a file path they named. If there is no AC, ask for it. Do not guess the story from the code.
- **Mode:**
  - `plan`: AC only; ignore code changes.
  - default (auto): also compare code changes if there are any. Committed and uncommitted changes together → ask which: `wip` (base → working tree), `branch` (base → HEAD), `wip-only` (uncommitted only).
  - `commit=<sha>` or `commit=<a>..<b>`: compare those commits.
- `base=<ref>`: base branch (default origin/HEAD, main, master, develop).
- `qa`: the report leads with the test-case table (manual steps spelled out) for QA.
- `csv`: with `save`, also write the test cases as CSV (columns in `references/report-template.md`).

## 1. Scan (read-only)

Write the AC to stdin of the scanner; never into the repo:

```bash
node <skill>/scripts/ac-scan.mjs <repo> --ac - [--mode plan|branch|wip|wip-only|commit] [--base <ref>] [--commit <sha>] <<'AC'
<the AC text>
AC
```

It reports:
- the stack (kotlin / next / both)
- each AC item: Given/When/Then or free text, vague words, numbers, and missing-case checks by topic (create, update, delete, list, money, date, auth, file, notify, external, status, input)
- code candidates per AC by name: endpoints, routes, Server Actions, request models, entities
- request models (Kotlin DTOs with Bean Validation, zod schemas) with fields, constraints and **sample values**: valid, boundary and invalid, each with the reason
- with changes: the behaviours the change **adds** (endpoint, route, action, field, validation, error, status, auth check, redirect, config/env key, event, job, migration), each marked ✅ with the AC that names it or ❓ no AC; and the AC that no change seems to touch

`scripts/git-range.mjs` (base detection and changed files) is used by the scanner.

The name matching is only a hint: AC are often in Thai and code in English. **Judge coverage by meaning.** Read the candidate files and the diff yourself before you decide that an AC is covered or a behaviour has no AC.

Then read:
- `docs/codebase/CODEBASE.md`, `AGENTS.md` and `docs/conventions/*` if present: layering, test tools, naming
- the candidate files and 1–2 similar features, to name real files and copy real test patterns
- existing tests near those files: which test tools, and how a similar test is written

## 2. Analyse each AC

Use `references/ac-analysis.md`:
1. **Rewrite** the AC as Given/When/Then. Keep the meaning. Mark anything added as an assumption.
2. **Quality:** vague words → ask for a number or rule; missing Then → ask for the expected result; several behaviours in one AC → split into AC-n.a, AC-n.b; conflicts with another AC or with current code → flag.
3. **Missing cases:** go through the scan's checks for the topic and keep the ones that apply. Each kept case becomes a test case and, if the expected result is unknown, a question.
4. **Work to do,** per layer, with likely files (new or changed), from the stack in `references/test-design.md`:
   - Kotlin: endpoint, request/response DTO + validation, service rule, entity / migration, client, event
   - Next: page/route, form + zod schema, Server Action or Route Handler, data function, UI states (loading / empty / error)

## 3. Test design

Use `references/test-design.md` and `references/sample-data.md`. For every AC:
- **Test cases:** id `TC-{ac}-{n}`; type: happy / negative / boundary / permission / error-from-dependency; level: unit / slice-integration / e2e / manual; steps.
- **Sample data:** start from the scan's sample values for the real model. Add a full request or form example per happy path, and one invalid example per rule. Use the boundary pairs (max / max+1, min / min-1).
- **Expected result:**
  - API: status code, the body shape or key fields, the error body
  - UI: what the user sees (message text if the AC gives it, field error, redirect)
  - Data: rows created or changed, events published
  - Unchanged state on failure
- Pick the cheapest level that proves the AC. Kotlin: rules → unit; HTTP contract and validation → `@WebMvcTest`; queries → `@DataJpaTest`. Next: schema and action → unit; page states → component; whole journey → e2e. Add manual checks only where automation is not worth it, such as visual or copy text.

## 4. Code already changed (when the scan found changes)

Use `references/ac-analysis.md`, section "AC gaps from code":
- **Behaviour without AC** (❓ that stays ❓ after reading the diff): propose a **new AC** in Given/When/Then, with its test cases. Typical cases:
  - a new endpoint or route
  - a new required field or validation rule
  - a new error or status
  - a permission check
  - a redirect
  - a config or env flag that changes behaviour
  - an event sent to another system
  - a scheduled job

  Say why it matters, for example "admins only can cancel: not in any AC, QA would not test a non-admin".
- **AC with no matching change:** check by meaning. If it is really missing, list it as "not implemented yet?", with the file where it would go.
- **Behaviour that contradicts an AC:** list it with the AC text and the code line.

Never decide for the PO. New AC are proposals for the PO to accept or reject.

## 5. Report

Use `references/report-template.md`. Order: summary → questions for the PO → per AC (rewrite, work, test cases, data, expected) → AC gaps from code (if any) → traceability table (AC → work → tests). With `qa`, the test-case table comes first.

With `save`: write `.task/{slug}-ac-plan.md`, where slug is the ticket id if one is in the AC or the branch name, else `ac-plan-{date}`. With `csv`, also write `.task/{slug}-test-cases.csv`. Tell the user the paths. Never commit them.

## What this skill does not do

It does not write code, tests or migrations, run the tests or the app, fetch AC from Jira or other tools, or accept AC on the PO's behalf.
