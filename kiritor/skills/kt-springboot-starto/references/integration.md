# Integration (source for docs/conventions/integration.md)

HTTP clients, messaging, resilience and observability. Every HTTP rule names its Boot line; see `version-gates.md`.

## HTTP clients

Three tiers, filled from the decision:

```markdown
| Tier | Choice | Applies |
|---|---|---|
| New code | RestClient (Boot 3.2+) · @HttpExchange interface for typed APIs | all new clients |
| Legacy | RestTemplate (N files) | keep; move to RestClient when the file is changed for other work or during an upgrade |
| Forbidden | new WebClient in MVC code, a second HTTP library (OkHttp/Retrofit direct) | - |
```

Rules for any client:
- One client class per external system, in `{feature}/client/`, named `{System}Client`. Controllers and services never build requests themselves.
- Build the client from a Spring-managed builder (`RestClient.Builder`, `RestTemplateBuilder`, `WebClient.Builder`) so tracing, metrics and message converters apply. Never `RestTemplate()` or `RestClient.create()` inside a method.
- Base URL, timeouts and credentials come from `@ConfigurationProperties` (`{System}Properties`). No hard-coded hosts.
- Always set connect and read timeouts.
- Map responses to the client's own DTOs, then to domain types. Do not leak external DTOs into services.
- Errors: translate 4xx/5xx into the repo's exception type with the upstream status (RestClient: `.onStatus { … }` or `defaultStatusHandler`; RestTemplate: `ResponseErrorHandler`; WebClient: `.onStatus`).
- Retries only for idempotent calls, with a limit and backoff (resilience4j or Spring Retry, whichever the repo has).
- Log the method, host and path, status and duration. Never log full bodies with personal data, or auth headers.

Version notes:
- **Boot < 3.2:** RestTemplate via a `RestTemplateBuilder` bean, or WebClient if the app is reactive.
- **Boot 3.2+:** `@HttpExchange` interface + `RestClientAdapter` + `HttpServiceProxyFactory` for typed APIs.
- **Boot 4:** HTTP service clients via `@ImportHttpServices`, grouped per system and configured with properties.
- **Feign:** if it is already the standard, keep it, with the same rules (one interface per system, config per client, ErrorDecoder). Write down whether new clients may use Feign or must use `@HttpExchange`.
- **WebClient in MVC apps:** only if already used; never `.block()` inside reactive code paths.

## Messaging (only if used)
- Kafka: listener classes in `{feature}/messaging/`. Topic names come from properties, not literals. Each topic has a DTO.
- Idempotent consumers: handle duplicates by business key.
- Error handling: `DefaultErrorHandler` with retry and a dead-letter topic (or the repo's existing pattern). Never swallow exceptions in listeners.
- Producers: send after the DB transaction commits (transactional outbox or `@TransactionalEventListener(AFTER_COMMIT)`), when the repo cares about consistency.
- Document real topics from the scan in CODEBASE.md, not here.

## Observability
- Actuator: expose `health`, `info`, `prometheus` (as the repo does); never expose `env` or `heapdump` publicly.
- **Boot 3+:** Micrometer Tracing (Brave or OTel bridge). Sleuth is gone. Trace ids go in logs via the logging pattern or structured logging (3.4+).
- Custom metrics: `MeterRegistry` or `@Observed`; low-cardinality tags only (no user ids).
