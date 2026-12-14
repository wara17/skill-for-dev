---
name: skill-explainer
description: "Read another skill (its SKILL.md plus references, scripts, templates) and explain how to use it: what it does and does not do, prerequisites, inputs and defaults, the step flow with every point where it stops to ask, ready-to-copy prompts, example output, gaps, and a prompt template to cover those gaps. Read-only: never runs the target skill. Use for requests like \"explain skill X\", \"how do I use /kiritor:next-js-starto\", \"skill นี้ใช้ยังไง\", \"อ่าน skill นี้ให้หน่อย\", \"ขาดอะไรต้องพรอมต์เพิ่ม\"."
argument-hint: "<skill-name | path> [save]"
---

# Skill Explainer

Goal: after reading the guide this skill writes, the user can call the target skill correctly the first time, knows what they will get back, and knows what extra prompt to attach for anything the skill does not cover.

Talk to the user in their language (Thai if they write Thai). Keep code, file names, commands and quoted skill text in their original form.

Flow: **Locate → Inventory → Read → Write guide → Self-check → (Save)**.
This skill is read-only. Never run the target skill, its scripts against the user's project, or install anything. The only file it may write is the guide, and only with `save`.

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Progress

Stages: Locate, Inventory, Read, Write guide, Self-check, Show
Before starting each stage, print one line on its own: `▶ [n/6] <stage>` (for example `▶ [1/6] Locate`). Keep it on its own line; the optional kiritor progress dashboard reads it. It does not change any step below.

## 1. Locate the target

The argument is a skill name (`next-js-starto`, `kiritor:next-js-starto`) or a path to a folder or SKILL.md.

Search in this order and stop at the first hit:
1. The path as given.
2. `.claude/skills/<name>/`, `.github/skills/<name>/`, `.agents/skills/<name>/` in the project.
3. `*/skills/<name>/` in the current repo (plugin source, for example `kiritor/skills/<name>/` or `<plugin>/skills/<name>/`).
4. `~/.claude/skills/<name>/`, `~/.copilot/skills/<name>/`, `~/.agents/skills/<name>/`, and installed plugins (`~/.claude/plugins/**/skills/<name>/`, Copilot's plugin folder).
5. A `.skill` file (zip) with that name: list it with `unzip -l`, extract it into a scratch folder and read it there.

Several matches with different content: list them with their paths and ask which one. No match: list the skills you did find and stop. No argument: list the skills found and ask which one.

## 2. Inventory (script)

```bash
node <skill>/scripts/skill-inventory.mjs <target-skill-dir>
```

It prints the frontmatter, every file with its line count, which files SKILL.md links to, files SKILL.md names that do not exist (**broken**), and files nobody links to (**unlinked**). Use it as the reading list; it does not replace reading.

## 3. Read

Read SKILL.md in full. Then read every file under `references/` that SKILL.md points to, and skim the rest:
- `scripts/`: the header comment, the CLI usage and what it prints. Do not run scripts against the user's project. Running one on an empty scratch folder to show real output is fine if it is clearly read-only.
- `assets/` / `templates/`: the file list and the purpose of each group; open one or two to describe what generated code looks like.
- README / USAGE / TESTING next to the skill or its plugin: use them for install steps and real test results, and say which facts came from them.

While reading, collect: arguments and their defaults, every place the skill **stops and waits** (questions, confirmations), every file it **creates or edits**, commands it **runs**, packages it **installs**, explicit "does not do" items, and hand-offs to other skills.

## 4. Write the guide

Use the layout in `references/guide-template.md`, sections in this order:

1. **Summary** — one paragraph, then "does" / "does not" lists.
2. **When to use / when not** — include which sibling skill to use instead, if any.
3. **Before you run** — prerequisites (stack, files, tools, state of git) and install.
4. **How to call** — the command (for a plugin skill `/<plugin>:<name>` in both Claude Code and Copilot), every argument with its default, and what the skill detects by itself so the user need not say it.
5. **What it will ask you** — each stop point, the options, the recommended option, and a sample answer.
6. **Steps it runs** — numbered, marking which steps are read-only and which write.
7. **Ready-to-copy prompts** — minimal, full (answers pre-supplied so it asks less), and 1–2 edge cases.
8. **Example output** — what the user will see in chat (tables, questions, report) and the files produced, with a short excerpt of the most important one. Build examples only from the skill's own text, templates and test results. Label every example "ตัวอย่าง (จากเนื้อหา skill ไม่ได้รันจริง)" or the equivalent in the user's language.
9. **Gaps and limits** — things the skill does not handle, cases it does not mention, and broken/unlinked files from the inventory. For each gap, say what happens if the user ignores it.
10. **Add-on prompt template** — a block the user copies and fills to cover the gaps, using the skill's real argument names.
11. **Sources** — the files read, with paths.

Rules:
- Every claim must come from a file you read. If the skill is silent, write "skill ไม่ได้ระบุ" (not specified), do not guess.
- Quote the skill's own words for anything that is a hard rule (for example "never overwrite").
- Keep it scannable: tables for arguments, questions and files; short bullets elsewhere. Target 120–250 lines.
- Gaps must be concrete and checkable ("does not say what happens with pnpm workspaces"), not opinions ("could be better").

## 5. Self-check

Before showing the guide, answer this using only the guide: *"I want to run this skill on my project for the first time. What do I type, what will it ask, and what files will change?"* If the guide cannot answer it, fix the guide.

Also check: every path in the guide exists (or is labelled as produced by the target skill), every argument matches the target's `argument-hint` or body.

## 6. Show and save

Show the full guide in chat.

With `save`: write it to `<target-skill-dir>/GUIDE.md`, or ask for another path if that folder is not in the current repo. Never overwrite an existing file without asking; if it exists, show the diff and ask. Remind the user to regenerate the guide when the skill changes.

Without `save`: end with one line offering to save it.

## What this skill does not do

Run or test the target skill, fix the target skill, or judge whether its rules are right. It explains what the skill says. Found problems (broken links, contradictions) are listed under Gaps for the skill author to fix.
