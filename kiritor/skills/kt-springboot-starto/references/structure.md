# Structure and architecture

Use the style the code already follows (scan: `architecture.style`). If the style is mixed, the team picks the one for new code. Old packages stay where they are and are listed as migration candidates.

## Styles

### Package-by-feature (recommended default for services with several business areas)
```
com.acme.shop/
  ShopApplication.kt
  order/            controller/ service/ repository/ dto/ (or flat: OrderController.kt, OrderService.kt…)
  payment/          client/ service/ …
  common/           config/ error/ util/   (cross-cutting only, no business logic)
```
- A feature package owns its controller, service, repository, DTOs and entities.
- Features talk to each other through the other feature's service (or a small interface), never through its repository.

### Layered
```
com.acme.shop/
  controller/  service/  repository/  entity/  dto/  client/  config/  exception/
```
- Fine for small services. Past about 30 classes per layer, propose package-by-feature for new areas.

### Hexagonal (ports and adapters)
```
com.acme.shop/
  domain/          model, domain services, ports (interfaces)   ← no Spring web/JPA imports
  application/     use cases (orchestrate domain + ports)
  adapter/in/web/  controllers, request/response DTOs
  adapter/out/persistence/  JPA entities, repositories implementing ports
  adapter/out/client/       HTTP clients implementing ports
  config/
```
- Domain never imports adapter, infrastructure, web or persistence. JPA entities stay in the adapter unless the team decides otherwise; write that down.

## Dependency direction (write this into architecture.md)

| From → To | Allowed |
|---|---|
| controller → service | ✅ |
| controller → repository | ❌ (the scan lists violations) |
| service → repository, client, other feature's service | ✅ |
| service → controller / web types | ❌ |
| repository / client → service | ❌ |
| domain → adapter / infrastructure (hexagonal) | ❌ |
| anything → `common` | ✅; `common` → feature ❌ |

## Placement table (STRUCTURE.md)

| Creating | Put it in | Name |
|---|---|---|
| REST endpoint | `{feature}/controller/` (layered: `controller/`) | `{Thing}Controller` |
| Request / response DTO | `{feature}/dto/` | `{Thing}Request`, `{Thing}Response` |
| Business logic | `{feature}/service/` | `{Thing}Service` |
| Entity | `{feature}/repository/` or `{feature}/entity/` (follow the repo) | `{Thing}` / `{Thing}Entity` (follow the repo) |
| Repository | `{feature}/repository/` | `{Thing}Repository` |
| External HTTP client | `{feature}/client/` | `{System}Client` (+ `{System}Properties`) |
| Kafka listener / producer | `{feature}/messaging/` | `{Thing}Listener`, `{Thing}Producer` |
| Exception | `{feature}/` or `common/error/` | `{Thing}NotFoundException` |
| Global error handler | `common/error/` | `GlobalExceptionHandler` |
| Config / properties | `common/config/` or `{feature}/config/` | `{Thing}Config`, `{Thing}Properties` |
| Migration | `src/main/resources/db/migration/` | per scan naming |
| Test | same package under `src/test/kotlin` | `{Class}Test`, `{Class}IT` for integration |

Replace the generic names with the repo's real ones (scan: top packages, reference feature). STRUCTURE.md starts with the real tree, 2–3 levels deep.
