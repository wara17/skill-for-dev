# Report template

Write the report in the user's language. Keep code names in English. Drop sections that are empty.

```markdown
# AC plan: {story / ticket}
Repo: {name} · stack: {kotlin|next|both} · {date}
Mode: {plan | compared with {range}}

## Summary
- {n} AC → {n} after splitting · {n} test cases ({h} happy, {x} negative/boundary, {p} permission) · {q} questions for the PO
- Biggest risks: {one line each}
- {With changes:} {n} behaviours in the code without an AC → {n} proposed new AC · {n} AC not found in the code

## Questions for the PO (answer before or during the build)
1. AC2 "เร็ว": how fast? Proposal: p95 < 2 s for 1,000 rows.
2. AC3: when the partner API is down, show an error or queue and retry?

## AC1: {short title}
**Original:** {text}
**Rewritten:**
Given … / When … / Then … (`← assumption` where added)

**Work to do**
| Layer | What | File (new / change) |
|---|---|---|
| API | POST /api/orders | `order/OrderController.kt` (change) |
| Validation | quantity 1–50 | `order/CreateOrderRequest.kt` (change) |
| Rule | stock check | `order/OrderService.kt` (change) |
| Data | new column `note` | `db/migration/V13__add_order_note.sql` (new) |

**Test cases**
| ID | Type | Level | Given | When | Data | Expected |
|---|---|---|---|---|---|---|
| TC-1-1 | happy | slice | logged-in customer | POST /api/orders | valid example | 201, status PENDING, 1 row in orders |
| TC-1-2 | boundary | slice | 〃 | 〃 | quantity 51 | 400, error on `quantity`, no row |
| TC-1-3 | permission | slice | not logged in | 〃 | valid example | 401 |

**Sample data**
- valid: `{ "customerName": "Test Customer 01", "email": "user01@example.com", "quantity": 1 }`
- invalid: quantity `0` (below 1), `51` (above 50), `1.5` (not integer); email `"not-an-email"`

## AC gaps from code (only when code was compared)
### Behaviour with no AC → proposed new AC (confirm with PO)
| Found in code | Where | Proposed AC | Test cases |
|---|---|---|---|
| DELETE /api/orders/{id}, admin only | `OrderCancelController.kt:18` | AC-new-1: Given an admin… When cancel… Then CANCELLED. Given a customer… Then 403 | TC-N1-1, TC-N1-2 |

### AC not found in the code
- AC3 "email confirmation": no send call in the change; it would go in `order/OrderService.kt` after save. Not done yet?

### Code that contradicts an AC
- AC1 says `note` is optional; `CreateOrderRequest.kt:12` has `@NotBlank`.

## Traceability
| AC | Work items | Test cases | Status |
|---|---|---|---|
| AC1 | 4 | TC-1-1…TC-1-6 | ready |
| AC2 | 2 | TC-2-1…TC-2-3 | blocked by question 1 |
| AC-new-1 (proposed) | 1 | TC-N1-1, TC-N1-2 | waiting for PO |
```

## With `qa`
Put a single test-case table for all AC first (with ID, AC, title, type, level, preconditions, steps, data, expected and priority), then the questions, then the rest.

## CSV (with `csv` and `save`)
Columns: `id,ac,title,type,level,preconditions,steps,data,expected,priority`. Write UTF-8 with a header row. Quote fields that contain commas.
