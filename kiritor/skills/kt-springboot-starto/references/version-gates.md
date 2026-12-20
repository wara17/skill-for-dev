# Version gates

A rule is only valid on the Boot lines where its choice exists. The scanner marks each gate open (✅) or closed (⛔). The data is in `scripts/starto-rules.mjs`, as known when it was written. Confirm any gate you rely on against the release notes:
- Spring Boot release notes: https://github.com/spring-projects/spring-boot/wiki (pages "Spring Boot X.Y Release Notes")
- Spring Framework "What's New": https://github.com/spring-projects/spring-framework/wiki

## Gates

| Boot | Opens | Rule effect |
|---|---|---|
| 3.0 | `jakarta.*` namespace | `javax.persistence/servlet/validation` imports are errors |
| 3.0 | `ProblemDetail` (RFC 9457) | Error body standard: one `@RestControllerAdvice` returning `ProblemDetail` |
| 3.0 | `@HttpExchange` interfaces | Typed clients without Feign (WebClient adapter) |
| 3.0 | Micrometer Tracing / Observation | Sleuth is gone; tracing via actuator + micrometer-tracing |
| 3.1 | Testcontainers `@ServiceConnection` | No `@DynamicPropertySource` boilerplate for DB/Kafka in tests |
| 3.2 | `RestClient` (+ RestClient adapter for `@HttpExchange`) | New blocking HTTP code uses RestClient; RestTemplate becomes legacy |
| 3.2 | `JdbcClient` | New hand-written SQL uses JdbcClient instead of JdbcTemplate |
| 3.2 + Java 21 | Virtual threads (`spring.threads.virtual.enabled`) | Option for blocking MVC; check pinned `synchronized` code and the connection pool size |
| 3.4 | `@MockitoBean` / `@MockitoSpyBean` | `@MockBean` / `@SpyBean` are deprecated: legacy |
| 3.4 | Structured logging (`logging.structured.format.*`) | JSON logs without logstash-encoder |
| 4.0 | HTTP service client auto-config (`@ImportHttpServices`) | `@HttpExchange` interfaces are the default for typed APIs |
| 4.0 | API versioning in MVC / WebFlux | Versioned endpoints without custom path hacks |
| 4.0 | Jackson 3 (`tools.jackson`) | Imports and custom (de)serializers change |
| 4.0 | JSpecify nullness in Spring APIs | Kotlin sees non-null types; some `!!` and `?` around Spring APIs change |

## Kotlin gates

| Kotlin | Opens | Rule effect |
|---|---|---|
| 1.9 | `Enum.entries`, `data object` | Use `entries` instead of `values()` in new code |
| 2.0 | K2 compiler | Prefer KSP over kapt; compiler plugins (allopen, noarg, jpa, spring) must match |
| 2.2 | Guard conditions in `when`, non-local break/continue | Allowed in new code; Kotlin 2.2 is the Boot 4 baseline |

## Unknown, old and new versions

- **Unknown** (❔): the version comes from somewhere the scan cannot read, usually a corporate parent POM or a convention plugin. Ask, then re-run with `--boot`. Never fall back to the oldest rules silently.
- **Older than the table** (1.x, 2.0–2.5): every gate is closed. Rules describe what exists on that line. Modern options go only into "Revisit after an upgrade".
- **Newer than the table:** gates up to 4.0 are open. Read the newer release notes, and add anything new as TODO rows.

## HTTP client by Boot line (most asked)

| Boot | New code | Legacy (keep, move when touched) | Notes |
|---|---|---|---|
| < 3.2, blocking | RestTemplate via a `RestTemplateBuilder` bean | - | Plan the RestClient move with the upgrade |
| < 3.2, reactive app | WebClient | - | |
| 3.2 – 3.5 | RestClient; `@HttpExchange` interface + RestClient adapter for typed APIs | RestTemplate | WebClient only when the app is reactive. Pulling in webflux just for WebClient in an MVC app is ⚠️ |
| 4.x | RestClient + HTTP service clients (`@HttpExchange` + `@ImportHttpServices`) | RestTemplate, hand-built proxies | Check the Spring Framework 7 notes for the RestTemplate deprecation status |
| any | Feign: keep if already standard (Spring Cloud OpenFeign is in maintenance mode, so prefer `@HttpExchange` for new clients when the team agrees) | | ❓ when mixed |

## Repos on different Boot lines

When the team has several repos on different lines, keep one shared set of decisions and record each version-gated topic per line in `stack-decisions.md` ("RestClient on 3.2+, RestTemplate below"). Each repo's AGENTS.md states its own Boot version, so the AI picks the matching row.
