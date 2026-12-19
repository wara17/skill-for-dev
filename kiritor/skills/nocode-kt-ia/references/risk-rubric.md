# Risk rubric

Give every finding one level and quote the matching row as its reason. The overall risk is the highest finding. If a finding fits two rows, take the higher one.

## 🔴 High — breaks others or is costly to undo

| Area | Condition |
|---|---|
| API contract | Removes or renames an endpoint, path variable, query param, request/response field or GraphQL field; changes a field's type or nullability; changes HTTP status or error code callers rely on |
| DB | Drops/renames a column or table, adds `NOT NULL` without default, changes a type, adds a unique constraint, or needs a data backfill; any migration on a large or hot table |
| Messaging | Changes a topic name, message schema (field removed/renamed/retyped), key, or ordering; consumers live outside this repo |
| Shared code | Changes a type used by more than one module or by a shared library published to other services |
| Transactions / concurrency | Moves a `@Transactional` boundary, changes propagation/isolation, adds a remote call inside a transaction, or touches optimistic locking (`@Version`) |
| Security | Touches `SecurityFilterChain`, `@PreAuthorize`/roles, token handling, or exposes a new endpoint |
| Money / state | Touches payment, balance, refund, order state transitions, or anything with legal/audit meaning |
| No safety net | Logic that must change has no test referencing it (script section "Main types no test references") and is not trivial |
| Unknown contract value | The requirement omits an identifier others depend on (error code, enum value, event name, field name) |

## 🟡 Medium — contained, but needs care

| Area | Condition |
|---|---|
| API contract | Adds an optional request field or a response field (additive); adds a new endpoint with no security change |
| DB | Adds a nullable column or a new table; adds an index |
| Internal signature | Changes a public function signature with more than 5 callers in the repo |
| Config | Adds a key without a default, changes a default, or differs per profile |
| Cache | Changes what a `@Cacheable` method returns or its key; stale cache after deploy |
| Jobs | Changes a `@Scheduled` job's logic or timing |
| Outbound client | Changes a call to an external service (timeout, payload, retry) |
| Enum | Adds an enum value that is persisted, serialized, or used in a `when` without `else` |
| Tests | Logic is covered, but tests will need updating because behaviour changes |

## 🟢 Low — local and covered

| Area | Condition |
|---|---|
| Local change | Private/internal function, one file, 5 or fewer callers, tests exist |
| Additive code | New class or function with no change to existing behaviour |
| Text | Log messages, comments, labels that no client parses |

## Size (not effort)

From the script, adjusted after reading:

| Size | Must-change main files | Modules | Typical |
|---|---|---|---|
| S | ≤ 5 | 1 | one endpoint or service method |
| M | ≤ 20 | ≤ 2 | a feature slice: controller → service → repository + migration |
| L | > 20 | > 2, or any 🔴 contract change with outside consumers | split the work or write a design first |

Never convert size to hours or days.
