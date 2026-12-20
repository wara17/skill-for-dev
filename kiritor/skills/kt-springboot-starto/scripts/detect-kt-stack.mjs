#!/usr/bin/env node
// Read-only scan of a Kotlin + Spring Boot repo for kt-springboot-starto.
// Usage: node detect-kt-stack.mjs <repo> [--json] [--max <n>] [--boot <version>] [--today YYYY-MM-DD]
// --boot overrides the detected Spring Boot version (use it when the version comes from a corporate parent POM).
// Prints: versions (Boot / Kotlin / Java / build tool, with the file each comes from) and the version gates they open;
// architecture style (layered / package-by-feature / hexagonal) with top packages and layer violations; usage counts
// per convention axis (HTTP client, data access, errors, mapping, config, concurrency, logging, messaging, tests) with
// files and the default advice for that Boot line; risks; endpoints, entities, migrations, config profiles and key
// groups (never values); commands (test, lint) from build files and CI; git facts for the CODEBASE.md header and
// existing AI files, including how stale docs/codebase/CODEBASE.md is and which sections changed since its commit.
// Never edits, installs or builds anything.
// Also importable: detect, architecture, endpoints, entities, codebaseStatus, formatText, main.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { walk, inventory } from "./kt-upgrade.mjs";
import { cmp, line } from "./versions.mjs";
import { AXES, RISKS, GATES, KOTLIN_GATES, era, advise } from "./starto-rules.mjs";

const uniq = (a) => [...new Set(a)];
const isCode = (r) => /\.(kt|java)$/.test(r);
export const isTest = (r) => /(^|\/)src\/(test|integrationTest|it|testFixtures)\//.test(r) || /(Test|Tests|IT|Spec)\.(kt|java)$/.test(r);
const pkgOf = (text) => (/^\s*package\s+([\w.]+)/m.exec(text) || [])[1] || "";
const first = (list) => (list.length ? list[0].version : "");

export function git(root, args) {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

const LAYER = { controller: "controller", controllers: "controller", web: "controller", rest: "controller", api: "controller", resource: "controller", service: "service", services: "service", usecase: "service", repository: "repository", repositories: "repository", repo: "repository", persistence: "repository", dao: "repository", entity: "entity", entities: "entity", model: "model", models: "model", domain: "domain", dto: "dto", dtos: "dto", config: "config", configuration: "config", client: "client", clients: "client", mapper: "mapper", exception: "exception", exceptions: "exception", util: "util", utils: "util", common: "util", shared: "util" };
const HEX = new Set(["adapter", "adapters", "port", "ports", "application", "infrastructure", "infra", "usecases", "core", "inbound", "outbound"]);

// Architecture: votes per top package under the root package.
export function architecture(code, rootPkg) {
  const tops = {};
  for (const f of code) {
    if (!rootPkg || !(f.pkg === rootPkg || f.pkg.startsWith(rootPkg + "."))) continue;
    const rest = f.pkg.slice(rootPkg.length + 1).split(".").filter(Boolean);
    const top = rest[0] || "(root)";
    const t = (tops[top] ||= { name: top, files: 0, subs: new Set() });
    t.files++;
    if (rest[1]) t.subs.add(rest[1]);
  }
  const votes = { layered: 0, feature: 0, hexagonal: 0 };
  for (const t of Object.values(tops)) {
    if (t.name === "(root)" || t.name === "domain") continue;
    if (HEX.has(t.name)) votes.hexagonal += t.files;
    else if (LAYER[t.name]) votes.layered += t.files;
    else if ([...t.subs].some((s) => LAYER[s] || HEX.has(s))) votes.feature += t.files;
  }
  const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  const total = ranked.reduce((s, [, n]) => s + n, 0);
  let style = "unknown";
  if (total) style = ranked[1][1] >= ranked[0][1] * 0.5 ? `mixed (${ranked[0][0]} + ${ranked[1][0]})` : ranked[0][0];
  const topPackages = Object.values(tops).sort((a, b) => b.files - a.files).map((t) => ({ name: t.name, files: t.files, subs: [...t.subs].sort() }));
  return { style, votes, topPackages };
}

// Layer violations: controllers importing repositories, domain importing adapters/infrastructure/web.
export function violations(code, rootPkg) {
  const out = [];
  const seg = (p) => p.slice(rootPkg.length + 1).split(".");
  for (const f of code) {
    if (!rootPkg || !f.pkg.startsWith(rootPkg + ".")) continue;
    const mine = seg(f.pkg);
    const imports = [...f.text.matchAll(/^import\s+([\w.]+)/gm)].map((m) => m[1]).filter((i) => i.startsWith(rootPkg + "."));
    for (const imp of imports) {
      const theirs = seg(imp);
      if (mine.some((s) => LAYER[s] === "controller") && theirs.some((s) => LAYER[s] === "repository")) out.push({ file: f.rel, rule: "controller imports repository (skip service)", target: imp });
      if (mine.includes("domain") && theirs.some((s) => ["adapter", "adapters", "infrastructure", "infra", "web", "controller", "persistence"].includes(s))) out.push({ file: f.rel, rule: "domain imports an outer layer", target: imp });
    }
  }
  return out;
}

const strings = (s) => [...(s || "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
const join = (a, b) => ("/" + [a, b].filter(Boolean).join("/")).replace(/\/+/g, "/").replace(/(.)\/$/, "$1");

export function endpoints(f) {
  const out = [];
  const cls = /@RequestMapping\s*\(([^)]*)\)\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*(?:(?:public|internal|open|abstract|final)\s+)*(?:class|interface)/m.exec(f.text);
  const prefixes = cls ? strings(cls[1].replace(/(produces|consumes)\s*=\s*(\[[^\]]*\]|"[^"]*")/g, "")) : [];
  const classLine = cls ? f.text.slice(0, cls.index).split("\n").length : -1;
  f.text.split("\n").forEach((ln, i) => {
    const m = /@(Get|Post|Put|Delete|Patch|Request)Mapping\b(\s*\(([^)]*)\))?/.exec(ln);
    if (!m || i + 1 === classLine) return;
    let verb = m[1].toUpperCase();
    if (verb === "REQUEST") verb = (/RequestMethod\.(\w+)/.exec(m[3] || "") || [, "ANY"])[1];
    const subs = strings((m[3] || "").replace(/(produces|consumes|headers|params)\s*=\s*(\[[^\]]*\]|"[^"]*")/g, ""));
    for (const p of prefixes.length ? prefixes : [""]) for (const s of subs.length ? subs : [""]) out.push({ method: verb, path: join(p, s), file: `${f.rel}:${i + 1}` });
  });
  return out;
}

export function entities(f) {
  if (!/@Entity\b/.test(f.text)) return [];
  const name = (/@Entity\b[\s\S]*?class\s+(\w+)/.exec(f.text) || [])[1] || path.posix.basename(f.rel).replace(/\.\w+$/, "");
  const table = (/@Table\s*\(\s*(?:name\s*=\s*)?"([^"]+)"/.exec(f.text) || [])[1] || "";
  const idAt = f.text.search(/@Id\b/);
  const near = idAt >= 0 ? f.text.slice(idAt, idAt + 300) : "";
  const gen = (/GenerationType\.(\w+)/.exec(near) || [])[1];
  const id = /\bUUID\b/.test(near) ? "UUID" : gen ? `generated ${gen}` : idAt >= 0 ? "assigned" : "none";
  return [{ name, table, id, file: f.rel }];
}

export function migrations(rels) {
  const flyway = rels.filter((r) => /(^|\/)db\/migration\/.*\.(sql|kt|java)$/.test(r));
  const versions = flyway.map((r) => /\/V(\d+(?:[._]\d+)*)__[^/]+$/.exec(r)).filter(Boolean).map((m) => m[1].replace(/_/g, "."));
  const liquibase = rels.filter((r) => /(^|\/)db\/changelog\//.test(r) || /changelog[\w.-]*\.(ya?ml|xml|sql)$/i.test(r));
  const naming = flyway.some((r) => /\/V\d+_\d+__/.test(r)) ? "V{major}_{minor}__{description}.sql" : versions.length ? "V{n}__{description}.sql" : "";
  return { tool: flyway.length ? "flyway" : liquibase.length ? "liquibase" : "none recognized", files: flyway.length + liquibase.length, latest: versions.sort(cmp).pop() || "", naming, dir: flyway.length ? path.posix.dirname(flyway[0]) : liquibase.length ? path.posix.dirname(liquibase[0]) : "" };
}

// Config: profiles and key groups (first two segments). Never values.
export function configKeys(files) {
  const profiles = new Set();
  const groups = new Set();
  let virtual = false;
  for (const f of files) {
    const b = path.posix.basename(f.rel);
    const prof = /^application-([\w-]+)\.(ya?ml|properties)$/.exec(b);
    if (prof) profiles.add(prof[1]);
    const keys = /\.properties$/.test(b) ? [...f.text.matchAll(/^\s*([\w.-]+)\s*[=:]/gm)].map((m) => m[1]) : yamlKeys(f.text);
    for (const k of keys) {
      groups.add(k.split(".").slice(0, 2).join("."));
      if (k === "spring.threads.virtual.enabled") virtual = true;
    }
    for (const m of f.text.matchAll(/^\s*on-profile\s*:\s*([\w-]+)/gm)) profiles.add(m[1]);
  }
  return { profiles: [...profiles].sort(), groups: [...groups].sort(), virtualThreads: virtual };
}

export function yamlKeys(text) {
  const stack = [];
  const keys = [];
  for (const raw of text.split("\n")) {
    const m = /^(\s*)([\w.-]+)\s*:(.*)$/.exec(raw);
    if (!m || /^\s*#/.test(raw)) continue;
    while (stack.length && stack[stack.length - 1].indent >= m[1].length) stack.pop();
    stack.push({ indent: m[1].length, key: m[2] });
    if (m[3].replace(/#.*/, "").trim()) keys.push(stack.map((s) => s.key).join("."));
  }
  return keys;
}

export function commands(root, rels, buildTexts) {
  const gradle = rels.some((r) => /(^|\/)build\.gradle(\.kts)?$/.test(r));
  const wrapper = gradle ? (rels.includes("gradlew") ? "./gradlew" : "gradle") : rels.includes("mvnw") ? "./mvnw" : "mvn";
  const test = `${wrapper} test`;
  const build = gradle ? `${wrapper} build` : `${wrapper} verify`;
  const ci = [];
  for (const r of rels.filter((x) => /^\.github\/workflows\/.*\.ya?ml$|^\.gitlab-ci\.yml$|^Jenkinsfile$|^bitbucket-pipelines\.yml$|^azure-pipelines\.yml$/.test(x))) {
    const t = fs.readFileSync(path.join(root, r), "utf8");
    for (const m of t.matchAll(/^.*(?:^|[\s'"])(\.\/gradlew|gradlew|gradle|\.\/mvnw|mvnw|mvn)\s+[^\n]*$/gm)) ci.push({ file: r, command: m[0].replace(/^\s*(-\s*)?(run:\s*|script:\s*|sh\s+)?['"]?/, "").replace(/['"]\s*\)?\s*$/, "").trim() });
  }
  const text = buildTexts.join("\n");
  const lint = [];
  if (/ktlint/.test(text)) lint.push(gradle ? `${wrapper} ktlintCheck` : `${wrapper} ktlint:check`);
  if (/detekt/.test(text)) lint.push(gradle ? `${wrapper} detekt` : `${wrapper} detekt:check`);
  if (/spotless/.test(text)) lint.push(gradle ? `${wrapper} spotlessCheck` : `${wrapper} spotless:check`);
  const coverage = /kover/.test(text) ? "kover" : /jacoco/.test(text) ? "jacoco" : "";
  return { test, build, ci: ci.slice(0, 6), lint, coverage };
}

const SECTION = [
  ["build", /(^|\/)(build\.gradle(\.kts)?|settings\.gradle(\.kts)?|pom\.xml|libs\.versions\.toml|gradle\.properties)$/],
  ["security", /Security\w*\.(kt|java)$|\/security\//],
  ["api", /Controller\.(kt|java)$|\/(controller|web|api|rest)\//],
  ["data", /(Entity|Repository)\.(kt|java)$|\/(entity|repository|persistence)\/|db\/(migration|changelog)\//],
  ["service", /Service\w*\.(kt|java)$|\/(service|usecase|application)\//],
  ["config", /(^|\/)(application|bootstrap)[\w-]*\.(ya?ml|properties)$/],
  ["integrations", /(Client|Listener|Producer|Consumer|Kafka)\w*\.(kt|java)$|\/(client|messaging|kafka)\//],
];
export const sectionOf = (r) => (isTest(r) ? "testing" : (SECTION.find(([, re]) => re.test(r)) || ["other"])[0]);

// How stale CODEBASE.md is, and (with git) which sections changed since the commit in its header.
export function codebaseStatus(root, rels, today) {
  const file = ["docs/codebase/CODEBASE.md", "CODEBASE.md"].find((r) => rels.includes(r));
  if (!file) return { file: "", state: "missing" };
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const date = (/Last updated:\s*(\d{4}-\d{2}-\d{2})/.exec(text) || [])[1] || "";
  const sha = (/commit\s+`?([0-9a-f]{7,40})`?/.exec(text) || [])[1] || "";
  const ageDays = date ? Math.round((Date.parse(today) - Date.parse(date)) / 86400000) : null;
  const subs = rels.filter((r) => /^docs\/codebase\/summary-[\w-]+\.md$/.test(r));
  const out = { file, date, sha, ageDays, subSummaries: subs, state: ageDays === null ? "no date" : ageDays > 14 ? "stale" : "fresh" };
  const diff = sha ? git(root, ["diff", "--name-only", `${sha}..HEAD`]) : null;
  if (diff === null) {
    out.changed = null;
    return out;
  }
  const changed = diff.split("\n").filter(Boolean).filter((r) => !r.startsWith("docs/"));
  const relevant = (r) => sectionOf(r) !== "other";
  const bySection = {};
  for (const r of changed.filter(relevant)) (bySection[sectionOf(r)] ||= []).push(r);
  const total = rels.filter(relevant).length;
  out.changed = changed.length;
  out.bySection = bySection;
  out.ratio = total ? Math.round((changed.filter(relevant).length / total) * 100) : 0;
  out.recommend = out.ratio > 30 || bySection.build?.some((r) => /settings\.gradle|pom\.xml/.test(r)) ? "regenerate" : changed.length ? "patch sections" : "up to date";
  return out;
}

export function aiFiles(root, rels) {
  const decided = rels.includes("docs/conventions/stack-decisions.md") ? (/Spring Boot\s+(\d+\.\d+(?:\.\d+)?)/.exec(fs.readFileSync(path.join(root, "docs/conventions/stack-decisions.md"), "utf8")) || [])[1] || "" : "";
  const list = ["AGENTS.md", "CLAUDE.md", ".github/copilot-instructions.md", "docs/codebase/STRUCTURE.md", "docs/conventions/stack-decisions.md"].filter((r) => rels.includes(r));
  const agents = rels.includes("AGENTS.md") ? fs.readFileSync(path.join(root, "AGENTS.md"), "utf8") : "";
  const conventions = rels.filter((r) => /^docs\/conventions\/[\w-]+\.md$/.test(r));
  return { list, conventions, kiritorBlock: agents.includes("<!-- BEGIN:kiritor -->"), agentsLines: agents ? agents.split("\n").length : 0, decidedBoot: decided };
}

export function gitFacts(root) {
  const sha = git(root, ["rev-parse", "--short", "HEAD"]);
  if (sha === null) return { sha: "unknown", shallow: false, branch: "", conventionalCommits: null };
  const subjects = (git(root, ["log", "-30", "--format=%s"]) || "").split("\n").filter(Boolean);
  const conv = subjects.filter((s) => /^(feat|fix|chore|docs|refactor|test|build|ci|perf|style|revert)(\(.+\))?!?:/.test(s)).length;
  return { sha, shallow: git(root, ["rev-parse", "--is-shallow-repository"]) === "true", branch: git(root, ["rev-parse", "--abbrev-ref", "HEAD"]), conventionalCommits: subjects.length ? Math.round((conv / subjects.length) * 100) : null };
}

const DEP_SIGNALS = [
  ["web", /^org\.springframework\.boot:spring-boot-starter-web$/], ["webflux", /^org\.springframework\.boot:spring-boot-starter-webflux$/],
  ["data-jpa", /spring-boot-starter-data-jpa$/], ["jdbc", /spring-boot-starter-jdbc$/], ["r2dbc", /spring-boot-starter-data-r2dbc$/],
  ["security", /spring-boot-starter-security$/], ["oauth2-resource-server", /spring-boot-starter-oauth2-resource-server$/], ["oauth2-client", /spring-boot-starter-oauth2-client$/],
  ["validation", /spring-boot-starter-validation$/], ["actuator", /spring-boot-starter-actuator$/], ["kafka", /^org\.springframework\.kafka:/],
  ["redis", /spring-boot-starter-data-redis/], ["mongodb", /spring-boot-starter-data-mongodb/], ["amqp", /spring-boot-starter-amqp$/],
  ["openfeign", /spring-cloud-starter-openfeign$/], ["springdoc", /^org\.springdoc:/], ["flyway", /^org\.flywaydb:/], ["liquibase", /^org\.liquibase:/],
  ["testcontainers", /^org\.testcontainers:/], ["mockk", /^io\.mockk:/], ["springmockk", /^com\.ninja-squad:springmockk$/], ["mockito-kotlin", /mockito-kotlin$/],
  ["kotest", /^io\.kotest:/], ["mapstruct", /^org\.mapstruct:/], ["jooq", /^org\.jooq:|spring-boot-starter-jooq$/], ["exposed", /^org\.jetbrains\.exposed:/],
  ["coroutines", /^org\.jetbrains\.kotlinx:kotlinx-coroutines/], ["micrometer-tracing", /^io\.micrometer:micrometer-tracing/], ["sleuth", /spring-cloud-starter-sleuth$/],
  ["kotlin-logging", /kotlin-logging/], ["logstash", /logstash-logback-encoder$/], ["resilience4j", /resilience4j/], ["h2", /^com\.h2database:h2$/],
  ["postgresql", /^org\.postgresql:/], ["mysql", /^(com\.mysql|mysql):/], ["oracle", /^com\.oracle\.database/], ["mariadb", /^org\.mariadb/],
];

export function detect(rootArg, { max = 8, today = new Date().toISOString().slice(0, 10), boot: bootArg = "" } = {}) {
  const root = path.resolve(rootArg);
  const rels = walk(root);
  const inv = inventory(root);
  const code = rels.filter(isCode).map((rel) => {
    const text = fs.readFileSync(path.join(root, rel), "utf8");
    return { rel, text, pkg: pkgOf(text), test: isTest(rel) };
  });
  const main = code.filter((f) => !f.test);
  const tests = code.filter((f) => f.test);
  const bootV = bootArg || inv.boot.map((x) => x.version).sort(cmp).pop() || "";
  const boot = line(bootV);
  const kotlin = first(inv.kotlin);
  const java = inv.java.map((x) => x.version).sort(cmp).pop() || "";
  const app = main.find((f) => /@SpringBootApplication\b/.test(f.text));
  const rootPkg = app ? app.pkg : "";
  const depKeys = inv.deps.map((d) => `${d.group}:${d.artifact}`);
  const deps = DEP_SIGNALS.filter(([, re]) => depKeys.some((k) => re.test(k))).map(([n]) => n);
  const configFiles = inv.files.filter((f) => f.kind === "config");
  const config = configKeys(configFiles);
  const ctl = main.filter((f) => /@(Rest)?Controller\b/.test(f.text));
  const reactive = deps.includes("webflux") || ctl.some((f) => /\b(Mono|Flux)\s*</.test(f.text));

  const axes = AXES.map((axis) => {
    const pool = axis.scope === "test" ? tests : main;
    const choices = axis.choices.map((c) => {
      const files = pool.filter((f) => c.re.test(f.text)).map((f) => f.rel);
      const available = !c.since ? true : boot ? cmp(boot, c.since) >= 0 : null;
      const legacy = !!(c.legacyFrom && boot && cmp(boot, c.legacyFrom) >= 0);
      return { id: c.id, label: c.label, count: files.length, files: files.slice(0, max), more: Math.max(0, files.length - max), available, since: c.since || "", legacy };
    });
    const used = choices.filter((c) => c.count).map((c) => c.id);
    const status = used.length === 0 ? "none" : used.length === 1 ? "consistent" : "mixed";
    return { id: axis.id, title: axis.title, status, choices, ...advise(axis.id, { boot, cmp, used, reactive, java }) };
  });

  const risks = RISKS.filter((r) => !r.from || (boot && cmp(boot, r.from) >= 0)).map((r) => {
    const pool = r.scope === "main" ? main : code;
    const files = pool.filter((f) => r.re.test(f.text)).map((f) => f.rel);
    return { id: r.id, label: r.label, count: files.length, files: files.slice(0, max) };
  }).filter((r) => r.count);

  const gates = GATES.map((g) => ({ ...g, open: boot ? cmp(boot, g.since) >= 0 && (!g.java || Number(java) >= Number(g.java)) : null }));
  const kotlinGates = KOTLIN_GATES.map((g) => ({ ...g, open: kotlin ? cmp(kotlin, g.since) >= 0 : null }));
  const ai = aiFiles(root, rels);
  const decided = line(ai.decidedBoot);
  const openedSince = decided && boot && cmp(boot, decided) > 0 ? GATES.filter((g) => cmp(g.since, decided) > 0 && cmp(g.since, boot) <= 0).map((g) => g.id) : [];
  const arch = architecture(main, rootPkg);
  const eps = ctl.flatMap(endpoints);
  const ents = main.flatMap(entities);
  const services = main.filter((f) => /@Service\b/.test(f.text)).map((f) => (/class\s+(\w+)/.exec(f.text) || [])[1]).filter(Boolean);
  const topics = uniq(main.flatMap((f) => [...f.text.matchAll(/@KafkaListener\s*\([^)]*topics\s*=\s*\[?([^\])]*)/g)].flatMap((m) => strings(m[1])))).sort();
  const buildTexts = inv.files.filter((f) => f.kind === "build").map((f) => f.text);
  const mode = !main.length ? "new" : ai.kiritorBlock ? "refresh" : "existing";

  return {
    root, mode,
    versions: { boot: bootV, bootLine: boot, era: era(cmp, boot), bootFrom: bootArg ? "--boot" : inv.boot[0]?.file || "", parent: inv.parent, kotlin, java, buildTool: inv.buildTool, gradle: first(inv.gradle), maven: first(inv.maven), cloud: first(inv.cloud), javaSources: inv.java.map((x) => `${x.version} (${x.file})`), bootConflict: uniq(inv.boot.map((x) => x.version)).length > 1 },
    modules: uniq(inv.modules).sort(), deps, rootPkg, app: app?.rel || "",
    files: { main: main.length, test: tests.length },
    web: reactive ? (deps.includes("web") ? "mixed (MVC + WebFlux)" : "WebFlux") : deps.includes("web") || ctl.length ? "MVC" : "none",
    architecture: { ...arch, violations: violations(main, rootPkg).slice(0, max) },
    axes, risks, gates, kotlinGates, upgrade: { decidedBoot: ai.decidedBoot, gatesOpenedSince: openedSince },
    api: { controllers: ctl.length, endpoints: eps.length, sample: eps.slice(0, max * 2) },
    services: { count: services.length, sample: services.slice(0, max * 2) },
    entities: ents, migrations: migrations(rels), config, kafkaTopics: topics,
    commands: commands(root, rels, buildTexts),
    git: gitFacts(root), codebase: codebaseStatus(root, rels, today), ai,
  };
}

const list = (a) => (a.length ? a.join(", ") : "-");

export function formatText(r) {
  const v = r.versions;
  const o = [];
  o.push(`# kt-springboot-starto scan: ${r.root}`, "", `Mode: ${r.mode} · files: ${r.files.main} main, ${r.files.test} test · web: ${r.web}`, "");
  o.push("## Versions", `- Spring Boot ${v.boot || "?"} (${v.bootFrom || "not found"})${v.bootConflict ? " ⚠️ several Boot versions declared" : ""} · ${v.era}`, `- Kotlin ${v.kotlin || "?"} · Java ${v.java || "?"}${v.javaSources.length > 1 ? ` (${v.javaSources.join("; ")})` : ""}`, `- Build: ${v.buildTool}${v.gradle ? ` (Gradle ${v.gradle})` : ""}${v.maven ? ` (Maven ${v.maven})` : ""} · modules: ${list(r.modules)}${v.cloud ? ` · Spring Cloud ${v.cloud}` : ""}`, `- Dependencies: ${list(r.deps)}`, "");
  if (!v.boot) o.push(`- ⚠️ Spring Boot version not found${v.parent ? `: parent POM \`${v.parent.group}:${v.parent.artifact}:${v.parent.version}\` (${v.parent.file}) probably manages it` : ""}. Ask the user, then re-run with \`--boot <version>\`. Version-gated advice below says "ask".`, "");
  const mark = (open) => (open === null ? "❔" : open ? "✅" : "⛔");
  o.push("## Version gates (open = usable on this Boot line)");
  for (const g of r.gates) o.push(`- ${mark(g.open)} ${g.feature} (Boot ${g.since}${g.java ? `, Java ${g.java}` : ""})`);
  for (const g of r.kotlinGates) o.push(`- ${mark(g.open)} ${g.feature} (Kotlin ${g.since})`);
  if (r.upgrade.gatesOpenedSince.length) o.push(`- ⬆️ Opened since the decisions were written for Boot ${r.upgrade.decidedBoot}: ${r.upgrade.gatesOpenedSince.join(", ")} → refresh these rules`);
  o.push("", "## Architecture", `- Root package: ${r.rootPkg || "?"} (${r.app || "no @SpringBootApplication"})`, `- Style: ${r.architecture.style} (votes ${Object.entries(r.architecture.votes).map(([k, n]) => `${k} ${n}`).join(", ")})`);
  for (const t of r.architecture.topPackages.slice(0, 12)) o.push(`  - ${t.name} (${t.files})${t.subs.length ? `: ${t.subs.join(", ")}` : ""}`);
  for (const x of r.architecture.violations) o.push(`- ⚠️ ${x.rule}: ${x.file} → ${x.target}`);
  o.push("", "## Convention axes");
  for (const a of r.axes) {
    o.push(`### ${a.title}: ${a.status}`);
    for (const c of a.choices.filter((c) => c.count)) o.push(`- ${c.label}: ${c.count}${c.legacy ? " (legacy on this Boot line)" : ""}${c.available === false ? ` ⚠️ needs Boot ${c.since}` : ""}: ${c.files.join(", ")}${c.more ? ` …(+${c.more})` : ""}`);
    o.push(`- Recommended: ${a.recommend} (${a.why})`);
  }
  o.push("", "## Risks");
  if (!r.risks.length) o.push("- none found");
  for (const x of r.risks) o.push(`- ⚠️ ${x.label}: ${x.count}: ${x.files.join(", ")}`);
  o.push("", "## API, services, data", `- Controllers ${r.api.controllers}, endpoints ${r.api.endpoints}`);
  for (const e of r.api.sample) o.push(`  - ${e.method} ${e.path} (${e.file})`);
  o.push(`- Services ${r.services.count}: ${list(r.services.sample)}`);
  o.push(`- Entities ${r.entities.length}: ${list(r.entities.map((e) => `${e.name}${e.table ? `(${e.table})` : ""} id ${e.id}`))}`);
  const m = r.migrations;
  o.push(`- Migrations: ${m.tool}${m.files ? `, ${m.files} files in ${m.dir}${m.latest ? `, latest V${m.latest}` : ""}${m.naming ? `, naming ${m.naming}` : ""}` : ""}`);
  o.push(`- Kafka topics: ${list(r.kafkaTopics)}`, `- Config profiles: ${list(r.config.profiles)} · key groups: ${list(r.config.groups)}${r.config.virtualThreads ? " · virtual threads on" : ""}`, "");
  const c = r.commands;
  o.push("## Commands", `- test: \`${c.test}\` · build: \`${c.build}\`${c.lint.length ? ` · lint: ${c.lint.map((x) => `\`${x}\``).join(", ")}` : " · lint: none"}${c.coverage ? ` · coverage: ${c.coverage}` : ""}`);
  for (const x of c.ci) o.push(`  - CI ${x.file}: \`${x.command}\``);
  const g = r.git;
  o.push("", "## Git", `- HEAD ${g.sha}${g.branch ? ` on ${g.branch}` : ""}${g.shallow ? " ⚠️ shallow clone" : ""}${g.conventionalCommits !== null ? ` · Conventional Commits ${g.conventionalCommits}% of last 30` : ""}`);
  const cb = r.codebase;
  o.push("", "## CODEBASE.md");
  if (cb.state === "missing") o.push("- missing → generate");
  else {
    o.push(`- ${cb.file}: last updated ${cb.date || "?"} (${cb.ageDays ?? "?"} days, ${cb.state}), commit ${cb.sha || "?"}${cb.subSummaries.length ? ` · sub-summaries: ${cb.subSummaries.join(", ")}` : ""}`);
    if (cb.changed === null) o.push("- changes since that commit: unknown (no git or commit not found) → regenerate");
    else o.push(`- ${cb.changed} files changed since that commit (${cb.ratio}% of tracked groups) → ${cb.recommend}`, ...Object.entries(cb.bySection).map(([s, fs2]) => `  - ${s}: ${fs2.slice(0, 5).join(", ")}${fs2.length > 5 ? ` …(+${fs2.length - 5})` : ""}`));
  }
  const ai = r.ai;
  o.push("", "## AI files", `- ${list(ai.list)}${ai.kiritorBlock ? " · AGENTS.md has the kiritor block" : ""}${ai.agentsLines ? ` · AGENTS.md ${ai.agentsLines} lines` : ""}`, `- docs/conventions: ${list(ai.conventions)}`, "");
  return o.join("\n");
}

export function main(argv = process.argv.slice(2), out = process.stdout) {
  const a = { root: "", json: false, max: 8, today: undefined, boot: "" };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") a.json = true;
    else if (argv[i] === "--max") a.max = Number(argv[++i]) || 8;
    else if (argv[i] === "--today") a.today = argv[++i];
    else if (argv[i] === "--boot") a.boot = argv[++i];
    else if (!a.root) a.root = argv[i];
  }
  if (!a.root) {
    out.write("Usage: node detect-kt-stack.mjs <repo> [--json] [--max <n>] [--boot <version>] [--today YYYY-MM-DD]\n");
    return 2;
  }
  const root = path.resolve(a.root);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    out.write(`Not a directory: ${root}\n`);
    return 2;
  }
  const r = detect(root, { max: a.max, boot: a.boot, ...(a.today ? { today: a.today } : {}) });
  if (!r.versions.buildTool && r.mode !== "new") {
    out.write(`No build.gradle(.kts) or pom.xml under ${root}\n`);
    return 2;
  }
  out.write(a.json ? JSON.stringify(r, null, 2) + "\n" : formatText(r));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
