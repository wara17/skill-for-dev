# Spring Boot + Kotlin upgrade guide

What to know for each step, with the rule ids the script prints (`[b3-jakarta]`, `[lib-springdoc]`, ...). The script's table is a starting point: **confirm every step against the official notes** and say in the report which ones you read.

## Sources to read (official)

Read with any tool that can fetch them; if the network refuses a host, say so in the report and rely on the rules.

| What | Where |
|---|---|
| Boot migration guides | `https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide` (also 2.7, 3.x release notes, `Spring-Boot-4.0-Migration-Guide`). Raw markdown: `https://raw.githubusercontent.com/wiki/spring-projects/spring-boot/<Page-Name>.md` |
| Boot release notes per minor | `.../wiki/Spring-Boot-3.4-Release-Notes` (same pattern for each line) |
| Spring Security migration | `https://docs.spring.io/spring-security/reference/migration/index.html` (6.x → 7) |
| Spring Framework | `https://github.com/spring-projects/spring-framework/wiki/Upgrading-to-Spring-Framework-6.x` / `-7.x` |
| Spring Cloud train ↔ Boot | `https://spring.io/projects/spring-cloud` ("Release train Spring Boot compatibility") |
| Hibernate | `https://github.com/hibernate/hibernate-orm/blob/main/migration-guide.adoc` (per branch, e.g. `6.0`, `7.0`) |
| Kotlin | `https://kotlinlang.org/docs/whatsnew20.html` (K2), Kotlin Gradle plugin compatibility table |
| Versions Boot manages | `https://docs.spring.io/spring-boot/appendix/dependency-versions/coordinates.html` (pick the version) |
| A library's own changes | its GitHub releases / CHANGELOG (`https://github.com/<org>/<repo>/releases`) |

## Order of work

1. **Build tooling first**: Gradle wrapper (or Maven) and the Kotlin Gradle plugin to versions that support both the current and the target Boot. Java toolchain to 17 (Boot 3+) — ideally 21. Align every place Java is set (toolchain, `jvmTarget`, Dockerfile, CI, `.sdkmanrc`).
2. **Last minor of the current major** (2.7, then 3.5): fix every deprecation warning there. Deprecated APIs in N are removed in N+1.
3. **Jump the major** with the libraries that must move with it (Cloud train, springdoc, springmockk, hypersistence, QueryDSL).
4. **Then the minors** up to the target, one PR each if the codebase is large.
5. After each step: compile, unit tests, integration tests (Testcontainers), app starts, smoke the endpoints. Use `spring-boot-properties-migrator` for one run to log renamed config keys.

## 2.x → 2.7

- `b25-sql-init`: `spring.datasource.initialization-mode/schema/data` → `spring.sql.init.*` (2.5).
- `b26-circular`: circular references refused (2.6). The fix is design: who depends on whom.
- 2.6 also switched MVC path matching to `PathPatternParser` (Springfox breaks here: one more reason to drop it — `lib-springfox`).
- `b27-autoconfig-file`: auto-configuration registration moves to `AutoConfiguration.imports` (required by 3.0).
- Security 5.7 deprecates `WebSecurityConfigurerAdapter`: migrate to `SecurityFilterChain` beans now (`b3-wsca`), it is the biggest 3.0 change and is easier while both work.

## 2.7 → 3.0 (the big one)

Baseline: Java 17, Kotlin 1.7+, Gradle 7.5+, Spring Framework 6, Jakarta EE 9/10, Security 6, Hibernate 6.1.

- `b3-jakarta`, `lib-javax`: every `javax.persistence|servlet|validation|annotation|transaction|mail|ws.rs|xml.bind|inject` import and artifact becomes `jakarta.*`. Libraries compiled against `javax` (old Swagger, old QueryDSL, hibernate-types) must be replaced or use their Jakarta variant (`lib-querydsl`, `lib-hibernate-types`, `lib-springfox`, `lib-springdoc`).
- Security: `b3-wsca`, `b3-matchers`, `b3-authorize-requests`, `b3-global-method`. `authorizeHttpRequests` applies to all dispatcher types: error pages/forwards need permits. `lib-oauth-legacy` must be gone.
- MVC: `b3-trailing-slash` (no more `/x/` = `/x`), `b3-status-code` (`HttpStatusCode`), `b3-path-matcher`.
- Config keys: `b3-redis-keys`, `b3-cassandra-keys`, `b3-metrics-export`, `b3-header-size`, `b3-id-generator`, `b3-sleuth-keys`.
- Hibernate 6: `b3-hibernate-type`, `b3-hibernate-dialect`, sequence naming for `GenerationType.AUTO` (`b3-id-generator`), stricter HQL (implicit joins, `select` required in some queries), `@Where`/`@Formula` changes. Test every repository query.
- Observability: `lib-sleuth`, `b3-sleuth-code` → Micrometer Tracing; header propagation (B3 vs W3C) must match other services.
- HTTP clients: `lib-httpclient4`, `b3-httpclient4`.
- Tests: `b3-local-server-port`; `lib-springmockk` 4.x; `lib-kotest-spring`; `lib-junit4` needs vintage.
- Misc: `b3-constructor-binding`, `lib-jasypt`, `lib-logstash`, `lib-boot-admin`, `lib-cloud-bom` (2022.0), `b3-jvm-target`.
- Kotlin: `kotlin("plugin.spring")` and `kotlin("plugin.jpa")` must stay (open classes, no-arg constructors).

## 3.0 → 3.5

- 3.1: Security 6.1 deprecates `.and()` and no-arg configurers (`b31-and-chain`, `b31-kotlin-security-dsl`) — removed in Security 7, so do it before 4.0. Mockito 5 (`lib-mockito-inline`). Testcontainers managed; `@ServiceConnection`.
- 3.2: Framework 6.1; `RestClient`; virtual threads opt-in (`b32-virtual-threads`); Spring Cloud 2023.0. Parameter names: compile with `-parameters` (Java) — Kotlin keeps names, but Java modules may break `@PathVariable` without names.
- 3.3: Flyway 10 — `lib-flyway-db` (database modules). Hibernate 6.5.
- 3.4: `b34-mockbean` (`@MockitoBean`); structured logging; Hibernate 6.6 (stricter on merging detached entities with generated ids/`@Version`); Spring Cloud 2024.0; `lib-springdoc` 2.7+.
- 3.5: last 3.x; Spring Cloud 2025.0; Flyway 11. Clear every deprecation here before 4.0.

## 3.5 → 4.0

Baseline: Java 17 (21+ recommended), Kotlin 2.2, Gradle 8.14+, Spring Framework 7, Jakarta EE 11 (Servlet 6.1), Security 7, Hibernate 7.1, Jackson 3, JSpecify nullness.

- Jackson 3: `b4-jackson3`, `b4-jackson-keys`, `lib-jackson-kotlin`. Biggest code change; annotations unchanged, databind packages change, `ObjectMapper` configured via builders, some defaults differ (dates). Boot can keep Jackson 2 temporarily (deprecated).
- Modular starters: `lib-starter-web` (and `-test` starters per technology).
- Tests: `b4-mockbean-removed`; `lib-springmockk`.
- Nullness: `b4-nullable`. Kotlin sees Spring APIs as nullable/non-null from JSpecify: compile errors where code assumed platform types.
- Servers: `lib-undertow`, `b4-undertow-keys`.
- Security 7: removed everything deprecated in 6.x (`b31-*`); `lib-springdoc` 3.x; `lib-cloud-bom` 2025.1; Hibernate 7 (`lib-hibernate-types` 7x line).
- Kotlin 2.x: `kt2-kotlin-options`, `kt2-k2` (kapt → KSP where possible).

## Newer lines

For any line after the script's table, read that line's release notes and the "Deprecations" section of the previous one; treat everything deprecated two minors ago as likely removed.

## How to read the output

- 🔴 removed: does not compile / fails at startup on the target. Must fix in that step.
- 🟡 behaviour: compiles, runs differently (matching, caching, defaults). Needs a test or a decision.
- ⚪ deprecated: works now, removed in a later major. Fix in the step before that major.
- "Versions pinned over the Boot BOM": usually remove the version; keep only with a reason (a CVE fix newer than the BOM), and re-check it each upgrade.
