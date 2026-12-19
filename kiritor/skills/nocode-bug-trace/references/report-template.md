# Bug trace report template

Write in the user's language; keep code, paths, commands and ids as they are. Every claim carries `path:line` or a commit sha. Mark each cause **Confirmed** (seen in code/git), **Likely** (fits the evidence, not proven) or **Ruled out**.

```markdown
# Bug: <one-line symptom>

Stack: <kotlin | next> · Input: <stack trace | log | message | digest> · History window: <all | since … | good..bad>
Reported: <when / environment, as the user said>

## 1. Summary
<2–4 sentences: what fails, the most likely cause, the most likely commit, and how sure we are.>

## 2. Error
- Root cause: `<Type>: <message>` (ids and values masked)
- Wrapped by: <chain>
- Where it ran: <server component / client / route handler / controller / listener / job>

## 3. Failing code
`path:line` in `function()`
```<lang>
<the line ±2>
```
Why it fails here: <reasoning tied to the code>

## 4. Causes considered
| # | Cause | Evidence | Status |
|---|-------|----------|--------|
| 1 | <cause> | `path:line`, commit | Confirmed / Likely / Ruled out |

## 5. Suspect commits
| Rank | Commit | Date | Author | What changed | Why suspect |
|------|--------|------|--------|--------------|-------------|

Bisect (only if not sure; run it yourself, it checks out commits):
    git bisect start <bad> <good>
    git bisect run <command that fails when the bug happens>
    git bisect reset

## 6. Same code path (what else may be broken)
- Other callers: …
- Entry points to retest: <endpoints / routes / listeners / jobs>
- Tests that touch it: … (or **none** → 🔴 add one)

## 7. Fix
1. <smallest safe fix, with the file and what to change>
2. <the guard / validation / test that stops it coming back>
Not recommended: <tempting fixes that hide the bug>

## 8. Tests to add
- <test name>: <given / when / then that reproduces this bug>

## 9. Still unknown
- <what the evidence can't tell; what the user could paste next (full trace, server log with digest, request payload with values masked)>
```

Rules:
- No secrets, tokens, cookies, emails or personal data from the pasted log in the report: mask them (`<id>`, `<email>`).
- Author names only, never emails.
- If no frame maps to this repo, say so in the summary and base the report on the message search and history.
