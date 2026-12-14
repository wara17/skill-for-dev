---
name: my-skill
description: "What the skill does and when to use it, in one or two sentences. Name the requests that should trigger it, e.g. \"do X\", \"ทำ X ให้หน่อย\"."
argument-hint: "[arg1] [arg2]"
---

<!--
Template for a new kiritor skill. Copy to kiritor/skills/<name>/SKILL.md, then:
- `name` must equal the folder name: lowercase letters, digits and "-" only (Copilot silently skips other names).
- Keep `description` under 1024 characters.
- Keep the `## Progress` section; list your real stages and keep the numbering in step with the headings below.
- Every file you add under references/, scripts/ or assets/ must be linked from this file (or from a linked .md).
- Delete this comment.
-->

# My Skill

Goal: one sentence on what the user has after this skill runs.

Talk to the user in their language. Write code, file names and commands as they are.

Flow: **Step one → Step two → Step three**.
Never change project files before the user confirms (delete this line if the skill only reads).

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Progress

Stages: Step one, Step two, Step three
Before starting each stage, print one line on its own: `▶ [n/3] <stage>` (for example `▶ [1/3] Step one`). Keep it on its own line; the optional kiritor progress dashboard reads it. It does not change any step below.

## 1. Step one

What to read or detect. Read-only.

## 2. Step two

What to ask or decide. Ask all questions in one message, recommended option first. Wait for answers.

## 3. Step three

What to write or run, and how to verify it. Report what changed, what ran and what is left.

## What this skill does not do

List what is out of scope and which skill to use instead.
