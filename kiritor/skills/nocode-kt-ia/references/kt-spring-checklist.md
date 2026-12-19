# Kotlin / Spring Boot impact checklist

Walk this against the files the scan hit. Report only items that apply. If an item applies but you could not verify it, list it under limits.

## API contract
- [ ] Which endpoints (REST method + path, GraphQL query/mutation/field) does the change alter? Use the script's endpoint section, then narrow to the handler methods that actually call changed code.
- [ ] Request/response DTO fields added, removed, renamed, retyped? Kotlin non-null without default on a request DTO = old clients now get 400.
- [ ] Jackson: `@JsonProperty`, `@JsonIgnore`, naming strategy, `FAIL_ON_UNKNOWN_PROPERTIES`, enum serialization (name vs `@JsonValue`).
- [ ] Validation: Bean Validation annotations (`@field:NotNull` in Kotlin, not `@NotNull` on the param) and `@Valid` on nested objects.
- [ ] Error handling: does `@ControllerAdvice` map any new exception? New error codes or HTTP statuses?
- [ ] GraphQL: `.graphqls` schema changed together with the resolver? Nullable → non-null is breaking.
- [ ] API docs / OpenAPI spec / contract tests (Spring Cloud Contract, Pact) in the repo that need updating.

## Data
- [ ] Entity fields vs migration: every entity change needs a migration (Flyway `V{n}__*.sql` / Liquibase changelog). Check the next version number does not collide.
- [ ] Column nullability and defaults vs Kotlin types (`String` vs `String?`).
- [ ] Existing rows: does the change need a backfill? Does old code (during rolling deploy) still work with the new schema?
- [ ] Native queries / `@Query` strings / MyBatis XML that name the table or column (script finds string mentions).
- [ ] JPA: relationships (`@OneToMany` cascade/orphanRemoval), fetch type (lazy loading outside a transaction), `@Version`, `data class` entities with `equals`/`hashCode` on mutable fields.
- [ ] ID generation and enum persistence (`@Enumerated(STRING)` vs ORDINAL: adding a value in the middle breaks ORDINAL).

## Behaviour
- [ ] `@Transactional`: where the boundary is; self-invocation (calling a `@Transactional` method from the same class skips the proxy); remote calls or message sends inside a transaction; `readOnly`.
- [ ] Kotlin classes are final: Spring proxies need the `kotlin-spring`/`allopen` plugin; a new class without a Spring annotation may not be proxied.
- [ ] Coroutines / WebFlux: blocking calls (JDBC, `RestTemplate`) inside `suspend` or reactive code; mixing MVC and WebFlux.
- [ ] Null-safety: `!!`, platform types from Java libraries, `lateinit`.
- [ ] `when` on an enum or sealed class without `else`: a new value breaks compilation (good) or falls through (bad if `else` exists).
- [ ] Cache (`@Cacheable` / `@CacheEvict`): key and returned shape; stale entries after deploy.
- [ ] Scheduled jobs (`@Scheduled`), `@Async`, `@EventListener` / `ApplicationEvent` that run the changed code indirectly.
- [ ] Idempotency and retries for anything called by a listener or an external retrying client.

## Integration
- [ ] Messaging: topics produced/consumed, message schema (Avro/JSON), keys, consumer groups; consumers outside this repo.
- [ ] Outbound clients (Feign, WebClient, RestTemplate, RestClient, `@HttpExchange`): payload, timeouts, retries, circuit breakers.
- [ ] Config: new or changed keys in every `application-{profile}` file, `@ConfigurationProperties` classes, env vars in deploy files (Helm, k8s, docker-compose) if they are in the repo.
- [ ] Feature flags, if the project uses them, to ship dark.

## Security
- [ ] New endpoint covered by the `SecurityFilterChain` matchers? Role checks (`@PreAuthorize`)?
- [ ] Data exposure: new response fields carrying PII or internal IDs; logging of sensitive fields.

## Structure
- [ ] Multi-module: which modules change; is a changed type in a shared/common module used by others?
- [ ] Layer direction from CODEBASE.md (for example domain must not import adapter); the change should not add a violation.
- [ ] Generated code (OpenAPI generator, jOOQ, Avro): change the source spec, not the generated file.

## Tests
- [ ] Tests that reference hit code (script section) and will need updating.
- [ ] Changed logic with no test (script section "Main types no test references"): list the tests to add.
- [ ] Test types needed: unit (MockK/Mockito), slice (`@WebMvcTest`, `@DataJpaTest`), integration (Testcontainers), contract.
- [ ] The test command from CODEBASE.md, for `dev-workflow` to run later (do not run it here).

## Outside the repo (always list as limits unless checked)
- [ ] Frontends, mobile apps, other services calling the endpoints.
- [ ] Consumers of produced topics.
- [ ] Reports, BI or data pipelines reading the tables.
- [ ] Production data volume for migrations.
