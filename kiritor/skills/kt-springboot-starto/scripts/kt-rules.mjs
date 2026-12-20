// Upgrade knowledge for nocode-kt-upgrade-plan: Spring Boot line → baseline and managed versions, library rules,
// code / config / build rules. Each rule names the Boot (or Kotlin) line where it starts to matter.
// Data reflects the official migration guides as known when written; the SKILL tells Claude to confirm against
// the release notes (references/spring-boot-upgrade.md lists them). Lines newer than the table use its last entry.

// java/kotlin/gradle/maven are minimums; the rest are what the Boot BOM manages (approximate line).
export const BOOT = {
  "2.6": { java: "8", kotlin: "1.6", gradle: "6.8", maven: "3.5", framework: "5.3", security: "5.6", hibernate: "5.6", cloud: "2021.0", springdoc: "1.6", flyway: "8" },
  "2.7": { java: "8", kotlin: "1.6", gradle: "6.8", maven: "3.5", framework: "5.3", security: "5.7", hibernate: "5.6", cloud: "2021.0", springdoc: "1.6", flyway: "8" },
  "3.0": { java: "17", kotlin: "1.7", gradle: "7.5", maven: "3.6.3", framework: "6.0", security: "6.0", hibernate: "6.1", cloud: "2022.0", springdoc: "2.0", flyway: "9" },
  "3.1": { java: "17", kotlin: "1.7", gradle: "7.5", maven: "3.6.3", framework: "6.0", security: "6.1", hibernate: "6.2", cloud: "2022.0", springdoc: "2.1", flyway: "9" },
  "3.2": { java: "17", kotlin: "1.7", gradle: "7.5", maven: "3.6.3", framework: "6.1", security: "6.2", hibernate: "6.4", cloud: "2023.0", springdoc: "2.3", flyway: "9" },
  "3.3": { java: "17", kotlin: "1.7", gradle: "7.5", maven: "3.6.3", framework: "6.1", security: "6.3", hibernate: "6.5", cloud: "2023.0", springdoc: "2.6", flyway: "10" },
  "3.4": { java: "17", kotlin: "1.7", gradle: "7.6.4", maven: "3.6.3", framework: "6.2", security: "6.4", hibernate: "6.6", cloud: "2024.0", springdoc: "2.7", flyway: "10" },
  "3.5": { java: "17", kotlin: "1.7", gradle: "7.6.4", maven: "3.6.3", framework: "6.2", security: "6.5", hibernate: "6.6", cloud: "2025.0", springdoc: "2.8", flyway: "11" },
  "4.0": { java: "17", kotlin: "2.2", gradle: "8.14", maven: "3.6.3", framework: "7.0", security: "7.0", hibernate: "7.1", cloud: "2025.1", springdoc: "3.0", flyway: "11", jackson: "3" },
};

// Steps a jump should go through: the last minor of each major first (2.7 before 3.x, 3.5 before 4.x).
export const STEPPING = ["2.7", "3.5"];

// Groups the Boot BOM manages: an explicit version on them overrides the BOM.
export const MANAGED = /^(org\.springframework(\.\w+)*|com\.fasterxml\.jackson(\.\w+)*|tools\.jackson(\.\w+)*|org\.hibernate(\.\w+)*|org\.flywaydb|org\.liquibase|io\.micrometer|org\.jetbrains\.kotlin|org\.jetbrains\.kotlinx|org\.postgresql|com\.mysql|org\.mariadb\.jdbc|com\.h2database|org\.junit(\.\w+)*|org\.mockito|org\.assertj|org\.testcontainers|io\.projectreactor(\.\w+)*|org\.apache\.tomcat(\.\w+)*|ch\.qos\.logback|org\.slf4j|com\.zaxxer|org\.yaml|io\.netty|jakarta\.\w+|org\.apache\.httpcomponents(\.\w+)*|org\.awaitility|io\.r2dbc|org\.mongodb|org\.apache\.kafka|com\.github\.ben-manes\.caffeine|org\.thymeleaf(\.\w+)*|net\.bytebuddy|io\.lettuce|redis\.clients|org\.apache\.logging\.log4j|com\.google\.code\.gson|org\.aspectj|io\.opentelemetry)$/;

const lt = (cmp, a, b) => a && cmp(a, b) < 0;

// Library rules: id, match on "group:artifact", check(ctx) → message or null.
// ctx = { from, to (Boot lines), version (declared, may be ""), cmp, has(regex) }.
export const LIB_RULES = [
  { id: "lib-springfox", match: /^io\.springfox:/, check: (c) => (c.cmp(c.to, "3.0") >= 0 ? "Springfox does not work with Boot 3 (Spring Framework 6). Replace with springdoc-openapi 2.x (`org.springdoc:springdoc-openapi-starter-webmvc-ui`) and move annotations from `io.swagger.annotations` to `io.swagger.v3.oas.annotations`." : null) },
  { id: "lib-springdoc", match: /^org\.springdoc:/, check: (c) => {
    const v4 = c.cmp(c.to, "4.0") >= 0;
    if (c.cmp(c.to, "3.0") >= 0 && (lt(c.cmp, c.version, "2.0") || /springdoc-openapi-(ui|webmvc-core|webflux-ui|kotlin|data-rest|security)$/.test(c.artifact))) return `Boot 3 needs springdoc-openapi ${v4 ? "2.x (3.x for Boot 4)" : "2.x"} with the new artifacts (\`springdoc-openapi-starter-webmvc-ui\` / \`-webflux-ui\`); the 1.x \`springdoc-openapi-ui\`, \`-kotlin\`, \`-security\` artifacts are gone (Kotlin and security support are built in).`;
    if (v4 && lt(c.cmp, c.version, "3.0")) return "Boot 4 needs springdoc-openapi 3.x.";
    const want = (lookupBoot(c.to) || {}).springdoc;
    return want && lt(c.cmp, c.version, want) ? `Boot ${c.to} pairs with springdoc-openapi ${want}.x or newer.` : null;
  } },
  { id: "lib-sleuth", match: /^org\.springframework\.cloud:spring-cloud-(starter-)?sleuth/, check: (c) => (c.cmp(c.to, "3.0") >= 0 ? "Spring Cloud Sleuth is gone in Spring Cloud 2022 / Boot 3. Use Micrometer Tracing (`io.micrometer:micrometer-tracing-bridge-brave` or `-otel`) with `spring-boot-starter-actuator`; trace header names and log pattern keys change." : null) },
  { id: "lib-cloud-bom", match: /^org\.springframework\.cloud:spring-cloud-dependencies$/, check: (c) => {
    const want = (lookupBoot(c.to) || {}).cloud;
    return want && c.version && !c.version.startsWith(want) ? `Boot ${c.to} needs Spring Cloud ${want}.x (declared ${c.version}). Every spring-cloud-* starter follows the train.` : null;
  } },
  { id: "lib-javax", match: /^javax\.(servlet|persistence|validation|annotation|transaction|mail|ws\.rs|xml\.bind|inject):/, check: (c) => (c.cmp(c.to, "3.0") >= 0 ? `\`${c.group}:${c.artifact}\` is Java EE. Boot 3 uses Jakarta EE: switch to the \`jakarta.*\` artifact (usually managed, so drop the version) and change imports.` : null) },
  { id: "lib-hibernate-types", match: /^(com\.vladmihalcea:hibernate-types-|io\.hypersistence:hypersistence-utils-hibernate-5)/, check: (c) => (c.cmp(c.to, "3.0") >= 0 ? "Hibernate 5 type library. Boot 3 uses Hibernate 6: use `io.hypersistence:hypersistence-utils-hibernate-6x` matching the Hibernate minor (`-60`, `-62`, `-63`), and Boot 4 (Hibernate 7) the `-70`/`-71` line." : null) },
  { id: "lib-querydsl", match: /^com\.querydsl:querydsl-(jpa|apt)$/, check: (c) => (c.cmp(c.to, "3.0") >= 0 && c.cmp(c.from, "3.0") < 0 ? "QueryDSL needs the `jakarta` classifier for Boot 3 (`com.querydsl:querydsl-jpa:<v>:jakarta`, and the same for `querydsl-apt` in kapt). QueryDSL 5.x is barely maintained: consider OpenFeign's fork `io.github.openfeign.querydsl`." : null) },
  { id: "lib-httpclient4", match: /^org\.apache\.httpcomponents:httpclient$/, check: (c) => (c.cmp(c.to, "3.0") >= 0 ? "Spring Framework 6 dropped Apache HttpClient 4 support: `HttpComponentsClientHttpRequestFactory` needs `org.apache.httpcomponents.client5:httpclient5` (API changes: timeouts, `CloseableHttpClient` builder)." : null) },
  { id: "lib-oauth-legacy", match: /^org\.springframework\.security\.oauth(\.boot)?:/, check: () => "Legacy Spring Security OAuth (EOL, not compatible with Boot 3). Use `spring-boot-starter-oauth2-resource-server` / `-oauth2-client`, or Spring Authorization Server for an auth server." },
  { id: "lib-springmockk", match: /^com\.ninja-squad:springmockk$/, check: (c) => {
    if (c.cmp(c.to, "3.0") >= 0 && lt(c.cmp, c.version, "4.0")) return "springmockk 4.x is needed for Boot 3 (Spring Framework 6).";
    if (c.cmp(c.to, "4.0") >= 0) return "Check a springmockk release that supports Spring Framework 7 / Boot 4, or move to `@MockitoBean`-style test setup.";
    return null;
  } },
  { id: "lib-jasypt", match: /^com\.github\.ulisesbocchio:jasypt-spring-boot/, check: (c) => (c.cmp(c.to, "3.0") >= 0 && lt(c.cmp, c.version, "3.0.5") ? "jasypt-spring-boot 3.0.5+ is needed for Boot 3." : null) },
  { id: "lib-flyway-db", match: /^org\.flywaydb:flyway-core$/, check: (c) => {
    if (c.cmp(c.to, "3.3") < 0 || c.cmp(c.from, "3.3") >= 0) return null;
    const db = c.has(/^(org\.postgresql:postgresql|com\.mysql:mysql-connector-j|mysql:mysql-connector-java|org\.mariadb\.jdbc:|com\.microsoft\.sqlserver:|com\.oracle\.database)/);
    return db ? "Boot 3.3 brings Flyway 10, which moved database support into modules: add `org.flywaydb:flyway-database-postgresql` (or `flyway-mysql`, `flyway-sqlserver`, ...) or Flyway fails at startup with 'Unsupported Database'." : "Boot 3.3 brings Flyway 10: database support moved into `flyway-database-*` modules; add the one for your database.";
  } },
  { id: "lib-mockito-inline", match: /^org\.mockito:mockito-inline$/, check: (c) => (c.cmp(c.to, "3.1") >= 0 ? "Mockito 5 (Boot 3.1+) made the inline mock maker the default and stopped publishing new `mockito-inline` versions: remove it and keep `mockito-core`." : null) },
  { id: "lib-junit4", match: /^junit:junit$/, check: (c) => (c.cmp(c.to, "2.4") >= 0 ? "JUnit 4 tests need `org.junit.vintage:junit-vintage-engine` to run on the JUnit Platform; plan to migrate them to JUnit 5 (`org.junit.jupiter`)." : null) },
  { id: "lib-undertow", match: /^org\.springframework\.boot:spring-boot-starter-undertow$/, check: (c) => (c.cmp(c.to, "4.0") >= 0 ? "Boot 4 dropped Undertow (not ready for Servlet 6.1): use Tomcat (default) or Jetty." : null) },
  { id: "lib-starter-web", match: /^org\.springframework\.boot:spring-boot-starter-web$/, check: (c) => (c.cmp(c.to, "4.0") >= 0 ? "Boot 4 splits starters into modules: `spring-boot-starter-web` is renamed `spring-boot-starter-webmvc` (old name kept as deprecated for now); tests may need the matching `-test` starters." : null) },
  { id: "lib-jackson-kotlin", match: /^com\.fasterxml\.jackson\.module:jackson-module-kotlin$/, check: (c) => (c.cmp(c.to, "4.0") >= 0 ? "Boot 4 uses Jackson 3 by default: `tools.jackson.module:jackson-module-kotlin`, packages `com.fasterxml.jackson.databind` → `tools.jackson.databind` (annotations stay in `com.fasterxml.jackson.annotation`). Jackson 2 support remains only as a deprecated option." : null) },
  { id: "lib-boot-admin", match: /^de\.codecentric:spring-boot-admin/, check: (c) => (c.version && c.cmp(line(c.version), c.to) !== 0 ? `Spring Boot Admin versions follow Boot: use ${c.to}.x.` : null) },
  { id: "lib-logstash", match: /^net\.logstash\.logback:logstash-logback-encoder$/, check: (c) => (c.cmp(c.to, "3.0") >= 0 && lt(c.cmp, c.version, "7.3") ? "logstash-logback-encoder 7.3+ is needed for Logback 1.4 (Boot 3)." : null) },
  { id: "lib-kotest-spring", match: /^io\.kotest\.extensions:kotest-extensions-spring$/, check: (c) => (c.cmp(c.to, "3.0") >= 0 && lt(c.cmp, c.version, "1.1.2") ? "kotest-extensions-spring 1.1.2+ for Spring Framework 6." : null) },
];

function line(v) {
  const m = /^(\d+)\.(\d+)/.exec(v || "");
  return m ? `${m[1]}.${m[2]}` : v;
}

export function lookupBoot(l) {
  if (BOOT[l]) return BOOT[l];
  const keys = Object.keys(BOOT);
  const [ma, mi] = String(l).split(".").map(Number);
  const older = keys.filter((k) => { const [a, b] = k.split(".").map(Number); return a < ma || (a === ma && b <= mi); });
  return older.length ? BOOT[older[older.length - 1]] : null;
}

// Code, config and build rules. files: code (kt/java), config (application*.yml/properties), build (gradle/pom),
// meta (resources/META-INF). at: Boot line (or kotlin line when tool is "kotlin"). kind: removed | deprecated | behaviour.
export const CODE_RULES = [
  // ---- Boot 2.x → 2.7 (do these first) ----
  { id: "b26-circular", at: "2.6", kind: "behaviour", files: "config", re: /allow-circular-references/, title: "Circular bean references are refused by default since 2.6", fix: "Break the cycle (constructor injection makes it visible); `spring.main.allow-circular-references=true` is only a stopgap." },
  { id: "b25-sql-init", at: "2.5", kind: "removed", files: "config", re: /spring\.datasource\.(initialization-mode|schema|data|platform)\b/, title: "`spring.datasource.initialization-mode/schema/data` replaced by `spring.sql.init.*`", fix: "Use `spring.sql.init.mode`, `spring.sql.init.schema-locations`, `spring.sql.init.data-locations`." },
  { id: "b27-autoconfig-file", at: "2.7", kind: "deprecated", files: "meta", re: /org\.springframework\.boot\.autoconfigure\.EnableAutoConfiguration\s*=/, title: "Auto-configuration registered in `spring.factories`", fix: "Move the classes to `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` (one per line) and annotate them with `@AutoConfiguration`; Boot 3 ignores `spring.factories` for this." },
  // ---- Boot 3.0 ----
  { id: "b3-jakarta", at: "3.0", kind: "removed", files: "code", re: /\bimport\s+javax\.(persistence|servlet|validation|annotation\.(PostConstruct|PreDestroy|Resource|security)|transaction\.Transactional|mail|ws\.rs|xml\.bind|inject|websocket)\b/, title: "`javax.*` Java EE imports → `jakarta.*`", fix: "Change the package to `jakarta.*` (keep `javax.sql`, `javax.crypto`, `javax.net`, `javax.naming`: those are JDK). OpenRewrite `org.openrewrite.java.migrate.jakarta.JavaxMigrationToJakarta` does it for Java; for Kotlin use search-and-replace and compile." },
  { id: "b3-wsca", at: "3.0", kind: "removed", files: "code", re: /\bWebSecurityConfigurerAdapter\b/, title: "`WebSecurityConfigurerAdapter` removed (Spring Security 6)", fix: "Declare a `@Bean fun filterChain(http: HttpSecurity): SecurityFilterChain`; `configure(AuthenticationManagerBuilder)` becomes a `UserDetailsService` / `AuthenticationManager` bean; `configure(WebSecurity)` becomes a `WebSecurityCustomizer` bean." },
  { id: "b3-matchers", at: "3.0", kind: "removed", files: "code", re: /\.(antMatchers|mvcMatchers|regexMatchers)\s*\(/, title: "`antMatchers` / `mvcMatchers` / `regexMatchers` removed", fix: "Use `requestMatchers(...)`. Check each pattern: matching semantics differ slightly (MVC vs Ant) and trailing slashes no longer match." },
  { id: "b3-authorize-requests", at: "3.0", kind: "deprecated", files: "code", re: /\.authorizeRequests\s*[({]/, title: "`authorizeRequests` deprecated", fix: "Use `authorizeHttpRequests { }` (lambda DSL); it also applies to every dispatch type by default, so error pages and forwards need explicit rules." },
  { id: "b3-global-method", at: "3.0", kind: "deprecated", files: "code", re: /@EnableGlobalMethodSecurity\b/, title: "`@EnableGlobalMethodSecurity` deprecated", fix: "Use `@EnableMethodSecurity` (pre/post enabled by default; `securedEnabled`/`jsr250Enabled` opt-in)." },
  { id: "b3-trailing-slash", at: "3.0", kind: "behaviour", files: "code", re: /@(Get|Post|Put|Delete|Patch|Request)Mapping\s*\(\s*(value\s*=\s*)?\[?\s*"[^"]*\/"/, title: "Trailing slash matching disabled: `/orders/` no longer matches `/orders`", fix: "Remove trailing slashes from mappings and clients, or add both paths explicitly; tell API clients." },
  { id: "b3-local-server-port", at: "3.0", kind: "removed", files: "code", re: /org\.springframework\.boot\.web\.server\.LocalServerPort/, title: "`LocalServerPort` moved", fix: "Import `org.springframework.boot.test.web.server.LocalServerPort`." },
  { id: "b3-constructor-binding", at: "3.0", kind: "removed", files: "code", re: /org\.springframework\.boot\.context\.properties\.ConstructorBinding/, title: "`@ConstructorBinding` moved and is no longer needed on the class", fix: "Remove it from classes with a single constructor; if needed on a constructor, import `org.springframework.boot.context.properties.bind.ConstructorBinding`." },
  { id: "b3-status-code", at: "3.0", kind: "removed", files: "code", re: /\b(getRawStatusCode|rawStatusCode)\b|\.statusCode\s*==\s*HttpStatus\./, title: "`getStatusCode()` returns `HttpStatusCode`; `rawStatusCode` deprecated", fix: "Compare with `statusCode.value()` or `HttpStatusCode.valueOf(...)`; `HttpStatus` enum is no longer what you get back." },
  { id: "b3-hibernate-type", at: "3.0", kind: "removed", files: "code", re: /@Type\s*\(\s*type\s*=|@TypeDefs?\b|org\.hibernate\.annotations\.TypeDef/, title: "Hibernate 6: `@Type(type = ...)` and `@TypeDef` removed", fix: "Use `@JdbcTypeCode(SqlTypes.JSON)` for JSON, `@Type(SomeType::class)` with a new `UserType`, or hypersistence-utils for Hibernate 6." },
  { id: "b3-hibernate-dialect", at: "3.0", kind: "deprecated", files: "config", re: /hibernate\.dialect\s*[:=]\s*\S*(PostgreSQL\d+Dialect|MySQL\d+Dialect|MySQL5InnoDBDialect|Oracle\d+[cg]?Dialect|SQLServer\d+Dialect)/, title: "Versioned Hibernate dialects deprecated", fix: "Remove the property (Hibernate 6 detects the database) or use `PostgreSQLDialect` / `MySQLDialect`." },
  { id: "b3-id-generator", at: "3.0", kind: "removed", files: "config", re: /use-new-id-generator-mappings/, title: "`spring.jpa.hibernate.use-new-id-generator-mappings` removed", fix: "Remove it; `@GeneratedValue(strategy = AUTO)` now uses a sequence (`hibernate_sequence` per entity `_seq`): check existing tables or set `GenerationType.IDENTITY` explicitly." },
  { id: "b3-redis-keys", at: "3.0", kind: "removed", files: "config", re: /spring\.redis\./, title: "`spring.redis.*` → `spring.data.redis.*`", fix: "Rename the keys (values unchanged)." },
  { id: "b3-cassandra-keys", at: "3.0", kind: "removed", files: "config", re: /spring\.data\.cassandra\./, title: "`spring.data.cassandra.*` → `spring.cassandra.*`", fix: "Rename the keys." },
  { id: "b3-metrics-export", at: "3.0", kind: "removed", files: "config", re: /management\.metrics\.export\./, title: "`management.metrics.export.<registry>.*` → `management.<registry>.metrics.export.*`", fix: "Rename per registry, e.g. `management.prometheus.metrics.export.enabled`." },
  { id: "b3-header-size", at: "3.0", kind: "removed", files: "config", re: /server\.max-http-header-size/, title: "`server.max-http-header-size` → `server.max-http-request-header-size`", fix: "Rename the key." },
  { id: "b3-sleuth-code", at: "3.0", kind: "removed", files: "code", re: /\b(org\.springframework\.cloud\.sleuth|brave\.Tracer)\b/, title: "Sleuth APIs in code", fix: "Use `io.micrometer.tracing.Tracer` / `Observation` API." },
  { id: "b3-sleuth-keys", at: "3.0", kind: "removed", files: "config", re: /spring\.sleuth\./, title: "`spring.sleuth.*` keys", fix: "Use `management.tracing.*` (sampling probability, propagation type)." },
  { id: "b3-httpclient4", at: "3.0", kind: "removed", files: "code", re: /\bimport\s+org\.apache\.http\.(impl\.client|client)\b/, title: "Apache HttpClient 4 used with Spring's request factory", fix: "Move to HttpClient 5 (`org.apache.hc.client5`) or to `RestClient`/`WebClient` with the JDK client." },
  { id: "b3-path-matcher", at: "3.0", kind: "behaviour", files: "config", re: /matching-strategy\s*[:=]\s*ant[-_]path[-_]matcher/i, title: "`ant_path_matcher` kept explicitly", fix: "Fine for now, but `PathPatternParser` is the default and the Ant matcher is deprecated for MVC in Framework 7; plan to drop it." },
  // ---- Boot 3.1 – 3.5 ----
  { id: "b31-and-chain", at: "3.1", kind: "deprecated", files: "code", re: /\)\s*\.and\(\)/, title: "Security DSL `.and()` chains deprecated (Security 6.1)", fix: "Rewrite with the lambda DSL: `http { csrf { } authorizeHttpRequests { } }` (Kotlin DSL) or `http.csrf { }.authorizeHttpRequests { }`. Removed in Security 7." },
  { id: "b31-kotlin-security-dsl", at: "3.1", kind: "deprecated", files: "code", re: /\.(csrf|cors|httpBasic|formLogin|sessionManagement|exceptionHandling|headers|oauth2ResourceServer)\(\)\s*\./, title: "Security no-arg configurer calls (`csrf().disable()`) deprecated", fix: "Use the lambda form: `csrf { it.disable() }` / Kotlin DSL `csrf { disable() }`. Removed in Security 7." },
  { id: "b32-virtual-threads", at: "3.2", kind: "behaviour", files: "config", re: /spring\.threads\.virtual\.enabled\s*[:=]\s*true/, title: "Virtual threads enabled", fix: "Check `synchronized` blocks around I/O (pinning on Java < 24) and ThreadLocal-heavy libraries." },
  { id: "b34-mockbean", at: "3.4", kind: "deprecated", files: "code", re: /@(MockBean|SpyBean)\b/, title: "`@MockBean` / `@SpyBean` deprecated (removed in Boot 4)", fix: "Use `@MockitoBean` / `@MockitoSpyBean` from `org.springframework.test.context.bean.override.mockito` (springmockk users: `@MockkBean` stays)." },
  // ---- Boot 4.0 ----
  { id: "b4-jackson3", at: "4.0", kind: "removed", files: "code", re: /\bimport\s+com\.fasterxml\.jackson\.(databind|core|module|datatype|dataformat)\b/, title: "Jackson 2 packages (Boot 4 uses Jackson 3)", fix: "Change to `tools.jackson.*` (annotations stay `com.fasterxml.jackson.annotation`); `ObjectMapper` is immutable, configure through `JsonMapper.builder()` / `JsonMapperBuilderCustomizer`." },
  { id: "b4-jackson-keys", at: "4.0", kind: "behaviour", files: "config", re: /spring\.jackson\.(serialization|deserialization|mapper|parser|generator)\./, title: "Jackson feature keys", fix: "Check each feature still exists in Jackson 3 (several moved to `DateTimeFeature`/`EnumFeature` and defaults changed, e.g. dates are no longer written as timestamps)." },
  { id: "b4-nullable", at: "4.0", kind: "deprecated", files: "code", re: /\bimport\s+org\.springframework\.lang\.(Nullable|NonNull|NonNullApi|NonNullFields)\b/, title: "Spring's nullability annotations deprecated", fix: "Use JSpecify (`org.jspecify.annotations.Nullable`, `@NullMarked`). Kotlin now sees Spring APIs with JSpecify nullness: some platform types become nullable/non-null and may not compile." },
  { id: "b4-mockbean-removed", at: "4.0", kind: "removed", files: "code", re: /\bimport\s+org\.springframework\.boot\.test\.mock\.mockito\.(MockBean|SpyBean)\b/, title: "`@MockBean` / `@SpyBean` removed", fix: "Use `@MockitoBean` / `@MockitoSpyBean`." },
  { id: "b4-undertow-keys", at: "4.0", kind: "removed", files: "config", re: /server\.undertow\./, title: "Undertow settings (Undertow dropped)", fix: "Move to Tomcat/Jetty equivalents." },
  // ---- Kotlin (at = Kotlin line) ----
  { id: "kt2-kotlin-options", tool: "kotlin", at: "2.0", kind: "deprecated", files: "build", re: /\bkotlinOptions\s*\{/, title: "`kotlinOptions { }` deprecated (Kotlin 2.0) and an error in newer Kotlin Gradle plugins", fix: "Use `kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_21); freeCompilerArgs.addAll(\"-Xjsr305=strict\") } }`." },
  { id: "kt2-k2", tool: "kotlin", at: "2.0", kind: "behaviour", files: "build", re: /\bkapt\b|id\s*\(?\s*["']org\.jetbrains\.kotlin\.kapt["']/, title: "kapt with the K2 compiler", fix: "kapt runs in K1 fallback mode and is in maintenance: move annotation processors to KSP where available (MapStruct, QueryDSL still need kapt); check build time." },
  { id: "b3-jvm-target", at: "3.0", kind: "removed", files: "build", re: /jvmTarget\s*=\s*["']1\.8["']|JvmTarget\.JVM_1_8|VERSION_1_8/, title: "JVM target 1.8", fix: "Boot 3+ needs Java 17 bytecode: set the toolchain to 17/21 (`kotlin { jvmToolchain(21) }`)." },
];

// OpenRewrite recipes per target Boot line (Java sources; Kotlin support in OpenRewrite is limited).
export const RECIPES = {
  "2.7": "org.openrewrite.java.spring.boot2.UpgradeSpringBoot_2_7",
  "3.0": "org.openrewrite.java.spring.boot3.UpgradeSpringBoot_3_0",
  "3.1": "org.openrewrite.java.spring.boot3.UpgradeSpringBoot_3_1",
  "3.2": "org.openrewrite.java.spring.boot3.UpgradeSpringBoot_3_2",
  "3.3": "org.openrewrite.java.spring.boot3.UpgradeSpringBoot_3_3",
  "3.4": "org.openrewrite.java.spring.boot3.UpgradeSpringBoot_3_4",
  "3.5": "org.openrewrite.java.spring.boot3.UpgradeSpringBoot_3_5",
  "4.0": "org.openrewrite.java.spring.boot4.UpgradeSpringBoot_4_0",
};
