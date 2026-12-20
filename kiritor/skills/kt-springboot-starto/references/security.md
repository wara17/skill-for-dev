# Security (source for docs/conventions/security.md)

## Configuration
- One `SecurityFilterChain` bean (lambda DSL: `http { … }` Kotlin DSL or `authorizeHttpRequests { … }`). `WebSecurityConfigurerAdapter` was removed in Boot 3: ⚠️ migration candidate.
- Deny by default: permit only the listed public paths (`/actuator/health`, docs if public), and require auth for the rest.
- Method security: `@EnableMethodSecurity` + `@PreAuthorize` for rules that depend on the resource (owner checks). `@EnableGlobalMethodSecurity` is legacy.
- Boot 4 / Security 7: the lambda DSL is required. Check the migration notes in `version-gates.md` before an upgrade.

## Auth model (describe what exists)
- Resource server (JWT): `spring-boot-starter-oauth2-resource-server`, issuer from properties, roles mapped from claims in one converter.
- Session: CSRF stays enabled for browser forms; stateless APIs disable CSRF *and* sessions together, with a comment.
- Service-to-service: client credentials via `spring-boot-starter-oauth2-client`, or the repo's existing mechanism. Tokens never in logs.

## Rules for new code
- Authorization is checked in the service, or with `@PreAuthorize`, for every operation on a user-owned resource. Never rely on the URL being hidden.
- Validate every input (Bean Validation). Use parameterised queries only.
- Secrets come from environment variables or the secret store. Never in code, `application*.yml`, tests or logs. Reference them by key name only in docs.
- CORS: explicit origins from properties; never `*` with credentials.
- Error responses never include stack traces, SQL or internal hostnames.
- Actuator: sensitive endpoints are not exposed publicly.
- New dependencies: check that they are maintained and match the Boot line. Ask before adding one.
