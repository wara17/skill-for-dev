# Report template

Write the report in the user's language. Keep code, library and product names in English. Drop sections that are empty.

```markdown
# Solution options: {requirement short title}
Repo: {name or "no repo"} · stack: {e.g. Kotlin 2.1 + Spring Boot 3.4 / Next.js 16} · {date}

## Summary
- **{n} options:** A {name}: {one line} · B {name}: {one line} · C {name}: {one line}
- **Recommended:** {option}, because {one line tied to the decision drivers}
- **Decide first:** {the one question whose answer may change the choice}

## Requirement as understood
**Goal:** {one or two lines}
| Must | Should | Won't (this time) |
|---|---|---|
| … | … | … |
**Constraints:** {deadline, scale, security, …} · **Assumptions:** {labelled}
**Decision drivers:** 1. … 2. … 3. …

## Option A: {name}
{one-line summary}

**How it works**
1. …
2. …

**Touches in this repo**
| What | Where | New / change |
|---|---|---|
| endpoint | `order/OrderController.kt` | change |
| table `order_reminder` | `db/migration/V14__order_reminder.sql` | new |
| dependency | `spring-boot-starter-mail` (fits Boot 3.4) | new |

| Pros | Cons |
|---|---|
| reuses `NotificationService` (`notify/NotificationService.kt:22`) | email sent inside the request: slow if SMTP is slow |
| no new infra | no retry if the send fails |

**Effort:** S (1–2 days): {what drives it} · **Risk:** low: {why} · **Cost to run:** none new · **Cost to change later:** low: {why}
**Fits when:** {situation}
**Open questions:** {only for this option}

## Option B: {name}
…

## Comparison
Weights: meets 3 · effort 2 · risk 2 · fit 2 · scale 1 · run cost 1 · change cost 1 · security 1 · first value 1 {· changed: effort 3 because of the sprint deadline}

| Criterion (weight) | A {name} | B {name} | C {name} |
|---|---|---|---|
| Meets requirement (3) | 4 no retry | 5 | 5 |
| Effort (2) | 5 S | 3 M | 2 L |
| Risk (2) | 4 | 3 new queue | 3 vendor |
| … | … | … | … |
| **Weighted total** | **{x}** | **{y}** | **{z}** |

## Recommendation
**{Option}.** {2–4 lines why, tied to the drivers.}
**What would change it:** if {condition}, pick {option}.
**Path later:** start with {A}; to move to {B} later, {what to keep clean now}.

## Questions that decide
1. {question} → yes: {option} · no: {option}
2. …

## Considered and dropped
- {option}: {one line why}

## Sources read
- `{path}`: {what it told us}
```

## ADR (only with `adr`)

```markdown
# ADR-{n}: {decision title}
Status: Proposed · Date: {date}

## Context
{requirement, constraints and decision drivers, short}

## Options
- A {name}: {one line}
- B {name}: {one line}

## Decision
{recommended option} (proposed, pending team approval)

## Consequences
- Good: …
- Bad / accepted trade-offs: …
- Follow-ups: …
```
