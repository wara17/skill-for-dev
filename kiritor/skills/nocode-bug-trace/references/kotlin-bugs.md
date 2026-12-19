# Kotlin / Spring Boot bug catalogue

One section per pattern id from `scripts/patterns.mjs`. Each section says **how to confirm** the cause from code and git only (no app run, no production access) and **the usual fix**. Use it after the script names a pattern; never stop at the pattern: confirm it at the failing `path:line`.

General reading rules for JVM traces:
- The **last `Caused by:`** is the root cause; the top exception is often a wrapper (`NestedServletException`, `UndeclaredThrowableException`, `CompletionException`, `ExecutionException`, `InvocationTargetException`, `BeanCreationException`).
- The **first frame in this repo under the root cause** is where to start. Frames with `$$SpringCGLIB$$`, `$Proxy`, `invoke0` are proxies: the real method is the next one of ours.
- `invokeSuspend` / `$lambda$0` / `$1` frames are coroutines and lambdas: the enclosing function is in the class name (`OrderService$load$1` → `load`).
- `... 42 more` hides frames already shown above; nothing is lost.
- Line numbers in inline functions and `@JvmOverloads`/`$default` frames can point a few lines off.

## kt-npe-bang
Confirm: the failing line has `!!`, a Java call (platform type, e.g. `repo.findById(id).orElse(null)`, `request.getHeader`), `.get()`, or a property mapped by Java reflection (JPA, Jackson without the Kotlin module). Check who produces the null: query returning nothing, a missing JSON field, a mock in tests.
Fix: replace `!!` with an explicit check that throws a domain error (`?: throw NotFoundException(...)`); make the type nullable and handle it; add the Kotlin Jackson module; validate input at the edge.

## kt-lateinit
Confirm: the property is `lateinit var`; find every place it is assigned (`git grep -n "<name> ="`). Is it set in `@PostConstruct`, a setter, or a test `@BeforeEach` that this path skips?
Fix: constructor injection; `by lazy`; check `::prop.isInitialized` only where "not yet" is a real state.

## kt-lazy
Confirm: an entity with `FetchType.LAZY` (default for `@OneToMany`/`@ManyToMany`) is returned from a `@Transactional` method and the relation is read later (controller, mapper, Jackson). Check `spring.jpa.open-in-view` (key only).
Fix: map to a DTO inside the transaction; `JOIN FETCH` / `@EntityGraph` in the repository; do not turn on open-in-view as the fix.

## kt-tx-required
Confirm: the write (`save`, `@Modifying` query, `entityManager.persist`) runs with no transaction. Common: `@Transactional` on a method called from the same class (`this.x()` skips the proxy); on a `private` method; class is `final` because the `kotlin("plugin.spring")`/allopen plugin is missing in `build.gradle.kts`.
Fix: move the transactional method to another bean, or annotate the public entry method; add the plugin.

## kt-tx-rollback
Confirm: an inner `@Transactional` (propagation REQUIRED) method threw a RuntimeException that the outer code caught; the shared transaction is marked rollback-only and commit fails.
Fix: let it propagate; or `REQUIRES_NEW` for the inner work if it must commit independently; or don't catch there.

## kt-constraint
Confirm: read the constraint/column name in the message, find it in migrations (`git grep -n <name> -- '*migration*' '*.sql'`). Duplicate key → who inserts and whether two requests/retries can race (missing idempotency key, missing unique check, Kafka redelivery). Not-null → entity default vs column. FK → deletion order.
Fix: idempotency (unique key + upsert or check-then-insert in one transaction); default values; cascade or delete children first; align entity and migration.

## kt-optimistic
Confirm: entity has `@Version`; find other writers of that entity (jobs, listeners, other endpoints). Look for long transactions holding a stale copy.
Fix: retry with a fresh read (`@Retryable` on the service boundary); shorten the transaction; merge only changed fields.

## kt-sql-grammar
Confirm: the column/table in the message vs entity mapping vs latest migration. `git log -S<column>` shows when it was renamed. If the code is right, the migration may not be applied in that environment.
Fix: add the migration; fix the native query; never rely on `ddl-auto` in production.

## kt-flyway
Confirm: `git log --follow` of the migration file: was an applied file edited (checksum mismatch)? Do two branches use the same version number?
Fix: revert the edit and add a new migration; renumber the unmerged one; `repair` is a manual step for the user, not something to run here.

## kt-pool
Confirm: remote calls (WebClient, Feign, RestTemplate, Kafka send with `.get()`) inside `@Transactional`; streams/cursors not closed; recent change to `maximum-pool-size` or a slow new query.
Fix: move remote calls out of the transaction; add timeouts; close resources; size the pool from measured concurrency.

## kt-jackson-read
Confirm: compare the DTO (non-null properties without defaults, enum names, date types) with the payload the user pasted. `MissingKotlinParameterException` names the property. Check the client didn't change first (`git log` of the DTO).
Fix: default values or nullable fields for optional data; `@JsonProperty` for renamed fields; `@JsonEnumDefaultValue`; consistent date format; version the API if the contract changed.

## kt-jackson-loop
Confirm: bidirectional relation serialized directly, or a `data class` entity whose `toString`/`hashCode` walks the relation (`StackOverflowError` with repeating frames). A truly recursive function: look for the repeating frame and its exit condition.
Fix: DTOs; `@JsonIgnore`/`@JsonManagedReference`; don't use `data class` for JPA entities with relations.

## kt-validation
Confirm: the field and constraint are in the message. In Kotlin, annotations on constructor params need `@field:NotBlank` to apply to the field. Was a constraint added recently (`git log -L` on the DTO)?
Fix: correct target; return a 400 with field errors (`@ControllerAdvice`); coordinate with clients for new constraints.

## kt-bean
Confirm: the bean/type named in the message: is it annotated and inside the component-scan package? Behind `@Profile`/`@ConditionalOnProperty` whose key is missing in that environment (report key names only)? Circular constructor dependencies?
Fix: add the bean/config; set the property; break the cycle (extract a third bean, events); avoid `@Lazy` as a band-aid.

## kt-config
Confirm: key name in the message vs `application*.yml` and `@ConfigurationProperties`; type (Duration, list); profile-specific files. Never print values.
Fix: add the key per environment; defaults in the properties class; fail fast with `@Validated`.

## kt-http-client
Confirm: the status code and URL path in the message (strip query values). Is the base URL/key config present (names only)? Did the request body or headers change (`git log -L` on the client)? 4xx = our request; 5xx = their side or our payload triggering it.
Fix: correct the contract; map errors to domain exceptions; retries only for idempotent calls; circuit breaker.

## kt-timeout
Confirm: which call timed out (frame under the root cause); configured connect/read timeouts (keys only); a slow query or new N+1 (`git log` of the repository/query).
Fix: timeouts on every outbound call; indexes; batch queries; async for long work.

## kt-blocking
Confirm: `block()`, JDBC, `Thread.sleep` or a blocking client inside WebFlux/coroutine code on an event-loop thread (`reactor-http-nio`, `parallel`).
Fix: `withContext(Dispatchers.IO)` / `subscribeOn(Schedulers.boundedElastic())`; non-blocking client.

## kt-cme
Confirm: a collection modified inside its own `forEach`/for loop, or shared mutable state across threads (singleton bean with a mutable list).
Fix: `removeIf`, build a new list, `toList()` before iterating; no mutable state in singletons.

## kt-nse
Confirm: `.first()`, `.single()`, `.last()`, `iterator.next()`, `Optional.get()`, `list[0]` on the failing line; what makes the collection empty (filter, missing data, new condition).
Fix: `firstOrNull()` with an explicit error; validate earlier.

## kt-parse
Confirm: `toInt()`, `toLong()`, `UUID.fromString`, `LocalDate.parse`, `BigDecimal(...)` on input from users, headers, CSV or another service; locale/format.
Fix: `toIntOrNull()` with a 400; explicit formatter; validate at the edge.

## kt-cast
Confirm: `as` casts, generic erasure (`List<*>` from Jackson/Map), Spring proxies cast to a concrete class instead of the interface.
Fix: `as?` with handling; typed deserialization (`TypeReference`); inject interfaces.

## kt-security
Confirm: 401 vs 403; the matcher order in the security config; method security (`@PreAuthorize`) expressions; roles prefix (`ROLE_`); CSRF on POST from browsers. `git log -L` on the security config.
Fix: correct matcher/order; correct role names; document the required role per endpoint.

## kt-kafka
Confirm: deserialization (schema/DTO changed on producer side), poison message retried forever, `max.poll.interval` exceeded by slow processing, listener not idempotent so retries duplicate work.
Fix: error handler with DLT; idempotent processing; compatible schema changes.

## kt-oom
Confirm: unbounded `findAll()`, loading files fully into memory, caches without size limits, large collections built in loops. From git only, look for recent changes that remove paging or add caching.
Fix: paging/streaming; bounded caches; ask the user for a heap dump analysis if it is not obvious.

## kt-ise
Confirm: the message often comes from our own `check()`/`error()`/`throw IllegalStateException` — the "where the message is thrown" section shows it. Then ask which state led there: data, order of calls, or a new rule (blame that line).
Fix: decide whether the state is a user error (return 4xx with a clear message) or a bug (fix the path that reached it).

## kt-iae
Confirm: `require()` / `IllegalArgumentException` thrown by us or by a library given a bad argument (enum `valueOf`, `Duration.parse`). Find the producer of the argument.
Fix: validate at the edge; `enumValues<T>().find` with an error; better messages.

## nx-cors
Shared with Next: see [next-bugs.md](next-bugs.md#nx-cors). On the Spring side check `CorsConfigurationSource` / `@CrossOrigin` and that the security filter chain enables CORS before auth.
