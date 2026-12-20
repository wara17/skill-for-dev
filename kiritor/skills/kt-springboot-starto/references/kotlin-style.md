# Kotlin style (source for docs/conventions/kotlin-style.md)

Project-specific rules only. Do not restate the Kotlin coding conventions; link them: https://kotlinlang.org/docs/coding-conventions.html

## Dependency injection
- Constructor injection with `private val`. No `@Autowired lateinit var` in main code. Tests may use `@Autowired` fields in Spring tests.
- One public constructor; no `@Autowired` annotation needed.

## Null-safety
- No new `!!` in main code. Use `?: throw NotFoundException(...)`, `requireNotNull(x) { "..." }` or `checkNotNull`.
- Platform types from Java libraries: declare the Kotlin type explicitly at the boundary.
- Spring Data: `findByIdOrNull(id)` (Kotlin extension) instead of `findById(id).orElse(null)`.

## Configuration
- `@ConfigurationProperties(prefix = "app.{area}")` on an immutable `data class` with `val`s, constructor-bound and validated (`@Validated`), registered with `@ConfigurationPropertiesScan` or `@EnableConfigurationProperties`.
- `@Value` only for a single, local value. Group anything with two or more keys.
- No secrets in `application*.yml`: use environment variables or the secret store, and reference them by key.

## Logging
- One style, from the decision: `private val log = LoggerFactory.getLogger(javaClass)`, or kotlin-logging `private val log = KotlinLogging.logger {}`.
- Parameterised messages (`log.info("Order {} created", id)`, or the lambda form in kotlin-logging); no string concatenation for debug logs.
- No `println`, no `printStackTrace()`. Log an exception once, where it is handled.
- Never log secrets, tokens, full card numbers or personal data. Log ids.
- **Boot 3.4+:** structured logging (`logging.structured.format.console=ecs|logstash|gelf`) if the team wants JSON logs.

## Coroutines and concurrency
- Follow the decision: blocking MVC, coroutines (`suspend` controllers with WebFlux, or MVC with coroutine support) or Reactor. Do not mix styles within one feature.
- No `runBlocking` in main code (tests only). No `GlobalScope`.
- `@Async` needs a configured executor; do not rely on the default.
- **Boot 3.2+ / Java 21:** virtual threads are an option for blocking MVC. Check `synchronized` blocks around I/O and connection pool sizes before enabling.

## Clean code
- Functions do one thing; prefer early returns. Use expression bodies for one-liners only.
- `sealed` hierarchies for closed sets of results or errors; `when` exhaustive without `else`.
- Kotlin 1.9+: `Enum.entries` instead of `values()`, `data object` for stateless singletons in sealed hierarchies. Below 1.9: leave these out of the rules.
- Kotlin 2.0+ (K2): annotation processing via KSP where the library supports it; kapt only where it is required (for example MapStruct, until it ships KSP support).
- Extension functions for mapping and small helpers near their types. No `Utils` god objects.
- Name by domain (`CreditScoreClient`, not `ApiHelper`).
- Lint: run the repo's command (scan: ktlint / detekt / spotless) before calling work done.
