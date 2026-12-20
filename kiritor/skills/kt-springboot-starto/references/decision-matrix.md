# Decision matrix

Fill the Decision table from this, one row per topic, in this order. "Found" comes from the scan, with counts. "Recommended" uses the scanner's per-axis advice, checked against `version-gates.md`. Status icons are listed in SKILL.md.

| # | Topic | If found | If nothing found (new project) |
|---|---|---|---|
| 1 | Versions | Boot / Kotlin / Java and their files. Several Boot versions declared → ⚠️. Java below the Boot minimum → ⚠️ | ❓ Boot line (latest GA recommended), Java 21 (LTS), Kotlin matching the Boot BOM |
| 2 | Architecture | One clear style → ✅, name the reference feature. Mixed → ❓ which style for new code (`structure.md`) | ❓ layered / package-by-feature (recommended) / hexagonal |
| 3 | Layer violations | Any → ⚠️ with files; the rule goes in architecture.md | Rule only |
| 4 | Web stack | MVC → ✅. WebFlux → ✅. Both → ⚠️ explain which is used where | MVC unless a reactive need is stated |
| 5 | HTTP client | One choice, gate open → ✅. Legacy choice on a line where a newer one exists → 🕰️ + new-code choice. Mixed → ❓ with counts | Version table in `version-gates.md` |
| 6 | Typed API clients | Feign / `@HttpExchange` / hand-written → describe; mixed → ❓ | `@HttpExchange` on 3.2+ (4.x: HTTP service clients) |
| 7 | Data access | Keep. JdbcTemplate on 3.2+ → 🕰️ JdbcClient for new SQL. Several stacks → ❓ which for new code | ❓ JPA / JdbcClient / jOOQ / Exposed |
| 8 | Transactions | On service methods → ✅. In controllers → ⚠️. None on multi-write services → ⚠️ | Service layer, read-only for queries |
| 9 | Migrations | Tool + naming + latest version → ✅. None with JPA `ddl-auto=update` in prod config → ⚠️ | ➕ Flyway, `V{n}__{description}.sql` |
| 10 | ID strategy | Describe (UUID / IDENTITY / SEQUENCE); mixed → ❓ for new entities | ❓ |
| 11 | Error handling | One advice → ✅. Boot 3+ without ProblemDetail → ➕ suggest for new endpoints. Several advices or ad-hoc error maps → ❓ | One `@RestControllerAdvice` (+ ProblemDetail on 3.0+) |
| 12 | Validation | Bean Validation (`@Valid`) → ✅. Manual only → ❓ | Bean Validation on request DTOs |
| 13 | DTO mapping | One style → ✅. Mixed → ❓ | Extension functions next to the DTO |
| 14 | Config binding | `@ConfigurationProperties` → ✅. Many `@Value` → ➕ suggest grouping for new config | `@ConfigurationProperties` data classes |
| 15 | Concurrency | Describe; coroutines in MVC controllers mixed with blocking → ❓. `runBlocking` in main code → ⚠️ | Blocking MVC (virtual threads optional on 3.2+/Java 21) |
| 16 | Logging | One style → ✅. Mixed → ❓. println / printStackTrace → ⚠️ | SLF4J or kotlin-logging; structured logging on 3.4+ |
| 17 | DI | Constructor injection → ✅. Field injection → ⚠️ new code uses constructor injection | Constructor injection |
| 18 | Null-safety | Many `!!` → ⚠️ rule: no new `!!` outside tests | Rule only |
| 19 | Messaging | Describe topics, listeners, error handling / DLT. Mixed brokers → describe, do not ask | ⏭️ |
| 20 | Security | `SecurityFilterChain` → ✅. `WebSecurityConfigurerAdapter` → ⚠️. Auth model → describe | ❓ resource server JWT / session / none |
| 21 | Observability | actuator + micrometer-tracing → ✅. Sleuth on Boot 3 → ⚠️ | ➕ actuator |
| 22 | Testing | Framework, mocking, bean mocks, test DB. Mixed → ❓. `@MockBean` on 3.4+ → 🕰️ `@MockitoBean`/`@MockkBean`. H2 with a different prod DB → ⚠️ dialect drift | JUnit 5 + MockK + Testcontainers |
| 23 | Coverage gate | Kover / JaCoCo with a threshold → ✅. None → ❓ gate (`testing.md`) | ❓ 80% for existing code with ratchet, 95% for new modules |
| 24 | Lint / format | ktlint / detekt / spotless → ✅ with the command | ➕ ktlint or detekt (ask) |
| 25 | Commit / branch naming | Conventional Commits ≥ 70% of recent → ✅ document. Else "none observed" | ⏭️ |
| 26 | Multi-module | List modules; ask which to set up if `module=` was not given and the modules differ | - |
| 27 | AI files | Existing CLAUDE.md / copilot-instructions with content → ❓ move into AGENTS.md? | ➕ |
| 28 | CODEBASE.md | Missing → ➕ generate. Stale → patch or regenerate per the scan | ➕ after the first feature exists |

## Example table

```
Decision: order-service (Boot 3.3.4, Kotlin 1.9.25, Java 21, Gradle), mode: existing

| Topic            | Found (counts)                          | Recommended for Boot 3.3                    | Status |
|------------------|-----------------------------------------|---------------------------------------------|--------|
| Architecture     | package-by-feature (order, payment)     | keep; reference: order/                     | ✅ |
| Layer violations | OrderController → OrderRepository       | go through OrderService                     | ⚠️ |
| HTTP client      | RestTemplate 12, RestClient 3           | new: RestClient · legacy: RestTemplate      | ❓ |
| Data access      | JPA 9, JdbcTemplate 2                   | JPA; JdbcClient for new SQL                 | 🕰️ |
| Error handling   | -                                       | @RestControllerAdvice + ProblemDetail       | ➕ |
| Config binding   | @Value 14, @ConfigurationProperties 1   | @ConfigurationProperties for new config     | ➕ |
| Bean mocks       | @MockBean 6                             | @MockBean (gate @MockitoBean opens at 3.4)  | ✅ |
| Test database    | H2 2 (prod: PostgreSQL)                 | Testcontainers + @ServiceConnection         | ⚠️ |
```

Keep it compact: if the table gets longer than ~18 rows, merge rows that are all ✅ and unremarkable into one line, "Also kept as is: …".
