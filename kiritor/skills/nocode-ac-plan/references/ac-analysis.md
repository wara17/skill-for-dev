# AC analysis

## Rewrite as Given/When/Then

```
AC2 (original): ผู้ใช้ยกเลิกคำสั่งซื้อได้
AC2 (rewritten):
  Given a logged-in customer with an order in status PENDING
  When they cancel the order
  Then the order status becomes CANCELLED
  And the stock is returned            ← assumption: confirm with PO
```

Rules:
- Keep the meaning. Anything not in the original is marked `← assumption` and becomes a question.
- One behaviour per AC. Split "can create, edit and delete" into AC-n.a / b / c.
- The Then must be observable: a response, a screen state, a stored record, or a sent event. "Works correctly" is not observable.

## Quality checks

| Problem | Example | What to write |
|---|---|---|
| Vague word | "fast", "เร็ว", "เหมาะสม", "บางกรณี" | Question: "how fast? (for example p95 < 2 s for 1,000 rows)" |
| Missing Then | Given/When only | Question: "what should the user see / what is stored?" |
| Missing actor | "can export" | Question: "who? every role or admins only?" |
| Missing rule | "discount applies" | Question: "which discount, max amount, stackable?" |
| Several behaviours | "create and notify" | Split into two AC |
| Conflict | AC1 max 50 items, AC4 max 100 | Flag both AC |
| Conflict with code | the AC says optional, the DTO has `@NotBlank` | Flag with `file:line`; ask which is right |
| Untestable | "secure", "user-friendly" | Ask for the concrete rule |

## Missing cases by topic

The scanner lists the topic checks it detected. Keep only the ones that apply, and turn each into a test case. If the expected result is not known, also add a question.

| Topic | Cases AC usually forget |
|---|---|
| create | required missing, invalid format, duplicate business key, limits, who may create |
| update | not found, someone else's record, concurrent edit, partial update |
| delete / cancel | not found or already deleted, permission, soft or hard delete, related data, confirm step |
| list / search | empty result, paging edges, sort ties, filter combinations, large results |
| money | zero, negative, rounding, currency, min/max, double submit |
| date / time | timezone, start/end of day, month end, leap day, past vs future, format |
| auth | not logged in, wrong role, expired session, another user's data |
| file | type, size, empty, malformed rows, large file |
| notify | invalid recipient, send failure and retry, duplicates, template and language |
| external system | timeout, 4xx/5xx, retry and idempotency, what the user sees while it is down |
| status / workflow | allowed transitions, invalid transition, who may change it, audit |
| input | empty, whitespace only, too long, special characters / emoji, format |

## AC gaps from code

When code was already changed, compare the behaviour the diff adds with the AC.

| Found in the change | Ask | Propose AC if missing |
|---|---|---|
| New endpoint / route / Server Action | Which AC asks for it? | Given/When/Then for the main call, plus not-found and permission cases |
| New required field, new validation | Is the rule in an AC? | "When X is empty/too long, Then error Y" |
| New exception / status / error message | Does an AC say what the user sees? | "Given <condition>, When <action>, Then <status / message>" |
| Permission check (`@PreAuthorize`, role check, redirect to login) | Does an AC name the role? | "Given a user without role R, Then 403 / redirect" |
| Config or env flag | Who turns it on, and what changes? | One AC per flag state, if it changes behaviour |
| Event published / consumed | Does an AC say another system is informed? | "Then event E is sent with fields …" |
| Scheduled job | Does an AC say when it runs and what it does? | "Given <time>, Then <effect>" |
| Migration | Data change visible to users? | Only if behaviour changes (for example a new default value) |

Also list:
- **AC with no matching change:** "AC3 not implemented yet?", with the file where it would go.
- **Code that contradicts an AC:** quote the AC and give the `file:line`.

New AC are **proposals**. Label each one "proposed: confirm with PO", and never present it as decided.
