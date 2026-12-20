# CODEBASE.md: generate and update

Goal: one compact file (about 150 lines at most) that later tasks load instead of re-reading the repo. It describes what the code **is**. Rules on how code *should* be written live in `docs/conventions/` and are only linked from here.

Location: `docs/codebase/CODEBASE.md`. If an old one sits at the repo root, move its content there and leave a one-line pointer, after confirming with the user in a full run (in `codebase` mode, update the root file in place and mention the move in the report).

## Mode check (first)

Use the scan's `CODEBASE.md` section:
- **missing** → Generate.
- **exists, user asked to regenerate / rescan** → Generate. Trust the user over the heuristic: small but architectural changes (for example a new auth mechanism in 3 files) are invisible to file counts.
- **exists** → Update, unless the scan says `regenerate`: more than 30% of the tracked files changed, the module layout changed, or no git or commit is available.

## Generate

Fill every section from the scan, then read code to confirm. Do not copy source, do not explain functions line by line.

```markdown
# CODEBASE.md
> Last updated: {YYYY-MM-DD}, generated from commit {short sha} by /kiritor:kt-springboot-starto
> Rules for writing code: docs/conventions/ (decisions: docs/conventions/stack-decisions.md)

## Stack
- Kotlin {v} / Spring Boot {v} / Java {v} / {MVC | WebFlux | both: see Watch out}
- Build: {Gradle kts | Gradle groovy | Maven}, modules: {list or "single"}
- Dependency versions: {Boot BOM + version catalog | pinned per dependency | mixed}
- DB: {engine}, migrations: {Flyway | Liquibase | none recognized}, latest {V…}

## Structure
{style}: {top packages with one-line purpose}. Reference feature: `{package}` (controller → service → repository).
Details: docs/codebase/STRUCTURE.md

## API surface
{endpoints grouped by resource: `GET/POST /api/orders`, … ; list every one only if fewer than ~15}
- Request DTOs + validation: {Bean Validation | manual}; mapping: {extension functions | MapStruct}
- Errors: {GlobalExceptionHandler → ProblemDetail | error DTO}

## Domain and services
{main services: one line of responsibility each; key domain types, enums, sealed classes}
- Transactions: {where @Transactional sits, readOnly usage, notable propagation}

## Data
{main entities and relations, briefly}
- IDs: {UUID | IDENTITY | SEQUENCE}; migration naming: {pattern}, next number {n}

## Integrations
- HTTP clients: {system → client class → choice (RestClient/RestTemplate/Feign…)}
- Messaging: {topics → listener/producer classes}
- Cache / Redis / other: {…}
- Config: profiles {list}; key groups {app.payment, spring.datasource, …} (names only, never values)

## Security
- {auth model, where configured, public paths}

## Testing
- {framework + mocking + test DB}; naming: {pattern}
- Run: `{literal test command}` (module-scoped: `{…}`)
- Lint: `{literal lint command}`; coverage: {Kover/JaCoCo + gate or "none"}

## Conventions in use (facts, not rules)
- Commit/branch naming: {Conventional Commits | "none observed"}
- Mixed usage: {HTTP client: RestTemplate 12 / RestClient 3, …}: the decided standard is in docs/conventions/stack-decisions.md

## ⚠️ Watch out
- **{area}**: {risk or ambiguity} → {what to do}
```

Rules:
- Commit: use `git rev-parse --short HEAD` literally (the scan shows it). No git → `unknown`, and add a Watch out line: "staleness tracked by date only". Shallow clone → a Watch out line: "history incomplete; diff-based updates unreliable".
- Mixed or ambiguous facts (MVC and WebFlux, two layering styles, modules that disagree) go in **Watch out**, never presented as "the" convention. Later tasks trust this file; an honest "ambiguous" beats a confident wrong answer.
- No migration tool found: say so plainly.
- Never write config values, secrets, hosts, tokens or customer data. Key names only.

## Large repos (multi-module, or more than ~50 classes per module)

```
docs/codebase/CODEBASE.md          ← overview: stack, module list (one line each), links
docs/codebase/summary-{module}.md  ← the sections above for one module, with its own Testing commands
```

A task loads the overview plus the one module it touches.

## Update

1. The scan lists the files changed since the header's commit, grouped by section (build, api, service, data, security, config, integrations, testing).
2. Patch only those sections. Read the changed files, not the whole repo.
3. A new module → add `summary-{module}.md` and link it from the overview.
4. Bump `Last updated` and the commit in the header every time the file is edited.
5. If the scan says `regenerate`, or a section no longer matches the code after patching, switch to Generate.

## Staleness rule (used by AGENTS.md and by other skills)

CODEBASE.md is stale when it is missing, or its `Last updated` date is more than 14 days old. Then run `/kiritor:kt-springboot-starto codebase` before project-wide work (a new feature, a refactor, a bug investigation across modules). Keep this number in sync with the line in AGENTS.md.
