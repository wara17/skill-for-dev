# Testing (source for docs/conventions/testing.md)

## Tools (from the decision)
| Area | Default | Notes |
|---|---|---|
| Framework | JUnit 5 | Kotest only if already used; JUnit 4 is legacy |
| Mocking | MockK | Mockito + mockito-kotlin if the repo uses it; do not mix in one module |
| Spring bean mocks | `@MockkBean` (springmockk) with MockK · `@MockitoBean` on Boot 3.4+ with Mockito · `@MockBean` below 3.4 | `@MockBean` on 3.4+ is deprecated: legacy |
| Database | Testcontainers (same engine as prod) · `@ServiceConnection` on Boot 3.1+ | H2 only if prod is H2-compatible and the team accepts the drift |
| HTTP stubs | WireMock or `MockRestServiceServer` (RestTemplate/RestClient), as the repo has | |
| Assertions | AssertJ or kotest-assertions, one style | |

## What to test (by class type)
| Class | Test | Style |
|---|---|---|
| Service | unit test, collaborators mocked | MockK `every`/`verify`; happy path + each error branch |
| Controller | `@WebMvcTest` slice (or `@WebFluxTest`), service mocked | status, body (JSON path), validation errors, error body shape |
| Repository with custom queries | `@DataJpaTest` + Testcontainers | only custom `@Query` / specs, not derived methods |
| HTTP client | `@RestClientTest` or WireMock | success mapping, 4xx/5xx translation, timeout |
| Kafka listener | unit test of the handler; embedded Kafka or Testcontainers for one integration test | duplicates, error path |
| Full flow | a few `@SpringBootTest` integration tests | critical paths only, Testcontainers |

## Rules
- Every new or changed class ships with tests in the same change. Bug fixes start with a failing test.
- Names: follow the repo (scan), for example `` `should return 404 when order is missing`() `` or `shouldReturn404WhenOrderMissing`.
- Test files mirror the main package. Unit tests: `{Class}Test`; integration tests: `{Class}IT` or a separate `integrationTest` source set, as the repo does.
- No `Thread.sleep`: use Awaitility for async work.
- Reuse the Spring context: keep `@SpringBootTest` configurations few and identical, and do not sprinkle `@DirtiesContext`.

## Coverage gate
- Tool: Kover (Kotlin-first) or JaCoCo. Keep the one the repo has.
- Recommended: existing code gets a ratchet (the current number rounded down, raised over time); new modules get 95% lines and branches (or 80%, as the team chooses).
- Exclude only generated code and the `Application` class. Never exclude classes to pass the gate.
- Done = lint + `{test command}` + coverage gate pass.
