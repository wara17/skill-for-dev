// Tests for kiritor/skills/nocode-kt-upgrade-plan/scripts (kt-upgrade.mjs, kt-rules.mjs, versions.mjs)
// Run: node --test tests/kiritor/kt-upgrade.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const DIR = path.join(SKILLS, "nocode-kt-upgrade-plan/scripts");
const m = await import(path.join(DIR, "kt-upgrade.mjs"));
const R = await import(path.join(DIR, "kt-rules.mjs"));
const V = await import(path.join(DIR, "versions.mjs"));

const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};
function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ku-"));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return dir;
}

const GRADLE = {
  "build.gradle.kts": `plugins {
    id("org.springframework.boot") version "2.6.4"
    kotlin("jvm") version "1.6.21"
}
val springdocVersion = "1.6.14"
extra["kotestVersion"] = "5.5.0"
java { sourceCompatibility = JavaVersion.VERSION_11 }
dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springdoc:springdoc-openapi-ui:$springdocVersion")
    implementation("io.springfox:springfox-boot-starter:3.0.0")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin:2.13.1")
    implementation("org.flywaydb:flyway-core")
    runtimeOnly("org.postgresql:postgresql")
    testImplementation("com.ninja-squad:springmockk:3.1.1")
    testImplementation("io.kotest:kotest-runner-junit5:\${property("kotestVersion")}")
    implementation(platform("org.springframework.cloud:spring-cloud-dependencies:2021.0.1"))
    kapt("org.mapstruct:mapstruct-processor:1.5.5.Final")
}
tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile> { kotlinOptions { jvmTarget = "11" } }
`,
  "gradle.properties": "kotestVersion=5.5.0\n",
  "gradle/wrapper/gradle-wrapper.properties": "distributionUrl=https\\://services.gradle.org/distributions/gradle-7.4-bin.zip\n",
  ".sdkmanrc": "java=11.0.20-tem\n",
  "Dockerfile": "FROM eclipse-temurin:17-jre\n",
  "src/main/resources/application.yml": "spring:\n  redis:\n    host: localhost\n  jpa:\n    properties:\n      hibernate:\n        dialect: org.hibernate.dialect.PostgreSQL10Dialect\n# comment\nmanagement.metrics.export.prometheus.enabled: true\n",
  "src/main/resources/application-prod.properties": "server.max-http-header-size=16KB\nspring.datasource.initialization-mode=always\n",
  "src/main/resources/META-INF/spring.factories": "org.springframework.boot.autoconfigure.EnableAutoConfiguration=com.acme.AutoConf\n",
  "src/main/kotlin/com/acme/Sec.kt": `package com.acme
import javax.persistence.Entity
import javax.sql.DataSource
class Sec : WebSecurityConfigurerAdapter() {
  override fun configure(http: HttpSecurity) { http.csrf().disable().authorizeRequests().antMatchers("/a").permitAll() }
}
@GetMapping("/orders/")
fun list() = 1
`,
  "src/test/kotlin/com/acme/SecTest.kt": "package com.acme\nimport org.springframework.boot.test.mock.mockito.MockBean\nclass SecTest { @MockBean lateinit var s: Sec }\n",
  "build/generated/Ignored.kt": "import javax.persistence.Id\n",
};

test("inventory: Gradle Kotlin DSL, variables, wrapper, Java sources", () => {
  const inv = m.inventory(fixture(GRADLE));
  assert.equal(inv.buildTool, "gradle");
  assert.equal(inv.boot[0].version, "2.6.4");
  assert.equal(inv.boot[0].file, "build.gradle.kts:2");
  assert.equal(inv.kotlin[0].version, "1.6.21");
  assert.deepEqual(inv.java.map((j) => j.version).sort(), ["11", "11", "11", "17"]);
  assert.equal(inv.gradle[0].version, "7.4");
  assert.equal(inv.cloud[0].version, "2021.0.1");
  assert.equal(inv.deps.find((d) => d.artifact === "springdoc-openapi-ui").version, "1.6.14");
  assert.equal(inv.deps.find((d) => d.artifact === "spring-boot-starter-web").version, "");
  assert.ok(!inv.files.some((f) => f.rel.startsWith("build/")));
});

test("analyze Gradle 2.6 → 4.0: steps, requirements, libraries, pinned, code hits", () => {
  const dir = fixture(GRADLE);
  const r = m.analyze(dir, { boot: "4.0" });
  assert.deepEqual(r.steps, ["2.7", "3.0", "3.5", "4.0"]);
  assert.equal(r.kotlinTo, "2.2");
  const req = Object.fromEntries(r.requirements.rows.map((x) => [x.what, x]));
  assert.equal(req.Java.ok, false);
  assert.match(req.Java.note, /align/);
  assert.equal(req.Kotlin.ok, false);
  assert.equal(req.Gradle.need, "8.14");
  assert.equal(req["Spring Cloud"].ok, false);
  const ids = r.libs.rules.map((x) => x.id);
  for (const id of ["lib-springfox", "lib-springdoc", "lib-jackson-kotlin", "lib-flyway-db", "lib-springmockk", "lib-cloud-bom", "lib-starter-web"]) assert.ok(ids.includes(id), id);
  assert.deepEqual(r.libs.pinned.map((d) => d.artifact), ["jackson-module-kotlin"]);
  const code = Object.fromEntries(r.code.map((c) => [c.id, c]));
  for (const id of ["b3-jakarta", "b3-wsca", "b3-matchers", "b3-redis-keys", "b3-metrics-export", "b3-header-size", "b3-hibernate-dialect", "b3-trailing-slash", "b27-autoconfig-file", "b4-mockbean-removed", "kt2-kotlin-options", "kt2-k2", "b3-authorize-requests", "b31-kotlin-security-dsl"]) assert.ok(code[id], id);
  assert.equal(code["b3-jakarta"].total, 1, "javax.sql is JDK, build/ is ignored");
  assert.equal(code["b3-redis-keys"].hits[0].line, 3);
  assert.ok(code["b4-mockbean-removed"].hits[0].test);
  assert.ok(!code["b25-sql-init"], "2.5 rule does not apply from 2.6");
  assert.equal(r.code[0].kind, "removed");
  assert.equal(r.code.at(-1).kind, "deprecated");
  const txt = m.formatText(dir, r);
  assert.match(txt, /Steps: 2\.6 → 2\.7 → 3\.0 → 3\.5 → 4\.0/);
  assert.match(txt, /❌ Java: current 11, needs ≥ 17/);
  assert.match(txt, /OpenRewrite `org\.openrewrite\.java\.spring\.boot3\.UpgradeSpringBoot_3_0`/);
  assert.match(txt, /OpenRewrite support for Kotlin/);
  assert.match(txt, /Newer lines may exist/);
  assert.match(txt, /🔴 \[Boot 3\.0\]/);
  assert.match(txt, /\(test\)/);
});

test("analyze: older start picks up 2.5 rules; capped hits print '+N more'", () => {
  const many = Array.from({ length: 10 }, (_, i) => `import javax.persistence.A${i}`).join("\n");
  const dir = fixture({ ...GRADLE, "build.gradle.kts": GRADLE["build.gradle.kts"].replace("2.6.4", "2.4.13"), "src/main/kotlin/com/acme/Many.kt": many + "\n" });
  const r = m.analyze(dir, { boot: "3.0" });
  assert.deepEqual(r.steps, ["2.7", "3.0"]);
  assert.ok(r.code.some((c) => c.id === "b25-sql-init"));
  assert.ok(r.code.some((c) => c.id === "b26-circular") === false);
  assert.match(m.formatText(dir, r), /\+\d+ more/);
});

test("planSteps", () => {
  assert.deepEqual(m.planSteps("3.1", "3.4"), ["3.4"]);
  assert.deepEqual(m.planSteps("3.2", "4.0"), ["3.5", "4.0"]);
  assert.deepEqual(m.planSteps("2.7", "3.5"), ["3.0", "3.5"]);
  assert.deepEqual(m.planSteps("3.5", "4.2"), ["4.2"]);
});

test("inventory: version catalog (toml) and Groovy DSL", () => {
  const dir = fixture({
    "settings.gradle": "rootProject.name = 'x'\n",
    "gradle/libs.versions.toml": `[versions]
spring-boot = "3.1.5"
kotlin = "1.9.10"
springdoc = "2.2.0"
[libraries]
springdoc = { module = "org.springdoc:springdoc-openapi-starter-webmvc-ui", version.ref = "springdoc" }
jasypt = { group = "com.github.ulisesbocchio", name = "jasypt-spring-boot-starter", version = "3.0.4" }
qdsl = "com.querydsl:querydsl-jpa:5.0.0"
cloud-bom = { module = "org.springframework.cloud:spring-cloud-dependencies", version = "2022.0.4" }
boot-bom = { module = "org.springframework.boot:spring-boot-dependencies", version.ref = "spring-boot" }
weird = { foo = "bar" }
[plugins]
spring-boot = { id = "org.springframework.boot", version.ref = "spring-boot" }
kotlin-jvm = { id = "org.jetbrains.kotlin.jvm", version.ref = "kotlin" }
other = { id = "x.y", version = "1" }
`,
    "build.gradle": `plugins { alias(libs.plugins.spring.boot) }
ext { mockitoVersion = '4.0.0' }
ext.lombokVersion = '1.18.30'
set('jjwt', '0.11.5')
java { toolchain { languageVersion = JavaLanguageVersion.of(17) } }
dependencies {
  testImplementation "org.mockito:mockito-inline:\${mockitoVersion}"
  implementation 'junit:junit:4.13.2'
  implementation 'org.apache.httpcomponents:httpclient:4.5.14'
}
`,
    ".tool-versions": "java temurin-17.0.9\n",
    ".java-version": "17\n",
  });
  const inv = m.inventory(dir);
  assert.deepEqual(inv.boot.map((b) => b.version), ["3.1.5", "3.1.5"]);
  assert.equal(inv.kotlin[0].version, "1.9.10");
  assert.equal(inv.cloud[0].version, "2022.0.4");
  assert.equal(inv.deps.find((d) => d.artifact === "mockito-inline").version, "4.0.0");
  assert.equal(inv.deps.find((d) => d.artifact === "jasypt-spring-boot-starter").version, "3.0.4");
  assert.equal(inv.deps.find((d) => d.artifact === "querydsl-jpa").version, "5.0.0");
  assert.equal(inv.vars.lombokVersion, "1.18.30");
  assert.equal(inv.vars.jjwt, "0.11.5");
  assert.ok(inv.java.every((j) => j.version === "17"));
  const r = m.analyze(dir, { boot: "3.3", kotlin: "2.0.0" });
  const ids = r.libs.rules.map((x) => x.id);
  assert.ok(ids.includes("lib-mockito-inline"));
  assert.ok(ids.includes("lib-junit4"));
  assert.ok(ids.includes("lib-httpclient4"));
  assert.ok(ids.includes("lib-springdoc"), "springdoc 2.2 < 2.6 for Boot 3.3");
  assert.ok(ids.includes("lib-cloud-bom"));
  assert.ok(ids.includes("lib-jasypt"), "3.0.4 is below 3.0.5 even when already on Boot 3");
  assert.equal(r.kotlinTo, "2.0.0");
  const txt = m.formatText(dir, r);
  assert.match(txt, /Gradle: not found/);
  assert.match(txt, /Versions pinned over the Boot BOM \(\d+\)/);
});

test("inventory + analyze: Maven pom with parent, properties, BOM import, wrapper", () => {
  const dir = fixture({
    "pom.xml": `<project>
  <parent><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId><version>2.7.18</version></parent>
  <properties>
    <java.version>11</java.version>
    <kotlin.version>1.8.22</kotlin.version>
    <spring-cloud.version>2021.0.8</spring-cloud.version>
    <jasypt.version>3.0.3</jasypt.version>
  </properties>
  <dependencies>
    <dependency><groupId>com.github.ulisesbocchio</groupId><artifactId>jasypt-spring-boot-starter</artifactId><version>\${jasypt.version}</version></dependency>
    <dependency><groupId>org.springframework.security.oauth</groupId><artifactId>spring-security-oauth2</artifactId><version>2.5.2.RELEASE</version></dependency>
    <dependency><groupId>com.vladmihalcea</groupId><artifactId>hibernate-types-52</artifactId><version>2.21.1</version></dependency>
    <dependency><groupId>com.querydsl</groupId><artifactId>querydsl-jpa</artifactId></dependency>
    <dependency><groupId>javax.servlet</groupId><artifactId>javax.servlet-api</artifactId><scope>provided</scope></dependency>
    <dependency><groupId>net.logstash.logback</groupId><artifactId>logstash-logback-encoder</artifactId><version>7.2</version></dependency>
    <dependency><groupId>de.codecentric</groupId><artifactId>spring-boot-admin-starter-client</artifactId><version>2.7.10</version></dependency>
    <dependency><groupId>io.kotest.extensions</groupId><artifactId>kotest-extensions-spring</artifactId><version>1.1.1</version></dependency>
    <dependency><groupId>org.springframework.cloud</groupId><artifactId>spring-cloud-starter-sleuth</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-undertow</artifactId></dependency>
  </dependencies>
  <dependencyManagement><dependencies>
    <dependency><groupId>org.springframework.cloud</groupId><artifactId>spring-cloud-dependencies</artifactId><version>\${spring-cloud.version}</version><type>pom</type><scope>import</scope></dependency>
  </dependencies></dependencyManagement>
</project>
`,
    ".mvn/wrapper/maven-wrapper.properties": "distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.8.1/apache-maven-3.8.1-bin.zip\n",
    "src/main/java/com/acme/A.java": "package com.acme;\nimport org.springframework.boot.web.server.LocalServerPort;\nimport org.springframework.boot.context.properties.ConstructorBinding;\nimport org.apache.http.impl.client.HttpClients;\nimport org.springframework.cloud.sleuth.Tracer;\n@EnableGlobalMethodSecurity(prePostEnabled = true)\nclass A { @Type(type = \"json\") String j; int s = r.getRawStatusCode(); }\n",
    "src/main/resources/application.yml": "spring:\n  sleuth:\n    sampler: 1\n  data:\n    cassandra:\n      keyspace: x\n  jpa:\n    hibernate:\n      use-new-id-generator-mappings: false\n  mvc:\n    pathmatch:\n      matching-strategy: ant_path_matcher\n  main:\n    allow-circular-references: true\n",
  });
  const inv = m.inventory(dir);
  assert.equal(inv.buildTool, "maven");
  assert.equal(inv.boot[0].version, "2.7.18");
  assert.equal(inv.boot[0].how, "parent");
  assert.equal(inv.kotlin[0].version, "1.8.22");
  assert.equal(inv.java[0].version, "11");
  assert.equal(inv.maven[0].version, "3.8.1");
  assert.equal(inv.cloud[0].version, "2021.0.8");
  const r = m.analyze(dir, { boot: "4.0", java: "21" });
  const ids = r.libs.rules.map((x) => x.id);
  for (const id of ["lib-jasypt", "lib-oauth-legacy", "lib-hibernate-types", "lib-querydsl", "lib-javax", "lib-logstash", "lib-boot-admin", "lib-kotest-spring", "lib-sleuth", "lib-undertow", "lib-cloud-bom"]) assert.ok(ids.includes(id), id);
  const code = r.code.map((c) => c.id);
  for (const id of ["b3-local-server-port", "b3-constructor-binding", "b3-httpclient4", "b3-sleuth-code", "b3-global-method", "b3-hibernate-type", "b3-status-code", "b3-sleuth-keys", "b3-cassandra-keys", "b3-id-generator", "b3-path-matcher"]) assert.ok(code.includes(id), id);
  const req = Object.fromEntries(r.requirements.rows.map((x) => [x.what, x]));
  assert.equal(req.Java.target, "21");
  assert.equal(req.Maven.ok, true);
  assert.ok(!req.Gradle);
  assert.ok(!r.usesKotlin);
  assert.doesNotMatch(m.formatText(dir, r), /OpenRewrite support for Kotlin/);
});

test("analyze: Boot 3.2 → 3.5 hits only the 3.x rules; beyond-table target; 2.5 → 2.6 rule", () => {
  const dir = fixture({
    "build.gradle.kts": 'plugins { id("org.springframework.boot") version "3.2.1" }\ndependencies { implementation("org.flywaydb:flyway-core") }\n',
    "src/main/resources/application.properties": "spring.threads.virtual.enabled=true\n",
    "src/main/kotlin/A.kt": "class A { @MockBean lateinit var x: X\n fun f() = http.and()\n}\nfun g(){ x.cors().and() }\n",
  });
  const r = m.analyze(dir, { boot: "3.5" });
  assert.deepEqual(r.code.map((c) => c.id).sort(), ["b34-mockbean"]);
  assert.match(r.libs.rules.find((x) => x.id === "lib-flyway-db").message, /add the one for your database/);
  const b = m.analyze(dir, { boot: "4.3" });
  assert.equal(b.beyond, true);
  assert.match(m.formatText(dir, b), /newer than this skill's table/);
  assert.equal(R.lookupBoot("4.3").kotlin, "2.2");
  assert.equal(R.lookupBoot("1.5"), null);
  const old = fixture({ "build.gradle.kts": 'plugins { id("org.springframework.boot") version "2.5.0" }\n', "src/main/resources/application.properties": "spring.main.allow-circular-references=true\n", "src/main/kotlin/A.kt": "class A { fun f() = http.csrf().and() }\n" });
  const o = m.analyze(old, { boot: "3.1" });
  assert.ok(o.code.some((c) => c.id === "b26-circular"));
  assert.ok(o.code.some((c) => c.id === "b31-and-chain"));
});

test("LIB_RULES branches", () => {
  const rule = (id) => R.LIB_RULES.find((r) => r.id === id);
  const ctx = (o) => ({ from: "2.7", to: "3.0", version: "", group: "g", artifact: "a", cmp: V.cmp, has: () => false, ...o });
  assert.equal(rule("lib-springfox").check(ctx({ to: "2.7" })), null);
  assert.equal(rule("lib-springdoc").check(ctx({ to: "3.4", version: "2.7.0", artifact: "springdoc-openapi-starter-webmvc-ui" })), null);
  assert.match(rule("lib-springdoc").check(ctx({ to: "4.0", version: "2.8.0", artifact: "springdoc-openapi-starter-webmvc-ui" })), /3\.x/);
  assert.match(rule("lib-springdoc").check(ctx({ to: "3.0", version: "1.7.0", artifact: "springdoc-openapi-ui" })), /^Boot 3 needs springdoc-openapi 2\.x with/);
  assert.equal(rule("lib-springdoc").check(ctx({ to: "9.9", version: "", artifact: "x" })), null);
  assert.equal(rule("lib-sleuth").check(ctx({ to: "2.7" })), null);
  assert.equal(rule("lib-cloud-bom").check(ctx({ to: "3.0", version: "2022.0.4" })), null);
  assert.equal(rule("lib-javax").check(ctx({ to: "2.7" })), null);
  assert.equal(rule("lib-hibernate-types").check(ctx({ to: "2.7" })), null);
  assert.equal(rule("lib-querydsl").check(ctx({ from: "3.0", to: "3.2" })), null);
  assert.equal(rule("lib-httpclient4").check(ctx({ to: "2.7" })), null);
  assert.equal(rule("lib-springmockk").check(ctx({ to: "3.0", version: "4.0.2" })), null);
  assert.match(rule("lib-springmockk").check(ctx({ to: "4.0", version: "4.0.2" })), /Framework 7/);
  assert.equal(rule("lib-jasypt").check(ctx({ to: "2.7" })), null);
  assert.equal(rule("lib-flyway-db").check(ctx({ from: "3.3", to: "3.5" })), null);
  assert.equal(rule("lib-mockito-inline").check(ctx({ to: "3.0" })), null);
  assert.equal(rule("lib-junit4").check(ctx({ to: "2.3" })), null);
  assert.equal(rule("lib-undertow").check(ctx({ to: "3.5" })), null);
  assert.equal(rule("lib-starter-web").check(ctx({ to: "3.5" })), null);
  assert.equal(rule("lib-jackson-kotlin").check(ctx({ to: "3.5" })), null);
  assert.equal(rule("lib-boot-admin").check(ctx({ to: "3.0", version: "3.0.4" })), null);
  assert.equal(rule("lib-boot-admin").check(ctx({ to: "3.0", version: "" })), null);
  assert.equal(rule("lib-logstash").check(ctx({ to: "2.7" })), null);
  assert.equal(rule("lib-kotest-spring").check(ctx({ to: "2.7" })), null);
  assert.match(rule("lib-oauth-legacy").check(ctx({})), /EOL/);
});

test("yamlLines: nested keys, lists, comments", () => {
  const y = m.yamlLines("a:\n  b:\n    c: 1\n  d: 2\n# x: 1\nlist:\n  - name: n\n");
  assert.deepEqual(y.map((x) => x.text), ["a:", "a.b:", "a.b.c: 1", "a.d: 2", "# x: 1", "list:", "list.name: n", ""]);
  assert.equal(m.fileKind("src/main/resources/application-dev.yaml"), "config");
  assert.equal(m.fileKind("README.md"), "");
});

test("online: latest Boot and dependency releases from Maven Central (fake fetch), --lib focus", () => {
  const dir = fixture(GRADLE);
  const calls = [];
  const fetch = (url) => {
    calls.push(url);
    if (url.includes("org/springframework/boot/spring-boot/")) return "<versions><version>3.5.0</version><version>4.1.0-RC1</version><version>4.0.2</version></versions>";
    if (url.includes("springmockk")) return "<version>3.1.1</version><version>4.0.2</version><version>5.0.1</version>";
    if (url.includes("springfox")) return "<version>3.0.0</version>";
    return null;
  };
  const r = m.analyze(dir, { online: true, lib: "springdoc" }, fetch);
  assert.equal(r.latestBoot, "4.0.2");
  assert.equal(r.to, "4.0");
  assert.equal(r.latest.find((x) => x.dep.endsWith("springmockk")).latest, "5.0.1");
  assert.equal(r.latest.find((x) => x.dep.endsWith("springdoc-openapi-ui")).latest, null);
  assert.equal(r.focus.declared.length, 1);
  const txt = m.formatText(dir, r);
  assert.match(txt, /latest release on Maven Central: 4\.0\.2/);
  assert.match(txt, /springmockk: 3\.1\.1 → 5\.0\.1 {2}\(major\)/);
  assert.match(txt, /springfox-boot-starter: 3\.0\.0 → 3\.0\.0 {2}\(up to date\)/);
  assert.match(txt, /## Library: springdoc/);
  assert.ok(calls.every((u) => u.startsWith("https://repo1.maven.org/maven2/")));
  const lib = m.analyze(dir, { lib: "nothing-like-this" });
  assert.match(m.formatText(dir, lib), /declared: not declared/);
  assert.equal(m.latestRelease("a", "b", () => null), null);
  assert.equal(m.analyze(dir, { online: true, lib: "springfox" }, fetch).focus.latest, "3.0.0");
});

test("versions: parse, cmp, line, satisfies", () => {
  assert.equal(V.parse("2.7.18.RELEASE").pre, "");
  assert.equal(V.parse("6.4.4.Final").pre, "");
  assert.equal(V.parse("15.0.0-rc.1").pre, "rc.1");
  assert.equal(V.parse("nope"), null);
  assert.equal(V.cmp("15.0.0-rc.1", "15.0.0"), -1);
  assert.equal(V.cmp("15.0.0", "15.0.0-rc.1"), 1);
  assert.equal(V.cmp("1.0.0-a", "1.0.0-b"), -1);
  assert.equal(V.cmp("1.0.0-b", "1.0.0-a"), 1);
  assert.equal(V.cmp("1.0.0-a", "1.0.0-a"), 0);
  assert.equal(V.cmp("x", "1"), 0);
  assert.equal(V.cmp("2022.0.4", "2023.0.0"), -1);
  assert.equal(V.cmp("3.10.0", "3.2.0"), 1);
  assert.equal(V.line("3.2.5"), "3.2");
  assert.equal(V.line("15.1.0", true), "15");
  assert.equal(V.line("nope"), "");
  const yes = [["18.2.0", "^18"], ["19.0.0", "^18 || ^19"], ["15.1.0", ">=13.4 <16"], ["0.2.5", "^0.2.3"], ["0.0.3", "^0.0.3"], ["1.2.9", "~1.2.3"], ["1.9.0", "~1"], ["2.4.9", "1.0.0 - 2.4"], ["2.0.0", "1.0.0 - 2.0.0"], ["18.17.0", ">= 18.17.0"], ["4.1.0", "4.x"], ["3.0.0", "3"], ["3.0.5", "3.0"], ["1.2.3", "=1.2.3"], ["1.0.0", "*"], ["1.0.0", ""], ["5.0.0", "latest"], ["2.0.0", ">1.0.0"], ["1.0.0", "<=1.0.0"], ["1.0.0", "<2"], ["1.0.0", "junk || ^1"], ["0.1.5", "^0.1"], ["1.0.0", " || x"]];
  for (const [v, r] of yes) assert.equal(V.satisfies(v, r), true, `${v} ${r}`);
  const no = [["16.0.0", ">=13.4 <16"], ["0.3.0", "^0.2.3"], ["0.0.4", "^0.0.3"], ["1.3.0", "~1.2"], ["2.5.0", "1.0.0 - 2.4"], ["3.1.0", "3.0"], ["19.0.0-rc.1", "^19"], ["nope", "^1"], ["1.2.4", "1.2.3"]];
  for (const [v, r] of no) assert.equal(V.satisfies(v, r), false, `${v} ${r}`);
  assert.equal(V.fetchText("http://127.0.0.1:9/none", 2), null);
});

test("main: usage and errors, json, CLI", () => {
  const s1 = sink();
  assert.equal(m.main([], s1), 2);
  assert.match(s1.text, /Usage/);
  const s2 = sink();
  assert.equal(m.main(["/nope/nope"], s2), 2);
  assert.match(s2.text, /Not a directory/);
  const dir = fixture(GRADLE);
  const s3 = sink();
  assert.equal(m.main([dir, "--boot", "abc"], s3), 2);
  assert.match(s3.text, /Not a version/);
  const empty = fixture({ "README.md": "x" });
  const s4 = sink();
  assert.equal(m.main([empty], s4), 2);
  assert.match(s4.text, /No build\.gradle/);
  const s5 = sink();
  assert.equal(m.main([dir, "--boot", "3.5", "--json"], s5), 0);
  assert.equal(JSON.parse(s5.text).to, "3.5");
  const s6 = sink();
  assert.equal(m.main([dir, "--boot", "3.0", "--java", "17", "--kotlin", "1.9.0", "--lib", "springfox", "--online"], s6, () => null), 0);
  assert.match(s6.text, /# Upgrade plan \(Spring Boot\)/);
  const out = execFileSync(process.execPath, [path.join(DIR, "kt-upgrade.mjs"), dir, "--boot", "3.0"], { encoding: "utf8" });
  assert.match(out, /WebSecurityConfigurerAdapter/);
});

test("inventory: Boot in settings.gradle pluginManagement; corporate parent POM reported when Boot is unknown", () => {
  const g = fixture({ "settings.gradle.kts": 'pluginManagement { plugins { id("org.springframework.boot") version "3.3.2" } }\n', "build.gradle.kts": 'plugins { id("org.springframework.boot") }\n' });
  assert.deepEqual(m.inventory(g).boot, [{ version: "3.3.2", file: "settings.gradle.kts:1", how: "pluginManagement" }]);
  const p = fixture({ "pom.xml": "<project>\n<parent><groupId>com.corp</groupId><artifactId>corp-parent</artifactId><version>7.1.0</version></parent>\n</project>", "sub/pom.xml": "<project><parent><artifactId>x</artifactId></parent></project>" });
  const r = m.analyze(p, { boot: "3.5" });
  assert.deepEqual(r.parent, { group: "com.corp", artifact: "corp-parent", version: "7.1.0", file: "pom.xml:2" });
  assert.match(m.formatText(p, r), /parent POM `com\.corp:corp-parent:7\.1\.0`/);
  const q = fixture({ "pom.xml": "<project><parent><relativePath/></parent></project>" });
  assert.deepEqual(m.inventory(q).parent, { group: "", artifact: "", version: "", file: "pom.xml:1" });
});

test("shared versions.mjs is identical in both upgrade skills", () => {
  assert.equal(fs.readFileSync(path.join(DIR, "versions.mjs"), "utf8"), fs.readFileSync(path.join(SKILLS, "nocode-next-upgrade-plan/scripts/versions.mjs"), "utf8"));
});

test("every rule id has a section in the reference guide", () => {
  const ref = fs.readFileSync(path.join(SKILLS, "nocode-kt-upgrade-plan/references/spring-boot-upgrade.md"), "utf8");
  for (const r of [...R.LIB_RULES, ...R.CODE_RULES]) assert.match(ref, new RegExp(`\\b${r.id}\\b`), r.id);
});
