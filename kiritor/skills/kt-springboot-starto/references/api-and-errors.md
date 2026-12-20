# API and errors (source for docs/conventions/api-and-errors.md)

Trim to the project: keep only the sections that match the decisions, use real class names, and mark version-gated lines with their Boot line.

## Controllers
- Thin: parse, validate, call one service method, map to a response. No business logic, no repository calls, no `@Transactional`.
- Return DTOs, never entities (lazy loading, leaking columns, accidental API changes).
- Paths: plural nouns, kebab-case (`/api/credit-scores/{id}`), versioning as the repo already does it (Boot 4: built-in API versioning is an option).
- Status codes: 201 + `Location` for create, 204 for delete without body, 404 for a missing resource, 409 for a conflict, 422 or 400 for validation (pick one and write it down).

## Request validation
- Bean Validation on request DTOs: `@field:NotBlank`, `@field:Size(...)` (Kotlin needs the `@field:` target), and `@Valid` on the parameter.
- Boot 3+: `jakarta.validation.*`. Boot 2: `javax.validation.*`.
- Business rules (stock available, limit reached) belong in the service and throw a domain exception, not a validation annotation.

## DTO mapping
- Extension functions (recommended without MapStruct): `fun Order.toResponse() = OrderResponse(...)` in the DTO file, `fun CreateOrderRequest.toEntity()` beside it.
- MapStruct (if chosen): one `@Mapper(componentModel = "spring")` per feature, and kapt or ksp as the build already does it. Do not mix it with hand mapping in the same feature.
- Never map inside controllers with ad-hoc code spread across methods.

## Error handling
- One global `@RestControllerAdvice` (`{common}/error/GlobalExceptionHandler`). Feature-specific handlers are allowed only if the repo already does that.
- **Boot 3.0+:** return `ProblemDetail` (`type`, `title`, `status`, `detail`, plus extra properties such as `code`). Optionally enable `spring.mvc.problemdetails.enabled=true` for framework errors.
- **Boot 2.x:** one error DTO (`code`, `message`, `details`, `traceId`), the same shape for every error.
- Domain exceptions: one sealed base or a small set (`NotFoundException`, `ConflictException`, `BusinessRuleException`), mapped to status in the advice. Do not put `@ResponseStatus` on exceptions *and* handle them in the advice.
- Never return stack traces or exception messages from libraries to clients. Log the cause once, at the handler, with the trace id.
- Clients: wrap downstream errors into your own exception with the upstream status and a safe message (see integration.md).

## API docs
- springdoc: Boot 2 → 1.x, Boot 3 → 2.x, Boot 4 → 3.x. Annotate only where the generated docs are wrong or unclear.
