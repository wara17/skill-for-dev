# Criteria and scoring

Score each option 1–5 on each criterion (5 = best for the team). Write the reason in a few words next to the score. Weighted total = Σ(score × weight). Show the weights in the table header.

| Criterion | What 5 means | What 1 means | Default weight |
|---|---|---|---|
| Meets requirement | every must and most shoulds | misses a must (then drop it instead) | 3 |
| Effort | ≤ 2 days, one person, no new skills | weeks, several people or new skills | 2 |
| Risk | known pattern, small blast radius, easy rollback | new tech, touches money/auth/data, hard rollback | 2 |
| Fit with repo | reuses existing code, libs and rules | new style, breaks a convention or ADR | 2 |
| Scale / performance | handles 10× the stated load | already near its limit at the stated load | 1 |
| Cost to run | no new infra or licence, no extra ops | new paid service, on-call, extra infra | 1 |
| Cost to change later | easy to swap or remove | locks in a vendor, a schema or a contract | 1 |
| Security / compliance | no new data flows or secrets | new external data flow, PII leaves the system | 1 |
| Time to first value | usable this sprint | value only at the end | 1 |

## Weights

- `weights=effort:3,risk:2` overrides only the criteria named; the rest keep the defaults.
- Raise a weight when the requirement says it matters: a deadline → effort and time to first value; "high traffic" → scale; "PII", "bank", "health" → security; "MVP", "PoC" → effort, lower scale and cost to change later.
- Say in one line which weights you changed and why.

## Effort sizes

| Size | Days (one dev) | Typical shape |
|---|---|---|
| S | 0.5–2 | change in one module, existing pattern |
| M | 3–7 | several layers or a new table, one integration |
| L | 8–20 | new service, infra or library, migration of existing data |
| XL | > 20 | split it: say how |

Add what drives the size ("most of it is the backfill of old rows").

## Risk

- **low:** known pattern in this repo, behind a flag or easy to roll back.
- **med:** new library or integration, or touches shared code used in many places.
- **high:** money, auth, data migration, external partner contract, or no way to roll back.

## Close calls

If the top two totals are within about 10%, do not hide it: say "judgement call" and name the question whose answer decides.
