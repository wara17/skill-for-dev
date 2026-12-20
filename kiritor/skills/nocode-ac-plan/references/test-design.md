# Test design

## Techniques (use the ones that fit the AC)

| Technique | Use when | Produces |
|---|---|---|
| Equivalence classes | Inputs with ranges or categories | One valid case per class, one invalid per rule |
| Boundary values | Limits (length, amount, count, date) | min, min-1, max, max+1 (and 0 / empty) |
| Decision table | Several conditions combine (role × status × flag) | One case per meaningful combination |
| State transition | Status / workflow | Each allowed transition, plus one invalid transition per state |
| Error guessing | External systems, files, concurrency | Timeout, 5xx, duplicate submit, double click |

## Test levels by stack

Pick the cheapest level that proves the AC; follow the repo's existing tools (CODEBASE.md, `docs/conventions/testing.md`, nearby tests).

### Kotlin + Spring Boot

| What the AC checks | Level | Typical tool |
|---|---|---|
| Business rule, calculation, status transition | unit (service) | JUnit 5 + MockK / Mockito |
| Request validation, status codes, error body, JSON shape | slice | `@WebMvcTest` (+ MockMvc) / `@WebFluxTest` |
| Query, constraint, migration effect | slice | `@DataJpaTest` + Testcontainers |
| Call to another system | slice | WireMock / `MockRestServiceServer` / `@RestClientTest` |
| Event published / consumed | unit + one integration | handler unit test; embedded Kafka or Testcontainers |
| Whole flow across layers | integration | `@SpringBootTest` + Testcontainers |
| Permission | slice | `@WebMvcTest` with `@WithMockUser(roles = …)` |

Work per layer to list: controller endpoint, request/response DTO + validation, service method, repository/query, entity + migration, client, event, config property.

### Next.js

| What the AC checks | Level | Typical tool |
|---|---|---|
| Validation rule | unit | zod schema test (vitest / jest) |
| Server Action / Route Handler result, auth check | unit | call the function with mocked session and services |
| Server data function | unit | mocked API client |
| Form behaviour, field errors, loading/empty/error states | component | Testing Library |
| Whole user journey, redirects, cookies | e2e | Playwright / Cypress |
| Visual, copy text | manual | screenshot / checklist |

Work per layer to list: page/route (`app/...`), form + zod schema, Server Action or Route Handler, server data function, API client call, UI states (loading, empty, error, success), navigation/redirect.

## Test case format

| Field | Content |
|---|---|
| ID | `TC-{ac}-{n}`, for example `TC-2-3` |
| Type | happy / negative / boundary / permission / dependency-error |
| Level | unit / slice / integration / component / e2e / manual |
| Preconditions | Given: user, role, existing data |
| Steps | When: the request or the clicks, in order |
| Data | the sample input (see sample-data.md) |
| Expected | Then: status + body, or screen state, plus stored data / events, plus "nothing changed" on failure |

Each AC has at least one happy case and one negative or boundary case. Each permission rule has a "wrong role" case.
