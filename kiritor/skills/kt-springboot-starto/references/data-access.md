# Data access (source for docs/conventions/data-access.md)

## Stack
State the decision as tiers:

```markdown
| Tier | Choice |
|---|---|
| New code | Spring Data JPA repositories; JdbcClient (Boot 3.2+) for hand-written SQL |
| Legacy | JdbcTemplate (N files): keep, new SQL uses JdbcClient |
| Forbidden | string-concatenated SQL; a second ORM |
```

Kotlin and JPA:
- The build needs `kotlin("plugin.jpa")` and `kotlin("plugin.spring")` (`allOpen` for `@Entity`). The scan shows if they are missing.
- Entities: a regular `class`, not a `data class` (equals/hashCode on lazy relations, copies with an id). `equals` and `hashCode` based on the id, or not overridden. Follow the repo.
- IDs: follow the scan's strategy for new entities (UUID / IDENTITY / SEQUENCE). Do not mix strategies within one schema without a reason.
- Relations: `LAZY` by default. Never return entities from controllers. Use fetch joins or entity graphs for N+1 hot spots.
- Queries: derived queries for simple cases; `@Query` with named parameters for the rest; projections or DTO queries for read models.
- jOOQ / Exposed / R2DBC: if chosen, write the repo's 3–5 key rules (where generated code lives, transaction API) instead of the JPA section.

## Transactions
- `@Transactional` on **service** methods that write. `@Transactional(readOnly = true)` on query services, as the repo does.
- Never on controllers. Never on private methods or self-invoked methods (the proxy does not apply).
- External HTTP calls and message sends do not belong inside a DB transaction. Call them before, or after the commit.
- Propagation other than `REQUIRED` needs a comment explaining why.
- Coroutines with JPA: blocking calls inside `suspend` functions need `withContext(Dispatchers.IO)`, or keep the service blocking.

## Migrations
- Tool and folder from the scan (Flyway `db/migration`, or Liquibase changelog).
- Naming: the scan's pattern, for example `V{n}__{description}.sql`. The next number is latest + 1, which the scan shows. Never edit an applied migration; add a new one.
- `spring.jpa.hibernate.ddl-auto`: `validate` or `none` outside local dev. Never `update` in shared environments.
- A migration that drops or renames must be backward compatible with the running version (expand → migrate → contract).
