# Review axes and regression checks

## Axes: better or worse than before

Score each as ดีขึ้น / เท่าเดิม / แย่ลง / ไม่เกี่ยว. Anything but เท่าเดิม needs `path:line` evidence from the diff.

| Axis | Worse when | Better when |
|---|---|---|
| Correctness | A case that worked before now fails; a rule from the requirement is wrong; off-by-one, wrong status, wrong null default | A known bug is fixed and a test proves it |
| Compatibility | Field/endpoint/topic removed or renamed; non-null without default on input; enum value removed; status code changed | Change is additive; old clients keep working |
| Error handling | Exceptions swallowed, `catch (e: Exception)` with no log, new exception not mapped in `@ControllerAdvice`, `!!` on input | Errors mapped to clear codes, input validated |
| Performance | Query or remote call inside a loop (N+1), `findAll()` then filter in memory, missing pagination, blocking call in coroutine/WebFlux, eager fetch added | Fewer queries, batching, index added with migration |
| Security | New endpoint not covered by security rules, missing `@PreAuthorize`, PII in logs or responses, secrets in code | Tighter checks, data no longer exposed |
| Transactions / concurrency | Remote call or message send inside `@Transactional`, self-invocation of a `@Transactional` method, lost update (no `@Version`/locking) on shared rows | Boundary clearer, idempotency added |
| Convention fit | Breaks CODEBASE.md: layer direction, DTO/entity mixing, error pattern, naming, DI style | Brings old code in line |
| Readability / duplication | Copy-pasted logic, long functions, magic values, dead or commented-out code | Duplication removed, intent clearer |
| Tests | Changed logic without tests, tests weakened or deleted, assertions relaxed to make them pass | New tests for the new and the changed behaviour |

## Regression checks (Kotlin / Spring)

When old code is touched, check these against every caller:

- **Signature:** new parameter without default → every caller must change; a default value hides the change from callers that should have passed something.
- **Nullability:** `T?` → `T` breaks callers passing null; `T` → `T?` pushes null checks to callers.
- **Return / exceptions:** new exception type thrown; returned `null` or empty where callers expect a value; changed collection order.
- **`when` on enum / sealed:** new value with an `else` branch silently takes the old fallback.
- **Defaults and config:** a changed default value or config key changes behaviour for every profile that does not set it.
- **`@Transactional`:** moved, removed, or now called from the same class (proxy skipped); `readOnly` added to a method that writes.
- **JPA:** new lazy relation read outside a transaction (`LazyInitializationException`); cascade or orphanRemoval added; `data class` entity `equals`/`hashCode` changed.
- **Jackson:** renamed property, `@JsonIgnore` added, enum serialized differently, unknown properties now fail.
- **Validation:** new `@field:` constraint rejects input that used to pass.
- **Cache:** method under `@Cacheable` now returns a different shape; key changed; old entries stale after deploy.
- **Messaging:** consumer now rejects old messages; producer sends a new shape to existing consumers.
- **Side effects:** an event, email, audit log or external call added or removed on an existing path.
- **Async / scheduled:** changed code also runs from `@Scheduled`, `@Async` or listeners, outside the request flow.

## Tests: what counts as weakened

- Test file deleted, or fewer `@Test` methods than before.
- Assertion removed, or replaced by a weaker one (`assertEquals` → `assertNotNull`, exact → `any()` matchers).
- Expected value changed to match new output with no requirement saying the behaviour should change.
- `@Disabled`, `@Ignore`, `assumeTrue(false)` added.

Each one needs a reason from the requirement, or it is a finding.
