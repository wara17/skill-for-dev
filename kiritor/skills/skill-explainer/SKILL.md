---
name: skill-explainer
description: "Read one or more skills (SKILL.md plus references, scripts, templates) and explain how to use them: what each does and does not do, prerequisites, inputs and defaults, every point where it stops to ask, ready-to-copy prompts, example output, gaps, and a prompt template to cover those gaps. Several skills: compares them, or, for skills that run one after another, explains the chain: order, files handed from one to the next, seams and one combined prompt. Read-only: never runs the target skills. Use for requests like \"explain skill X\", \"how do I use /kiritor:next-js-starto\", \"compare skill A and B\", \"explain A > B > C\", \"skill นี้ใช้ยังไง\", \"skill พวกนี้ต่อกันยังไง\", \"ขาดอะไรต้องพรอมต์เพิ่ม\"."
argument-hint: "<skill> | <skill> <skill>... | <a> > <b> > <c> | chain <skill>... [parallel] [save] [html]"
---

# Skill Explainer

Goal: after reading the guide this skill writes, the user can call the target skill (or set of skills) correctly the first time, knows what they will get back, and knows what extra prompt to attach for anything the skills do not cover.

Talk to the user in their language (Thai if they write Thai). Keep code, file names, commands and quoted skill text in their original form.

Flow: **Locate → Inventory → Read → (Link) → Write guide → Self-check → (Save)**. Link runs only with more than one skill.
This skill is read-only. Never run the target skill, its scripts against the user's project, or install anything. The only files it may write are the guide (with `save`) and its HTML page (with `html`).

`<skill>` below means this skill's directory (the folder holding this SKILL.md).

## Progress

Stages: Locate, Inventory, Read, Link, Write guide, Self-check, Show
Before starting each stage, print one line on its own: `▶ [n/7] <stage>` (for example `▶ [1/7] Locate`). With one skill, skip Link and go from `▶ [3/7] Read` to `▶ [5/7] Write guide`. Keep it on its own line; the optional kiritor progress dashboard reads it. It does not change any step below.

## 0. Pick the mode

| Argument | Mode | Guide |
|---|---|---|
| one skill | **single** | `references/guide-template.md` |
| several skills, separated by spaces or commas (`a b`, `a, b`) | **multi**: independent skills, compared | `references/multi-template.md` |
| skills joined by `>` or `→` (`a > b > c`) | **chain**, order fixed as written | `references/chain-template.md` |
| `chain a b c`, or words such as "ต่อกัน", "ตามลำดับ", "pipeline", "then" | **chain**, order worked out in step 3b | `references/chain-template.md` |

If several skills are given and it is unclear whether they run together, use multi; when step 3b finds that they name each other or pass files, say so and offer the chain guide.

Flags: `parallel` reads the skills with one subagent each (see step 3); `save` writes the guide and `html` writes it as a web page (step 6).

## 1. Locate the target

Each argument is a skill name (`next-js-starto`, `kiritor:next-js-starto`) or a path to a folder or SKILL.md. Locate every skill given, the same way.

Search in this order and stop at the first hit:
1. The path as given.
2. `.claude/skills/<name>/`, `.github/skills/<name>/`, `.agents/skills/<name>/` in the project.
3. `*/skills/<name>/` in the current repo (plugin source, for example `kiritor/skills/<name>/` or `<plugin>/skills/<name>/`).
4. `~/.claude/skills/<name>/`, `~/.copilot/skills/<name>/`, `~/.agents/skills/<name>/`, and installed plugins (`~/.claude/plugins/**/skills/<name>/`, Copilot's plugin folder).
5. A `.skill` file (zip) with that name: list it with `unzip -l`, extract it into a scratch folder and read it there.

Several matches with different content: list them with their paths and ask which one. No match: list the skills you did find and stop (with several skills, ask about all the missing ones in one message). No argument: list the skills found and ask which one.

## 2. Inventory (script)

```bash
node <skill>/scripts/skill-inventory.mjs <target-skill-dir>
```

It prints the frontmatter, every file with its line count, which files SKILL.md links to, files SKILL.md names that do not exist (**broken**), files nobody links to (**unlinked**), and the project files the skill seems to read or write. Use it as the reading list; it does not replace reading.

With several skills, pass them all in one call; add `--chain` when the user fixed the order:

```bash
node <skill>/scripts/skill-inventory.mjs <dir-a> <dir-b> <dir-c> [--chain]
```

After the per-skill inventories it prints **Links between skills**: which skill names which, files one writes and another reads (handoffs), a suggested order (writers before readers, a skill named one-way by another runs before it), and reads that come before the write in that order. These are hints from word matching: confirm every one by reading.

## 3. Read

Read SKILL.md in full. Then read every file under `references/` that SKILL.md points to, and skim the rest:
- `scripts/`: the header comment, the CLI usage and what it prints. Do not run scripts against the user's project. Running one on an empty scratch folder to show real output is fine if it is clearly read-only.
- `assets/` / `templates/`: the file list and the purpose of each group; open one or two to describe what generated code looks like.
- README / USAGE / TESTING next to the skill or its plugin: use them for install steps and real test results, and say which facts came from them.

While reading, collect: arguments and their defaults, every place the skill **stops and waits** (questions, confirmations), every file it **creates or edits**, commands it **runs**, packages it **installs**, explicit "does not do" items, and hand-offs to other skills.

Several skills: read them one after another in this session, in the order from step 2. Only when the user passed `parallel` (or asked for subagents) give each skill to its own subagent with the inventory output and the list above as instructions, and ask each for notes, not a guide: the facts collected, each with its file and line. Write the guide yourself from those notes and open the files again for anything you quote.

## 3b. Link (several skills only)

Using what you read, not only the script's hints:
- **Order** — chain with `>`: keep it, and flag any handoff that runs backwards. `chain` without order: take the script's suggestion, then fix it from the skills' own words ("This is Step 1-pre", "run X first", "called from Step 2"). Say where each position came from.
- **Who calls whom** — a skill that runs another itself (dev-workflow runs requirement-version-resolver in Step 1) versus skills the user must run in turn. The user should not run a skill twice because both the chain and a parent call it.
- **Handoffs** — for each file or output passed on: who writes it, the exact path each side uses, and who reads it. Output that stays in chat (no file) is a handoff too: it survives only in this conversation.
- **Seams** — path or name mismatches, a reader that expects a header or section the writer does not produce, stale checks (age limits, caches), one skill's stop point that blocks the next, two skills doing the same step, and conditions under which a link is skipped (for example "only if the source is Jira").
- **Multi mode** — overlap instead of handoffs: which skill to pick for which case, what they share, where they differ, and whether they conflict when both are installed (same trigger words, same output files).

## 4. Write the guide

Single mode uses the layout in `references/guide-template.md`; multi mode `references/multi-template.md`; chain mode `references/chain-template.md`. The multi and chain layouts reuse the single sections below in a short form for each skill.

Single-skill sections, in this order:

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
- Keep it scannable: tables for arguments, questions and files; short bullets elsewhere. Target 120–250 lines for one skill; for several, about 60 lines a skill plus the shared sections, and at most 400 lines.
- Gaps must be concrete and checkable ("does not say what happens with pnpm workspaces"), not opinions ("could be better").

## 5. Self-check

Before showing the guide, answer this using only the guide: *"I want to run this skill on my project for the first time. What do I type, what will it ask, and what files will change?"* If the guide cannot answer it, fix the guide.

Multi: also *"Which one do I use for my case?"*. Chain: also *"What do I type at each step, which file carries over to the next, and what breaks if I skip a step?"*

Also check: every path in the guide exists (or is labelled as produced by the target skill), every argument matches the target's `argument-hint` or body.

## 6. Show and save

Show the full guide in chat.

With `save`: write it to `<target-skill-dir>/GUIDE.md` (several skills: `CHAIN-GUIDE.md` or `COMPARE-GUIDE.md` next to the first skill, named after the skills), or ask for another path if that folder is not in the current repo. Never overwrite an existing file without asking; if it exists, show the diff and ask. Remind the user to regenerate the guide when the skill changes.

With `html`: turn the guide into one self-contained page (table of contents, tables, copy buttons, light and dark themes; no network):

```bash
node <skill>/scripts/guide-html.mjs <guide.md> [out.html]
```

It writes next to the markdown guide by default. Without `save`, write the markdown to a scratch file first and put the HTML where `save` would have put the guide, with `.html`. Exit code 2 means the HTML file exists: ask before rerunning with `--force`. Tell the user the full path so they can open it in a browser.

Without `save` or `html`: end with one line offering both.

## What this skill does not do

Run or test the target skills, fix them, or judge whether their rules are right. It does not run a chain to see whether it works. It explains what the skill says. Found problems (broken links, contradictions) are listed under Gaps for the skill author to fix.
