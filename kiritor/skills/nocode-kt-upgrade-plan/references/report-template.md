# Upgrade plan report template (Spring Boot + Kotlin)

Write in the user's language; keep code, paths, versions and commands as they are. Every finding cites `path:line` or the dependency coordinate. Mark facts from the official notes you read with the source; mark the rest "from the skill's rules, not checked against the notes".

```markdown
# Upgrade plan: Spring Boot <from> → <to> (<repo/module>)

Build: <Gradle Kotlin DSL / Groovy / Maven> · Modules: <n> · Online lookups: <yes / no> · try-build: <done / not run>

## 1. Summary
<3–5 sentences: target and why, number of steps, the blockers, size estimate, biggest risk.>

## 2. Current → target
| Item | Current (file) | Target | Must change? |
|---|---|---|---|
| Spring Boot | 2.6.4 (build.gradle.kts:2) | 3.5.x → 4.0.x | yes |
| Java | 11 (toolchain), 17 (Dockerfile) | 21 | yes, align |
| Kotlin | … | … | … |
| Gradle / Maven | … | … | … |
| Spring Cloud | … | … | … |

## 3. Blockers (must be solved before or during the jump)
- <library or code that cannot move as is; what replaces it; effort>

## 4. Libraries
| Dependency | Now | Needed for target | Why | Effort |
|---|---|---|---|---|

Pinned over the BOM: <list and what to do>

## 5. Steps
### Step 1: <e.g. Gradle 8.x + Java 17, still Boot 2.6>
- Changes: …
- Code to touch: `path:line` …
- Automated help: <OpenRewrite recipe / properties migrator>
- Done when: build, tests, app start, smoke <endpoints>
### Step 2: Boot 2.7 — fix deprecations
### Step 3: Boot 3.0 …

## 6. Code changes by area
| Area | Rule | Hits | Files | Effort | Step |
|---|---|---|---|---|---|
| Jakarta imports | b3-jakarta | 42 | 30 | S (search/replace) | 3 |
| Security config | b3-wsca | 1 | 1 | M | 3 |

## 7. Risks
- 🔴 <behaviour change that tests may not catch: trailing slash, Hibernate query semantics, ID generation, Jackson defaults, tracing headers between services>
- 🟡 …

## 8. Test plan
- Per step: compile, unit, integration (Testcontainers), app start, endpoints to smoke (list), messaging consumers, scheduled jobs.
- Contract checks with other services (headers, JSON shape, status codes).

## 9. Size
<S / M / L / XL per step and total, with what drives it.>

## 10. Unknowns
- <what the evidence cannot tell: transitive deps, convention plugins, libraries without release notes, private artifacts>
```
