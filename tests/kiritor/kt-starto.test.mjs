// Tests for kiritor/skills/kt-springboot-starto/scripts/detect-kt-stack.mjs and starto-rules.mjs
// Run: node --test tests/kiritor/kt-starto.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const DIR = path.join(SKILLS, "kt-springboot-starto/scripts");
const SCRIPT = path.join(DIR, "detect-kt-stack.mjs");
const { detect, architecture, violations, endpoints, entities, migrations, configKeys, yamlKeys, commands, codebaseStatus, sectionOf, aiFiles, gitFacts, git, isTest, formatText, main } = await import(SCRIPT);
const { AXES, GATES, RISKS, advise } = await import(path.join(DIR, "starto-rules.mjs"));
const { cmp } = await import(path.join(DIR, "versions.mjs"));

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ktstarto-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};
const gitInit = (dir) => {
  const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
  const run = (...a) => execFileSync("git", ["-C", dir, ...a], { env, stdio: "pipe", encoding: "utf8" }).trim();
  run("init", "-q", "-b", "main");
  run("add", "-A");
  run("commit", "-q", "-m", "feat: init");
  return run;
};

const K = "src/main/kotlin/com/acme/shop";
const BASE = {
  "build.gradle.kts": 'plugins { id("org.springframework.boot") version "3.3.4"\n kotlin("jvm") version "1.9.25"\n id("org.jetbrains.kotlinx.kover") version "0.8.0"\n id("org.jlleitschuh.gradle.ktlint") version "12.1.0" }\njava { toolchain { languageVersion = JavaLanguageVersion.of(21) } }\ndependencies {\n implementation("org.springframework.boot:spring-boot-starter-web")\n implementation("org.springframework.boot:spring-boot-starter-data-jpa")\n implementation("org.springframework.kafka:spring-kafka")\n testImplementation("io.mockk:mockk:1.13.12")\n}\n',
  gradlew: "",
  [`${K}/ShopApplication.kt`]: "package com.acme.shop\n@SpringBootApplication\nclass ShopApplication\n",
  [`${K}/order/controller/OrderController.kt`]: 'package com.acme.shop.order.controller\nimport com.acme.shop.order.repository.OrderRepository\n@RestController\n@RequestMapping("/api/orders")\nclass OrderController(private val repo: OrderRepository) {\n  @GetMapping("/{id}")\n  fun get(@PathVariable id: Long) = repo.findById(id)!!\n  @PostMapping\n  fun create() {}\n  @RequestMapping(value = ["/x"], method = [RequestMethod.PUT])\n  fun put() {}\n  @RequestMapping("/any", produces = ["application/json"])\n  fun any() {}\n}\n',
  [`${K}/order/service/OrderService.kt`]: '@file:Suppress("x")\npackage com.acme.shop.order.service\n@Service\nclass OrderService(@Value("\\${x}") val x: String) {\n  @Transactional fun a() { println("x") }\n}\n',
  [`${K}/order/repository/OrderRepository.kt`]: 'package com.acme.shop.order.repository\ninterface OrderRepository : JpaRepository<Order, Long>\n@Entity\n@Table(name = "orders")\nclass Order(@Id @GeneratedValue(strategy = GenerationType.IDENTITY) val id: Long)\n',
  [`${K}/payment/client/PayClient.kt`]: "package com.acme.shop.payment.client\nclass PayClient(private val rest: RestTemplate)\nclass NewClient(private val c: RestClient)\n",
  [`${K}/payment/messaging/PayListener.kt`]: 'package com.acme.shop.payment.messaging\nclass PayListener { @KafkaListener(topics = ["pay.done", "pay.failed"]) fun on(m: String) {} }\n',
  "src/test/kotlin/com/acme/shop/OrderTest.kt": "package com.acme.shop\nimport io.mockk.mockk\nimport org.junit.jupiter.api.Test\nclass OrderTest { @MockBean lateinit var x: Any }\n",
  "src/main/resources/application.yml": "spring:\n  datasource:\n    url: jdbc:postgresql://db\n    password: s3cr3t-value\n  threads:\n    virtual:\n      enabled: true\napp:\n  pay:\n    key: abc # comment\n",
  "src/main/resources/application-prod.yml": "",
  "src/main/resources/db/migration/V1__init.sql": "",
  "src/main/resources/db/migration/V2__add.sql": "",
  ".github/workflows/ci.yml": "jobs:\n  t:\n    steps:\n      - run: ./gradlew test --no-daemon\n      - run: echo hi\n",
};

test("detect reads versions, axes, risks, api, data, commands and never prints values", () => {
  const dir = fixture(BASE);
  const r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.mode, "existing");
  assert.equal(r.versions.boot, "3.3.4");
  assert.equal(r.versions.bootLine, "3.3");
  assert.equal(r.versions.java, "21");
  assert.equal(r.web, "MVC");
  assert.equal(r.rootPkg, "com.acme.shop");
  assert.deepEqual(r.deps, ["web", "data-jpa", "kafka", "mockk"]);
  const http = r.axes.find((a) => a.id === "http");
  assert.equal(http.status, "mixed");
  assert.equal(http.choices.find((c) => c.id === "resttemplate").legacy, true);
  assert.equal(http.choices.find((c) => c.id === "restclient").available, true);
  assert.match(http.recommend, /RestClient/);
  assert.equal(r.axes.find((a) => a.id === "springmocks").recommend, "@MockBean");
  assert.deepEqual(r.risks.map((x) => x.id).sort(), ["double-bang", "println"]);
  assert.equal(r.architecture.style, "feature");
  assert.equal(r.architecture.violations.length, 1);
  assert.deepEqual(r.api.sample.map((e) => `${e.method} ${e.path}`), ["GET /api/orders/{id}", "POST /api/orders", "PUT /api/orders/x", "ANY /api/orders/any"]);
  assert.deepEqual(r.services.sample, ["OrderService"]);
  assert.deepEqual(r.entities.map((e) => [e.name, e.table, e.id]), [["Order", "orders", "generated IDENTITY"]]);
  assert.equal(r.migrations.latest, "2");
  assert.deepEqual(r.kafkaTopics, ["pay.done", "pay.failed"]);
  assert.deepEqual(r.config.profiles, ["prod"]);
  assert.equal(r.config.virtualThreads, true);
  assert.deepEqual(r.commands.lint, ["./gradlew ktlintCheck"]);
  assert.equal(r.commands.coverage, "kover");
  assert.deepEqual(r.commands.ci, [{ file: ".github/workflows/ci.yml", command: "./gradlew test --no-daemon" }]);
  assert.equal(r.gates.find((g) => g.id === "virtual-threads").open, true);
  assert.equal(r.gates.find((g) => g.id === "mockitobean").open, false);
  assert.equal(r.git.sha, "unknown");
  assert.equal(r.codebase.state, "missing");
  const text = formatText(r);
  assert.match(text, /HTTP client: mixed/);
  assert.match(text, /legacy on this Boot line/);
  assert.match(text, /missing → generate/);
  assert.doesNotMatch(text + JSON.stringify(r), /s3cr3t-value|jdbc:postgresql/);
});

test("git facts and CODEBASE.md status: fresh, patch, regenerate, unknown commit", () => {
  const dir = fixture(BASE);
  const run = gitInit(dir);
  const sha = run("rev-parse", "--short", "HEAD");
  fs.mkdirSync(path.join(dir, "docs/codebase"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs/codebase/CODEBASE.md"), `# CODEBASE.md\n> Last updated: 2026-12-15, generated from commit ${sha}\n`);
  fs.writeFileSync(path.join(dir, "docs/codebase/summary-order.md"), "x");
  let r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.git.sha, sha);
  assert.equal(r.git.branch, "main");
  assert.equal(r.git.conventionalCommits, 100);
  assert.equal(r.git.shallow, false);
  assert.equal(r.codebase.state, "fresh");
  assert.equal(r.codebase.recommend, "up to date");
  assert.deepEqual(r.codebase.subSummaries, ["docs/codebase/summary-order.md"]);
  fs.appendFileSync(path.join(dir, `${K}/order/service/OrderService.kt`), "// x\n");
  run("commit", "-qam", "change service");
  r = detect(dir, { today: "2027-01-20" });
  assert.equal(r.codebase.state, "stale");
  assert.deepEqual(r.codebase.bySection, { service: [`${K}/order/service/OrderService.kt`] });
  assert.equal(r.codebase.recommend, "patch sections");
  fs.writeFileSync(path.join(dir, "settings.gradle.kts"), 'include("a")\n');
  run("add", "-A");
  run("commit", "-qm", "modules");
  assert.equal(detect(dir, { today: "2026-12-20" }).codebase.recommend, "regenerate");
  fs.writeFileSync(path.join(dir, "docs/codebase/CODEBASE.md"), "# CODEBASE.md\n> generated from commit abcdef1\n");
  r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.codebase.state, "no date");
  assert.equal(r.codebase.changed, null);
  const text = formatText(r);
  assert.match(text, /changes since that commit: unknown/);
  assert.match(text, /Conventional Commits/);
});

test("formatText shows changed sections and AI files", () => {
  const dir = fixture({ ...BASE, "AGENTS.md": "x\n<!-- BEGIN:kiritor -->\n<!-- END:kiritor -->\n", "CLAUDE.md": "@AGENTS.md", "docs/conventions/testing.md": "x" });
  const run = gitInit(dir);
  const sha = run("rev-parse", "--short", "HEAD");
  fs.mkdirSync(path.join(dir, "docs/codebase"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs/codebase/CODEBASE.md"), `> Last updated: 2026-12-01, generated from commit \`${sha}\`\n`);
  for (let i = 0; i < 7; i++) fs.writeFileSync(path.join(dir, `${K}/order/service/S${i}Service.kt`), "package com.acme.shop.order.service\n");
  run("add", "-A");
  run("commit", "-qm", "many");
  const r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.mode, "refresh");
  assert.equal(r.ai.kiritorBlock, true);
  assert.deepEqual(r.ai.list, ["AGENTS.md", "CLAUDE.md"]);
  assert.equal(r.codebase.recommend, "regenerate");
  const text = formatText(r);
  assert.match(text, /service: .*…\(\+2\)/);
  assert.match(text, /AGENTS.md has the kiritor block/);
  assert.match(text, /docs\/conventions: docs\/conventions\/testing.md/);
});

test("architecture styles: layered, hexagonal, mixed, unknown; domain violations", () => {
  const f = (pkg, text = "") => ({ rel: `${pkg}.kt`, pkg, text });
  assert.equal(architecture([f("a.b.controller"), f("a.b.service"), f("a.b")], "a.b").style, "layered");
  assert.equal(architecture([f("a.b.domain.model"), f("a.b.adapter.web")], "a.b").style, "hexagonal");
  assert.equal(architecture([f("a.b.controller"), f("a.b.order.service")], "a.b").style, "mixed (layered + feature)");
  assert.equal(architecture([f("a.b.misc"), f("a.b.misc.foo"), f("x.y")], "a.b").style, "unknown");
  assert.equal(architecture([f("a.b")], "").style, "unknown");
  const v = violations([f("a.b.domain", "import a.b.adapter.web.X\nimport a.b.domain.Y\nimport java.util.UUID"), f("x.y", "import a.b.adapter.Z")], "a.b");
  assert.deepEqual(v.map((x) => x.rule), ["domain imports an outer layer"]);
  assert.deepEqual(violations([f("a.b.domain")], ""), []);
});

test("endpoints without class prefix, entities with UUID, assigned and no id", () => {
  assert.deepEqual(endpoints({ rel: "C.kt", text: '@RestController\nclass C {\n @DeleteMapping("/a/{id}")\n fun d() {}\n @PatchMapping\n fun p() {}\n}' }).map((e) => `${e.method} ${e.path}`), ["DELETE /a/{id}", "PATCH /"]);
  assert.deepEqual(entities({ rel: "a/U.kt", text: "@Entity\nclass U(@Id val id: UUID)" }), [{ name: "U", table: "", id: "UUID", file: "a/U.kt" }]);
  assert.equal(entities({ rel: "a/A.kt", text: "@Entity\nclass A(@Id val code: String)" })[0].id, "assigned");
  assert.equal(entities({ rel: "a/N.kt", text: "@Entity\nobject" })[0].id, "none");
  assert.equal(entities({ rel: "a/N.kt", text: "@Entity\nobject" })[0].name, "N");
  assert.deepEqual(entities({ rel: "x.kt", text: "class X" }), []);
});

test("migrations: flyway minor naming, liquibase, none", () => {
  assert.deepEqual(migrations(["src/main/resources/db/migration/V1_1__a.sql", "src/main/resources/db/migration/V1_10__b.sql", "src/main/resources/db/migration/R__view.sql"]), { tool: "flyway", files: 3, latest: "1.10", naming: "V{major}_{minor}__{description}.sql", dir: "src/main/resources/db/migration" });
  assert.deepEqual(migrations(["src/main/resources/db/migration/R__view.sql"]).naming, "");
  assert.deepEqual(migrations(["src/main/resources/db/changelog/db.changelog-master.yaml"]), { tool: "liquibase", files: 1, latest: "", naming: "", dir: "src/main/resources/db/changelog" });
  assert.equal(migrations([]).tool, "none recognized");
});

test("config keys: properties, on-profile, yaml leaves only", () => {
  const c = configKeys([{ rel: "src/main/resources/application.properties", text: "server.port=8080\n# c\napp.x.y: 1\n" }, { rel: "src/main/resources/application.yml", text: "spring:\n  config:\n    activate:\n      on-profile: local\n" }]);
  assert.deepEqual(c, { profiles: ["local"], groups: ["app.x", "server.port", "spring.config"], virtualThreads: false });
  assert.deepEqual(yamlKeys("a:\n  b: 1\n  # x: 2\n  c:\n    d: 3\ne: # only comment\n"), ["a.b", "a.c.d"]);
});

test("commands: maven with and without wrapper, lint tools, jacoco, other CI files", () => {
  const dir = fixture({ ".gitlab-ci.yml": "test:\n  script:\n    - mvn -B verify\n", Jenkinsfile: "sh './mvnw test'\n" });
  const rels = [".gitlab-ci.yml", "Jenkinsfile", "pom.xml", "mvnw"];
  const c = commands(dir, rels, ["detekt spotless jacoco"]);
  assert.equal(c.test, "./mvnw test");
  assert.equal(c.build, "./mvnw verify");
  assert.deepEqual(c.lint, ["./mvnw detekt:check", "./mvnw spotless:check"]);
  assert.equal(c.coverage, "jacoco");
  assert.deepEqual(c.ci.map((x) => x.command), ["mvn -B verify", "./mvnw test"]);
  assert.equal(commands(dir, ["pom.xml"], ["ktlint"]).lint[0], "mvn ktlint:check");
  const g = commands(dir, ["build.gradle"], ["detekt spotless"]);
  assert.equal(g.test, "gradle test");
  assert.deepEqual(g.lint, ["gradle detekt", "gradle spotlessCheck"]);
  assert.equal(g.coverage, "");
});

test("sectionOf, isTest, aiFiles, git helpers outside a repo", () => {
  assert.equal(sectionOf("src/test/kotlin/A.kt"), "testing");
  assert.equal(sectionOf("pom.xml"), "build");
  assert.equal(sectionOf("src/main/kotlin/a/security/X.kt"), "security");
  assert.equal(sectionOf("src/main/resources/application-dev.yml"), "config");
  assert.equal(sectionOf("src/main/kotlin/a/PayClient.kt"), "integrations");
  assert.equal(sectionOf("README.md"), "other");
  assert.equal(isTest("src/main/kotlin/a/FooSpec.kt"), true);
  const dir = fixture({ "x.txt": "" });
  assert.deepEqual(aiFiles(dir, []), { list: [], conventions: [], kiritorBlock: false, agentsLines: 0, decidedBoot: "" });
  assert.equal(git(dir, ["rev-parse", "HEAD"]), null);
  assert.deepEqual(gitFacts(dir), { sha: "unknown", shallow: false, branch: "", conventionalCommits: null });
  assert.deepEqual(codebaseStatus(dir, [], "2026-12-20"), { file: "", state: "missing" });
});

test("reactive app, Boot 2.7 gates, javax risk only on Boot 3", () => {
  const dir = fixture({
    "pom.xml": "<project><parent><artifactId>spring-boot-starter-parent</artifactId><version>2.7.18</version></parent><dependencies><dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-webflux</artifactId></dependency></dependencies></project>",
    "src/main/kotlin/a/App.kt": "package a\n@SpringBootApplication\nclass App",
    "src/main/kotlin/a/web/C.kt": "package a.web\nimport javax.persistence.Entity\n@RestController\nclass C { fun x(): Mono<String> = TODO() }",
  });
  const r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.web, "WebFlux");
  assert.equal(r.versions.buildTool, "maven");
  assert.equal(r.gates.every((g) => !g.open), true);
  assert.equal(r.risks.some((x) => x.id === "javax-imports"), false);
  assert.equal(r.axes.find((a) => a.id === "http").recommend, "WebClient");
  assert.equal(r.axes.find((a) => a.id === "concurrency").recommend, "keep Reactor");
  assert.equal(r.commands.test, "mvn test");
  const r3 = detect(fixture({ "build.gradle.kts": 'plugins { id("org.springframework.boot") version "3.1.0" }\ndependencies { implementation("org.springframework.boot:spring-boot-starter-web")\n implementation("org.springframework.boot:spring-boot-starter-webflux") }', "src/main/kotlin/a/C.kt": "package a\nimport javax.servlet.Filter\n" }));
  assert.equal(r3.risks.some((x) => x.id === "javax-imports"), true);
  assert.equal(r3.web, "mixed (MVC + WebFlux)");
  assert.equal(r3.versions.bootFrom, "build.gradle.kts:1");
});

test("formatText edge cases: conflicts, closed gates, liquibase, no sha, bare mappings", () => {
  const dir = fixture({
    "build.gradle.kts": 'plugins { id("org.springframework.boot") version "3.1.0" }\ndependencies { implementation("org.springframework.boot:spring-boot-dependencies:3.0.1") }\njava { sourceCompatibility = JavaVersion.VERSION_17 }\n',
    ".java-version": "21\n",
    "src/main/kotlin/a/App.kt": "package a\n@SpringBootApplication\nclass App",
    "src/main/kotlin/a/C.kt": "package a\n@RestController\nclass C(val c: RestClient) {\n @RequestMapping\n fun r() {}\n}",
    "src/main/kotlin/a/E.kt": "package a\n@Entity\nclass E(@Id val id: UUID)",
    "src/main/kotlin/a/S.kt": "package a\n@Service\nobject S",
    "src/main/resources/db/changelog/master.yaml": "",
    "CODEBASE.md": "# CODEBASE.md\n> Last updated: 2026-12-01\n",
  });
  const r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.versions.bootConflict, true);
  assert.equal(r.axes.find((a) => a.id === "http").choices.find((c) => c.id === "restclient").available, false);
  assert.deepEqual(r.api.sample.map((e) => `${e.method} ${e.path}`), ["ANY /"]);
  assert.deepEqual(r.services.sample, []);
  assert.equal(r.codebase.file, "CODEBASE.md");
  assert.equal(r.codebase.changed, null);
  const text = formatText(r);
  assert.match(text, /several Boot versions declared/);
  assert.match(text, /needs Boot 3.2/);
  assert.match(text, /Java 21 \(/);
  assert.match(text, /E id UUID/);
  assert.match(text, /Migrations: liquibase, 1 files in src\/main\/resources\/db\/changelog/);
  const m = formatText(detect(fixture({ "pom.xml": "<project></project>", "src/main/kotlin/A.kt": "class A" })));
  assert.match(m, /Spring Boot \? \(not found\)/);
  assert.match(m, /Migrations: none recognized\n/);
});

test("unknown Boot version: corporate parent, ask instead of guessing, --boot override", () => {
  const files = {
    "pom.xml": "<project>\n<parent><groupId>com.corp</groupId><artifactId>corp-parent</artifactId><version>7.1.0</version></parent>\n<properties><kotlin.version>1.8.22</kotlin.version></properties>\n</project>",
    "src/main/kotlin/a/App.kt": "package a\n@SpringBootApplication\nclass App(val r: RestTemplate, val c: RestClient)",
  };
  const dir = fixture(files);
  const r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.versions.boot, "");
  assert.equal(r.versions.era, "unknown");
  assert.equal(r.versions.parent.artifact, "corp-parent");
  assert.equal(r.gates.every((g) => g.open === null), true);
  const http = r.axes.find((a) => a.id === "http");
  assert.match(http.recommend, /^ask/);
  assert.equal(http.choices.find((c) => c.id === "restclient").available, null);
  assert.equal(http.choices.find((c) => c.id === "resttemplate").legacy, false);
  assert.deepEqual(r.kotlinGates.map((g) => g.open), [false, false, false]);
  const text = formatText(r);
  assert.match(text, /Spring Boot version not found: parent POM `com\.corp:corp-parent:7\.1\.0`/);
  assert.match(text, /❔ RestClient/);
  assert.doesNotMatch(text, /needs Boot 3\.2/);
  const o = sink();
  assert.equal(main([dir, "--boot", "3.4.2", "--today", "2026-12-20"], o), 0);
  assert.match(o.text, /Spring Boot 3\.4\.2 \(--boot\) · Boot 3\.x \(jakarta\)/);
  assert.match(o.text, /RestTemplate: 1 \(legacy on this Boot line\)/);
  const nop = formatText(detect(fixture({ "build.gradle.kts": "plugins { }", "src/main/kotlin/A.kt": "class A" })));
  assert.match(nop, /Spring Boot version not found\. Ask/);
});

test("eras and gates opened since the decisions were written", () => {
  const dir = fixture({
    "build.gradle.kts": 'plugins { id("org.springframework.boot") version "4.0.1"\n kotlin("jvm") version "2.2.0" }\n',
    "src/main/kotlin/a/App.kt": "package a\n@SpringBootApplication\nclass App",
    "docs/conventions/stack-decisions.md": "# Stack decisions\nGenerated by /kiritor:kt-springboot-starto on 2026-01-01, Spring Boot 3.3.4, mode existing.\n",
  });
  const r = detect(dir, { today: "2026-12-20" });
  assert.equal(r.versions.era, "Boot 4.x (Spring Framework 7, Jackson 3)");
  assert.deepEqual(r.upgrade, { decidedBoot: "3.3.4", gatesOpenedSince: ["mockitobean", "structured-logging", "http-service-clients", "api-versioning", "jackson3", "jspecify"] });
  assert.deepEqual(r.kotlinGates.map((g) => g.open), [true, true, true]);
  assert.match(formatText(r), /Opened since the decisions were written for Boot 3\.3\.4: mockitobean/);
  const old = detect(fixture({ "pom.xml": "<project><parent><artifactId>spring-boot-starter-parent</artifactId><version>2.7.18</version></parent></project>", "docs/conventions/stack-decisions.md": "no version here" }));
  assert.equal(old.versions.era, "Boot 2.x or older (javax, no RestClient/ProblemDetail)");
  assert.deepEqual(old.upgrade, { decidedBoot: "", gatesOpenedSince: [] });
});

test("advise covers every axis branch", () => {
  const a = (id, boot, used = [], extra = {}) => advise(id, { boot, cmp, used, reactive: false, java: "17", ...extra });
  assert.match(a("http", "4.0").recommend, /HTTP service clients/);
  assert.match(a("http", "3.2", [], { reactive: true }).recommend, /WebClient \(reactive app\)/);
  assert.match(a("http", "3.1").recommend, /RestTemplate/);
  assert.match(a("http", "3.1", ["webclient"]).recommend, /WebClient/);
  assert.match(a("http", "").recommend, /ask: Spring Boot version unknown/);
  assert.equal(a("config", "").recommend.startsWith("@ConfigurationProperties"), true);
  assert.match(a("data", "3.1", ["jpa"]).recommend, /JdbcTemplate/);
  assert.equal(a("data", "3.1", ["jooq"]).recommend, "keep jooq");
  assert.match(a("data", "3.1").recommend, /ask/);
  assert.match(a("errors", "2.7").recommend, /error DTO/);
  assert.match(a("mapping", "3.3", ["mapstruct"]).recommend, /MapStruct/);
  assert.match(a("config", "3.3").recommend, /ConfigurationProperties/);
  assert.match(a("concurrency", "3.3", ["reactor", "coroutines"]).recommend, /coroutines on WebFlux/);
  assert.match(a("concurrency", "3.1").recommend, /blocking MVC \(no/);
  assert.equal(a("logging", "3.3", ["kotlinlogging"]).recommend, "kotlin-logging");
  assert.match(a("logging", "3.3").recommend, /pick one/);
  assert.equal(a("messaging", "3.3", ["kafka", "rabbit"]).recommend, "keep kafka + rabbit");
  assert.equal(a("messaging", "3.3").recommend, "none");
  assert.match(a("mocking", "3.3", ["mockito"]).recommend, /Mockito/);
  assert.match(a("mocking", "3.3").recommend, /MockK/);
  assert.equal(a("springmocks", "3.3", ["mockkbean"]).recommend, "@MockkBean");
  assert.equal(a("springmocks", "3.4").recommend, "@MockitoBean");
  assert.match(a("testdb", "3.0").recommend, /DynamicPropertySource/);
  assert.equal(a("testframework", "3.3", ["kotest"]).recommend, "Kotest");
  assert.equal(a("testframework", "3.3").recommend, "JUnit 5");
  assert.deepEqual(a("nope", "3.3"), { recommend: "", why: "" });
  assert.ok(AXES.length >= 12 && GATES.length >= 10 && RISKS.length >= 6);
});

test("main: usage, not a directory, no build file, new project, json, max", () => {
  const s = () => sink();
  let o = s();
  assert.equal(main([], o), 2);
  assert.match(o.text, /Usage/);
  o = s();
  assert.equal(main([path.join(os.tmpdir(), "nope-kt-starto")], o), 2);
  assert.match(o.text, /Not a directory/);
  o = s();
  assert.equal(main([fixture({ "src/main/kotlin/A.kt": "class A" })], o), 2);
  assert.match(o.text, /No build.gradle/);
  o = s();
  assert.equal(main([fixture({ "README.md": "x" })], o), 0);
  assert.match(o.text, /Mode: new/);
  const dir = fixture(BASE);
  o = s();
  assert.equal(main([dir, "--json", "--max", "1", "--today", "2026-12-20"], o), 0);
  const r = JSON.parse(o.text);
  assert.equal(r.axes.find((a) => a.id === "http").choices.find((c) => c.id === "resttemplate").files.length, 1);
  assert.equal(main([dir, "--max", "x"], s()), 0);
  const cli = execFileSync("node", [SCRIPT, dir], { encoding: "utf8" });
  assert.match(cli, /kt-springboot-starto scan/);
});

test("shared scripts are identical to nocode-kt-upgrade-plan", () => {
  for (const f of ["kt-upgrade.mjs", "kt-rules.mjs", "versions.mjs"]) assert.equal(fs.readFileSync(path.join(DIR, f), "utf8"), fs.readFileSync(path.join(SKILLS, "nocode-kt-upgrade-plan/scripts", f), "utf8"), f);
});
