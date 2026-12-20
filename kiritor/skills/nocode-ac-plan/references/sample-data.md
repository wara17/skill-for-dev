# Sample data

Start from the scanner's **Request models and sample values**. They come from the real Kotlin DTO (Bean Validation) or zod schema, so the field names and limits match the code. Then build full examples.

## Rules
- **Synthetic only.** Names like `Test Customer 01`, emails `user01@example.com`, phones `0800000001`, ids such as `ORD-TEST-0001` or `00000000-0000-4000-8000-000000000001`. Never use real customers, production ids, card numbers, tokens or config values, even if the repo or the user's paste contains them. If a real value is needed (for example an existing product code in the test environment), write `TODO: ask for a test-env value`.
- **One valid full example per happy path,** with every required field filled and optional fields shown once.
- **One invalid example per rule,** changing only one field from the valid example, so the expected error is unambiguous.
- **Boundaries in pairs:** max / max+1, min / min-1, 0 and negative for amounts, empty and whitespace for text. For long strings write `"a" × 101`; do not paste 101 characters.
- **Dates** in ISO format (`2026-01-15`, `2026-01-15T09:00:00+07:00`). Add timezone and month-end cases when the AC involves dates.
- **Money:** decimal strings or minor units, as the code uses. Add rounding cases (`0.005`).

## Shapes by stack

### Kotlin: HTTP request
```http
POST /api/orders
Content-Type: application/json
Authorization: Bearer <test token for role CUSTOMER>

{ "customerName": "Test Customer 01", "email": "user01@example.com", "quantity": 1 }
```
Expected: `201 Created`, `Location: /api/orders/{id}`, body `{ "id": "...", "status": "PENDING" }`. Error example: `400` with the repo's error body (ProblemDetail `{ "type", "title", "status", "detail", "errors": [{ "field": "quantity", ... }] }` or the repo's error DTO).

Database preconditions as a short table, not SQL dumps:

| table | key fields |
|---|---|
| customer | id=C-TEST-01, status=ACTIVE |

### Next.js: form input and API mocks
| Field (zod) | Value |
|---|---|
| name | `Test Customer 01` |
| email | `user01@example.com` |

Mocked backend response for the data function or the Server Action's service call:
```json
{ "items": [], "total": 0 }
```
Expected UI: the empty state text (if the AC gives it), no error toast; after submit, a redirect to `/orders/{id}` or an inline field error under `email`.

## CSV columns (with `csv`)
`id,ac,title,type,level,preconditions,steps,data,expected,priority`
Steps and data on one line, separated by ` | `. No real data, same as above.
