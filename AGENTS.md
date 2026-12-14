# Rules for AI agents working in this repo

This repo holds Claude Code / Copilot skills. The `kiritor/` folder is a plugin that bundles several skills; new skills go there.

## Adding a skill to kiritor

1. Copy `kiritor/templates/SKILL.template.md` to `kiritor/skills/<name>/SKILL.md` and fill it in.
2. `name` = folder name (lowercase letters, digits, `-`). Keep the `## Progress` section with the real stage list and `▶ [n/N] <stage>` markers.
3. Every file in the skill folder must be linked from its markdown (`tests/kiritor/skill-inventory.test.mjs` fails on broken or unlinked files).
4. Scripts get tests in `tests/kiritor/<script>.test.mjs` (node:test, coverage ≥ 95%).
5. Add the skill to the table in `kiritor/README.md`, add its `.skill` unzip command to `kiritor/README-claude.md` and `kiritor/README-copilot.md`, update the description in `kiritor/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`, and bump `version` in plugin.json.
6. Rebuild the `.skill` files and check:

```bash
cd kiritor/skills && for s in */; do s=${s%/}; rm -f ../$s.skill; zip -q -r -X ../$s.skill $s; done
```

```bash
node --test tests/kiritor/*.test.mjs && claude plugin validate ./kiritor && claude plugin validate .
```

7. Run `/kiritor:skill-explainer <name>` and fix what its "Gaps" section finds.

## General

- Docs for people (README, USAGE) are in Thai; SKILL.md and code comments are in English.
- Do not change `kiritor/progress/hook.mjs` so that it prints output or exits non-zero: hook output goes into the agent's context and exit code 2 blocks tools.
