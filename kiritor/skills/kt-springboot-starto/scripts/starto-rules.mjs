// Convention knowledge for kt-springboot-starto: the choice axes the scanner counts, the Spring Boot version gates
// that decide which choices exist, and the default advice per axis. Data reflects the Spring docs as known when
// written; the SKILL tells Claude to confirm gates against the release notes (references/version-gates.md).

// One axis = one convention question. Each choice: id, label, regex on code (main or test files), optional `since`
// (first Boot line where it exists) and `legacyFrom` (Boot line from which new code should not add it).
export const AXES = [
  { id: "http", title: "HTTP client", scope: "main", choices: [
    { id: "restclient", label: "RestClient", re: /\bRestClient\b/, since: "3.2" },
    { id: "httpexchange", label: "@HttpExchange interface", re: /@(HttpExchange|GetExchange|PostExchange|PutExchange|DeleteExchange|PatchExchange)\b/, since: "3.0" },
    { id: "resttemplate", label: "RestTemplate", re: /\bRestTemplate(Builder)?\b/, legacyFrom: "3.2" },
    { id: "webclient", label: "WebClient", re: /\bWebClient\b/ },
    { id: "feign", label: "OpenFeign", re: /@FeignClient\b/ },
    { id: "okhttp", label: "OkHttp direct", re: /\bOkHttpClient\b/ },
    { id: "ktor", label: "Ktor client", re: /\bio\.ktor\.client\b/ },
    { id: "retrofit", label: "Retrofit", re: /\bRetrofit\b/ },
  ] },
  { id: "data", title: "Data access", scope: "main", choices: [
    { id: "jpa", label: "Spring Data JPA", re: /\b(JpaRepository|ListCrudRepository|PagingAndSortingRepository)\b|@Entity\b/ },
    { id: "jdbctemplate", label: "JdbcTemplate", re: /\b(NamedParameter)?JdbcTemplate\b/ },
    { id: "jdbcclient", label: "JdbcClient", re: /\bJdbcClient\b/, since: "3.2" },
    { id: "jooq", label: "jOOQ", re: /\bDSLContext\b|\borg\.jooq\b/ },
    { id: "exposed", label: "Exposed", re: /\borg\.jetbrains\.exposed\b/ },
    { id: "r2dbc", label: "R2DBC / coroutine repositories", re: /\b(CoroutineCrudRepository|R2dbcRepository|ReactiveCrudRepository|R2dbcEntityTemplate)\b/ },
    { id: "mongo", label: "MongoDB", re: /\b(MongoRepository|ReactiveMongoRepository|MongoTemplate)\b/ },
    { id: "mybatis", label: "MyBatis", re: /\borg\.apache\.ibatis\b|\borg\.mybatis\b/ },
  ] },
  { id: "errors", title: "Error handling", scope: "main", choices: [
    { id: "advice", label: "@RestControllerAdvice", re: /@(Rest)?ControllerAdvice\b/ },
    { id: "problemdetail", label: "ProblemDetail", re: /\bProblemDetail\b|\bErrorResponseException\b/, since: "3.0" },
    { id: "rse", label: "ResponseStatusException", re: /\bResponseStatusException\b/ },
    { id: "statusannotation", label: "@ResponseStatus on exceptions", re: /@ResponseStatus\b[^\n]*\n[^\n]*class\s+\w+[^\n]*(Exception|Error)\b/ },
  ] },
  { id: "mapping", title: "DTO mapping", scope: "main", choices: [
    { id: "extension", label: "extension functions (toX())", re: /\bfun\s+[\w<>?, ]+\.to[A-Z]\w*\s*\(/ },
    { id: "mapstruct", label: "MapStruct", re: /\borg\.mapstruct\b/ },
    { id: "modelmapper", label: "ModelMapper", re: /\bModelMapper\b/ },
  ] },
  { id: "config", title: "Configuration binding", scope: "main", choices: [
    { id: "configprops", label: "@ConfigurationProperties", re: /@ConfigurationProperties\b/ },
    { id: "value", label: "@Value", re: /@Value\s*\(/ },
  ] },
  { id: "concurrency", title: "Concurrency model", scope: "main", choices: [
    { id: "blocking", label: "blocking MVC", re: /@(Rest)?Controller\b(?![\s\S]*\b(suspend\s+fun|Mono<|Flux<))/ },
    { id: "coroutines", label: "coroutines (suspend)", re: /\bsuspend\s+fun\b/ },
    { id: "reactor", label: "Reactor (Mono/Flux)", re: /\b(Mono|Flux)\s*</ },
    { id: "async", label: "@Async / CompletableFuture", re: /@Async\b|\bCompletableFuture\b/ },
  ] },
  { id: "logging", title: "Logging", scope: "main", choices: [
    { id: "kotlinlogging", label: "kotlin-logging", re: /\bKotlinLogging\b|\bmu\.KLogging\b|\bio\.github\.oshai\b/ },
    { id: "slf4j", label: "SLF4J LoggerFactory", re: /\bLoggerFactory\.getLogger\b|\bLogManager\.getLogger\b/ },
  ] },
  { id: "messaging", title: "Messaging", scope: "main", choices: [
    { id: "kafka", label: "Kafka", re: /@KafkaListener\b|\bKafkaTemplate\b/ },
    { id: "rabbit", label: "RabbitMQ", re: /@RabbitListener\b|\bRabbitTemplate\b/ },
    { id: "jms", label: "JMS", re: /@JmsListener\b|\bJmsTemplate\b/ },
    { id: "stream", label: "Spring Cloud Stream", re: /\bStreamBridge\b/ },
  ] },
  { id: "mocking", title: "Mocking", scope: "test", choices: [
    { id: "mockk", label: "MockK", re: /\bio\.mockk\b/ },
    { id: "mockito", label: "Mockito", re: /\borg\.mockito\b|\bmockito\.kotlin\b|\bcom\.nhaarman\b/ },
  ] },
  { id: "springmocks", title: "Spring bean mocks", scope: "test", choices: [
    { id: "mockkbean", label: "@MockkBean", re: /@MockkBean\b/ },
    { id: "mockitobean", label: "@MockitoBean", re: /@MockitoBean\b|@MockitoSpyBean\b/, since: "3.4" },
    { id: "mockbean", label: "@MockBean", re: /@MockBean\b|@SpyBean\b/, legacyFrom: "3.4" },
  ] },
  { id: "testdb", title: "Test database", scope: "test", choices: [
    { id: "testcontainers", label: "Testcontainers", re: /\borg\.testcontainers\b|@Testcontainers\b|@ServiceConnection\b/ },
    { id: "h2", label: "H2 / embedded", re: /\bjdbc:h2:|@AutoConfigureTestDatabase\b|\bEmbeddedDatabase\b/ },
  ] },
  { id: "testframework", title: "Test framework", scope: "test", choices: [
    { id: "junit5", label: "JUnit 5", re: /\borg\.junit\.jupiter\b/ },
    { id: "kotest", label: "Kotest", re: /\bio\.kotest\b/ },
    { id: "junit4", label: "JUnit 4", re: /\borg\.junit\.(Test|Before|After|Rule|runner)\b/, legacyFrom: "2.4" },
  ] },
];

// Risks: patterns that are always worth listing (count + files). `from` limits a risk to Boot lines at or above it.
export const RISKS = [
  { id: "field-injection", label: "field injection (@Autowired lateinit var)", re: /@Autowired\s+(?:(?:private|protected|internal|lateinit)\s+)*var\b|@Autowired\s+private\s+\w/, scope: "main" },
  { id: "javax-imports", label: "javax.* imports on Boot 3+ (must be jakarta.*)", re: /^import\s+javax\.(persistence|servlet|validation|annotation\.PostConstruct|transaction)\b/m, scope: "all", from: "3.0" },
  { id: "security-adapter", label: "WebSecurityConfigurerAdapter (removed in Boot 3)", re: /\bWebSecurityConfigurerAdapter\b/, scope: "main" },
  { id: "println", label: "println in main code", re: /(^|[^\w.])println\s*\(/m, scope: "main" },
  { id: "double-bang", label: "!! (non-null assertion)", re: /[\w)\]]!!/, scope: "main" },
  { id: "transactional-controller", label: "@Transactional in a controller", re: /@(Rest)?Controller\b[\s\S]*@Transactional\b|@Transactional\b[\s\S]*@(Rest)?Controller\b/, scope: "main" },
  { id: "runblocking", label: "runBlocking in main code", re: /\brunBlocking\s*[({]/, scope: "main" },
  { id: "printstacktrace", label: "printStackTrace()", re: /\.printStackTrace\(\)/, scope: "main" },
];

// Version gates: features that exist only from a Boot line (and sometimes a Java version).
export const GATES = [
  { id: "jakarta", since: "3.0", feature: "jakarta.* namespace (javax.* gone)" },
  { id: "problemdetail", since: "3.0", feature: "ProblemDetail (RFC 9457) error bodies; `spring.mvc.problemdetails.enabled`" },
  { id: "httpexchange", since: "3.0", feature: "@HttpExchange declarative clients (WebClient adapter; RestClient adapter from 3.2)" },
  { id: "micrometer-tracing", since: "3.0", feature: "Micrometer Tracing / Observation API (Sleuth removed)" },
  { id: "serviceconnection", since: "3.1", feature: "Testcontainers @ServiceConnection and dev-time containers" },
  { id: "restclient", since: "3.2", feature: "RestClient (RestTemplate stays, in maintenance)" },
  { id: "jdbcclient", since: "3.2", feature: "JdbcClient" },
  { id: "virtual-threads", since: "3.2", java: "21", feature: "virtual threads (`spring.threads.virtual.enabled`)" },
  { id: "mockitobean", since: "3.4", feature: "@MockitoBean / @MockitoSpyBean (@MockBean deprecated)" },
  { id: "structured-logging", since: "3.4", feature: "structured logging (`logging.structured.format.*`)" },
  { id: "http-service-clients", since: "4.0", feature: "HTTP service client auto-configuration (@ImportHttpServices)" },
  { id: "api-versioning", since: "4.0", feature: "API versioning support in Spring MVC / WebFlux" },
  { id: "jackson3", since: "4.0", feature: "Jackson 3 (`tools.jackson`)" },
  { id: "jspecify", since: "4.0", feature: "JSpecify nullness in Spring APIs (Kotlin sees non-null types)" },
];

// Kotlin language gates: rules in kotlin-style.md that depend on the Kotlin version.
export const KOTLIN_GATES = [
  { id: "entries", since: "1.9", feature: "`Enum.entries` instead of `values()`; `data object`" },
  { id: "k2", since: "2.0", feature: "K2 compiler (prefer KSP over kapt; compiler plugins must support K2)" },
  { id: "guard-when", since: "2.2", feature: "guard conditions in `when`, non-local break/continue (stable)" },
];

// Rough era of a Boot line, so the report can say which world the repo lives in.
export function era(cmp, boot) {
  if (!boot) return "unknown";
  if (cmp(boot, "3.0") < 0) return "Boot 2.x or older (javax, no RestClient/ProblemDetail)";
  if (cmp(boot, "4.0") < 0) return "Boot 3.x (jakarta)";
  return "Boot 4.x (Spring Framework 7, Jackson 3)";
}

// Axes whose advice depends on the Boot line: with an unknown version they must be asked, not guessed.
export const GATED_AXES = new Set(["http", "data", "errors", "concurrency", "springmocks", "testdb"]);

const atLeast = (cmp, boot, l) => !!boot && cmp(boot, l) >= 0;

// Default advice for an axis, given the Boot line, what is used and project facts. Returns { recommend, why }.
// The team's answer always wins; this only fills the "Recommended" column.
export function advise(axisId, ctx) {
  const { boot, cmp, used, reactive, java } = ctx;
  const has = (id) => used.includes(id);
  if (!boot && GATED_AXES.has(axisId)) return { recommend: "ask: Spring Boot version unknown", why: "the choices depend on the Boot line; confirm it first" };
  switch (axisId) {
    case "http":
      if (atLeast(cmp, boot, "4.0")) return { recommend: "RestClient + @HttpExchange interfaces (HTTP service clients)", why: "Boot 4 configures HTTP service clients; RestTemplate is legacy" };
      if (atLeast(cmp, boot, "3.2")) return { recommend: reactive ? "WebClient (reactive app); RestClient for blocking code" : "RestClient (+ @HttpExchange for typed APIs)", why: "RestClient exists from Boot 3.2; RestTemplate is in maintenance, keep old uses, do not add new" };
      if (reactive || has("webclient")) return { recommend: "WebClient", why: "RestClient needs Boot 3.2; app already uses WebClient" };
      return { recommend: "RestTemplate (via RestTemplateBuilder bean)", why: "RestClient needs Boot 3.2; move to RestClient when upgrading" };
    case "data":
      if (has("jpa") && atLeast(cmp, boot, "3.2")) return { recommend: "Spring Data JPA; JdbcClient for hand-written SQL", why: "JdbcClient (3.2+) replaces new JdbcTemplate code" };
      if (has("jpa")) return { recommend: "Spring Data JPA; JdbcTemplate for hand-written SQL", why: "keep the existing stack" };
      return { recommend: used[0] ? "keep " + used[0] : "Spring Data JPA (ask: JPA, JDBC/JdbcClient, jOOQ or Exposed)", why: "team choice" };
    case "errors":
      return atLeast(cmp, boot, "3.0")
        ? { recommend: "one @RestControllerAdvice returning ProblemDetail", why: "ProblemDetail is built in from Boot 3" }
        : { recommend: "one @RestControllerAdvice with one error DTO", why: "ProblemDetail needs Boot 3" };
    case "mapping":
      return has("mapstruct") ? { recommend: "MapStruct (already used)", why: "keep one mapper style" } : { recommend: "extension functions `fun Entity.toDto()` next to the DTO", why: "no extra dependency, idiomatic Kotlin" };
    case "config":
      return { recommend: "@ConfigurationProperties data classes (constructor binding)", why: "typed, validated, testable; @Value only for one-off values" };
    case "concurrency":
      if (has("reactor") || reactive) return { recommend: has("coroutines") ? "coroutines on WebFlux (suspend / Flow)" : "keep Reactor", why: "app is reactive" };
      if (atLeast(cmp, boot, "3.2") && Number(java) >= 21) return { recommend: "blocking MVC; consider virtual threads", why: "Boot 3.2+ on Java 21" };
      return { recommend: "blocking MVC (no coroutines in controllers unless already used)", why: "simplest model for MVC" };
    case "logging":
      return has("kotlinlogging") ? { recommend: "kotlin-logging", why: "already used" } : { recommend: "SLF4J `LoggerFactory.getLogger(javaClass)` or kotlin-logging (pick one)", why: "one style" };
    case "messaging":
      return { recommend: used.length ? "keep " + used.join(" + ") : "none", why: "only document what exists" };
    case "mocking":
      return has("mockk") || !has("mockito") ? { recommend: "MockK (+ springmockk @MockkBean)", why: "Kotlin-first: final classes, coroutines" } : { recommend: "Mockito (+ mockito-kotlin)", why: "already used" };
    case "springmocks":
      if (has("mockkbean")) return { recommend: "@MockkBean", why: "matches MockK" };
      return atLeast(cmp, boot, "3.4") ? { recommend: "@MockitoBean", why: "@MockBean is deprecated from Boot 3.4" } : { recommend: "@MockBean", why: "@MockitoBean needs Boot 3.4" };
    case "testdb":
      return atLeast(cmp, boot, "3.1") ? { recommend: "Testcontainers with @ServiceConnection", why: "real database, no H2 dialect drift" } : { recommend: "Testcontainers (@DynamicPropertySource)", why: "real database" };
    case "testframework":
      return has("kotest") && !has("junit5") ? { recommend: "Kotest", why: "already used" } : { recommend: "JUnit 5", why: "Spring default" };
    default:
      return { recommend: "", why: "" };
  }
}
