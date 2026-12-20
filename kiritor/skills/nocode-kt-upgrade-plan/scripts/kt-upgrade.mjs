#!/usr/bin/env node
// Read-only upgrade planning for Spring Boot + Kotlin (Gradle or Maven), used by nocode-kt-upgrade-plan.
// Usage: node kt-upgrade.mjs <repo> [--boot <target line or version>] [--java <n>] [--kotlin <v>] [--lib <group:artifact|text>]
//                            [--online] [--json]
// Prints: current Boot / Kotlin / Java / Gradle or Maven / Spring Cloud versions (with the file each comes from);
// declared dependencies, which override the Boot BOM, and (with --online) the latest release of each from Maven
// Central; the target and the steps to get there (2.7 before 3.x, 3.5 before 4.x); minimum Java, Kotlin, Gradle,
// Maven and the Cloud train the target needs; library rules that fire (blockers and required majors); code, config
// and build lines that hit a breaking or deprecated change between the current and target versions; OpenRewrite
// recipes. Never edits, installs or builds anything.
// Also importable: inventory, planSteps, requirements, checkLibs, scanCode, analyze, formatText, main.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse, cmp, line, fetchText } from "./versions.mjs";
import { BOOT, STEPPING, MANAGED, LIB_RULES, CODE_RULES, RECIPES, lookupBoot } from "./kt-rules.mjs";

const IGNORE = new Set(["node_modules", ".git", "build", "out", "target", ".gradle", ".idea", "bin", ".kotlin"]);
const uniq = (a) => [...new Set(a)];

export function walk(root) {
  const out = [];
  const rec = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) rec(full);
      else out.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  rec(root);
  return out.sort();
}

export function fileKind(rel) {
  const b = path.posix.basename(rel);
  if (/^(build|settings)\.gradle(\.kts)?$|^pom\.xml$|\.gradle\.kts$|^libs\.versions\.toml$|^gradle\.properties$/.test(b)) return "build";
  if (/^(application|bootstrap)([-.][\w-]+)?\.(ya?ml|properties)$/.test(b)) return "config";
  if (/META-INF\/spring\.factories$/.test(rel)) return "meta";
  if (/\.(kt|java)$/.test(b)) return "code";
  return "";
}

const lineAt = (text, idx) => text.slice(0, idx).split("\n").length;

// Version variables: gradle.properties, `val x = "1"`, `extra["x"] = "1"`, `ext { x = '1' }`, `set('x', '1')`, toml [versions], pom <properties>.
export function collectVars(files) {
  const vars = {};
  for (const { rel, text } of files) {
    const b = path.posix.basename(rel);
    if (b === "gradle.properties") for (const m of text.matchAll(/^\s*([\w.-]+)\s*[=:]\s*(\S+)\s*$/gm)) vars[m[1]] = m[2];
    if (/\.gradle(\.kts)?$/.test(b)) {
      for (const m of text.matchAll(/\b(?:val|var|def)\s+(\w+)\s*(?::\s*String)?\s*=\s*["']([^"'$]+)["']/g)) vars[m[1]] = m[2];
      for (const m of text.matchAll(/extra\[\s*["'](\w+)["']\s*\]\s*=\s*["']([^"']+)["']/g)) vars[m[1]] = m[2];
      for (const m of text.matchAll(/\bset\(\s*["'](\w+)["']\s*,\s*["']([^"']+)["']\s*\)/g)) vars[m[1]] = m[2];
      for (const m of text.matchAll(/\bext\.(\w+)\s*=\s*["']([^"']+)["']/g)) vars[m[1]] = m[2];
      const ext = /\bext\s*\{([\s\S]*?)\}/.exec(text);
      if (ext) for (const m of ext[1].matchAll(/^\s*(\w+)\s*=\s*["']([^"']+)["']/gm)) vars[m[1]] = m[2];
    }
    if (b === "libs.versions.toml") {
      const sec = /\[versions\]([\s\S]*?)(\n\[|$)/.exec(text);
      if (sec) for (const m of sec[1].matchAll(/^\s*([\w.-]+)\s*=\s*["']([^"']+)["']/gm)) vars[`toml:${m[1]}`] = m[2];
    }
    if (b === "pom.xml") {
      const props = /<properties>([\s\S]*?)<\/properties>/.exec(text);
      if (props) for (const m of props[1].matchAll(/<([\w.-]+)>\s*([^<\s]+)\s*<\/\1>/g)) vars[m[1]] = m[2];
    }
  }
  return vars;
}

const resolve = (v, vars) => (v || "").replace(/\$\{?([\w.-]+)\}?/g, (m, k) => vars[k] ?? vars[`project.${k}`] ?? m).replace(/\$\{([\w.-]+)\}/g, (m, k) => vars[k] ?? m);

export function inventory(root) {
  const rels = walk(root);
  const files = rels.filter((r) => fileKind(r) || /(^|\/)(\.java-version|\.sdkmanrc|\.tool-versions|Dockerfile[\w.-]*|gradle-wrapper\.properties|maven-wrapper\.properties)$/.test(r)).map((rel) => ({ rel, text: fs.readFileSync(path.join(root, rel), "utf8"), kind: fileKind(rel) }));
  const vars = collectVars(files);
  const inv = { boot: [], kotlin: [], java: [], gradle: [], maven: [], cloud: [], deps: [], buildTool: "", modules: [], parent: null };
  const at = (list, version, rel, l, how) => version && !/\$/.test(version) && list.push({ version, file: `${rel}:${l}`, how });
  for (const { rel, text } of files) {
    const b = path.posix.basename(rel);
    if (/^build\.gradle(\.kts)?$/.test(b)) {
      inv.buildTool = inv.buildTool || "gradle";
      inv.modules.push(path.posix.dirname(rel));
      for (const m of text.matchAll(/id\s*\(?\s*["']org\.springframework\.boot["']\s*\)?\s*version\s*\(?\s*["']([^"']+)["']/g)) at(inv.boot, resolve(m[1], vars), rel, lineAt(text, m.index), "plugin");
      for (const m of text.matchAll(/(?:kotlin\(\s*["']jvm["']\s*\)|id\s*\(?\s*["']org\.jetbrains\.kotlin\.jvm["']\s*\)?)\s*version\s*\(?\s*["']([^"']+)["']/g)) at(inv.kotlin, resolve(m[1], vars), rel, lineAt(text, m.index), "plugin");
      for (const m of text.matchAll(/\b(?:jvmToolchain\(\s*|JavaLanguageVersion\.of\(\s*|JavaVersion\.VERSION_|JvmTarget\.JVM_|(?:source|target)Compatibility\s*=\s*["']?|jvmTarget(?:\.set\()?\s*=?\s*["'])(1[._]8|\d{2})/g)) at(inv.java, m[1].replace("_", "."), rel, lineAt(text, m.index), "build");
    }
    if (/^settings\.gradle(\.kts)?$/.test(b)) for (const m of text.matchAll(/id\s*\(?\s*["']org\.springframework\.boot["']\s*\)?\s*version\s*\(?\s*["']([^"']+)["']/g)) at(inv.boot, resolve(m[1], vars), rel, lineAt(text, m.index), "pluginManagement");
    if (/\.gradle(\.kts)?$/.test(b)) {
      for (const m of text.matchAll(/\b(implementation|api|compileOnly|runtimeOnly|testImplementation|testRuntimeOnly|testCompileOnly|kapt|ksp|annotationProcessor|developmentOnly|classpath|mavenBom|platform|enforcedPlatform)\s*\(?\s*(?:(?:enforcedP|p)latform\s*\(\s*)?["']([\w.-]+):([\w.-]+)(?::([^"'@]+))?["']/g)) {
        const version = resolve(m[4] || "", vars);
        const dep = { group: m[2], artifact: m[3], version, config: m[1], file: `${rel}:${lineAt(text, m.index)}` };
        inv.deps.push(dep);
        if (dep.group === "org.springframework.boot" && /^spring-boot-(gradle-plugin|dependencies)$/.test(dep.artifact)) at(inv.boot, version, rel, lineAt(text, m.index), dep.artifact);
        if (dep.group === "org.jetbrains.kotlin" && dep.artifact === "kotlin-gradle-plugin") at(inv.kotlin, version, rel, lineAt(text, m.index), "gradle-plugin");
        if (dep.artifact === "spring-cloud-dependencies") at(inv.cloud, version, rel, lineAt(text, m.index), "bom");
      }
    }
    if (b === "libs.versions.toml") {
      const libs = /\[libraries\]([\s\S]*?)(\n\[|$)/.exec(text);
      if (libs) for (const m of libs[1].matchAll(/^\s*([\w.-]+)\s*=\s*(.+)$/gm)) {
        const v = m[2];
        const mod = /module\s*=\s*["']([\w.-]+):([\w.-]+)["']/.exec(v) || /group\s*=\s*["']([\w.-]+)["']\s*,\s*name\s*=\s*["']([\w.-]+)["']/.exec(v) || /^["']([\w.-]+):([\w.-]+)(?::([^"']+))?["']/.exec(v);
        if (!mod) continue;
        const ref = /version\.ref\s*=\s*["']([\w.-]+)["']/.exec(v);
        const lit = /version\s*=\s*["']([^"']+)["']/.exec(v);
        const version = ref ? vars[`toml:${ref[1]}`] || "" : lit ? lit[1] : mod[3] || "";
        const l = lineAt(text, libs.index + libs[0].indexOf(m[0]) + 1);
        inv.deps.push({ group: mod[1], artifact: mod[2], version, config: "catalog", file: `${rel}:${l}` });
        if (mod[2] === "spring-cloud-dependencies") at(inv.cloud, version, rel, l, "catalog");
        if (mod[1] === "org.springframework.boot" && mod[2] === "spring-boot-dependencies") at(inv.boot, version, rel, l, "catalog bom");
      }
      const plugins = /\[plugins\]([\s\S]*?)(\n\[|$)/.exec(text);
      if (plugins) for (const m of plugins[1].matchAll(/^\s*[\w.-]+\s*=\s*\{([^}]*)\}/gm)) {
        const id = (/id\s*=\s*["']([^"']+)["']/.exec(m[1]) || [])[1];
        const ref = /version\.ref\s*=\s*["']([\w.-]+)["']/.exec(m[1]);
        const version = ref ? vars[`toml:${ref[1]}`] : (/version\s*=\s*["']([^"']+)["']/.exec(m[1]) || [])[1];
        const l = lineAt(text, plugins.index + plugins[0].indexOf(m[0]) + 1);
        if (id === "org.springframework.boot") at(inv.boot, version, rel, l, "catalog plugin");
        if (id === "org.jetbrains.kotlin.jvm") at(inv.kotlin, version, rel, l, "catalog plugin");
      }
    }
    if (b === "pom.xml") {
      inv.buildTool = inv.buildTool || "maven";
      inv.modules.push(path.posix.dirname(rel));
      const parent = /<parent>([\s\S]*?)<\/parent>/.exec(text);
      if (parent && /spring-boot-starter-parent/.test(parent[1])) at(inv.boot, resolve((/<version>([^<]+)<\/version>/.exec(parent[1]) || [])[1], vars), rel, lineAt(text, parent.index), "parent");
      else if (parent && !inv.parent) inv.parent = { group: (/<groupId>([^<]+)<\/groupId>/.exec(parent[1]) || [])[1] || "", artifact: (/<artifactId>([^<]+)<\/artifactId>/.exec(parent[1]) || [])[1] || "", version: (/<version>([^<]+)<\/version>/.exec(parent[1]) || [])[1] || "", file: `${rel}:${lineAt(text, parent.index)}` };
      for (const m of text.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
        const g = (/<groupId>([^<]+)<\/groupId>/.exec(m[1]) || [])[1];
        const a = (/<artifactId>([^<]+)<\/artifactId>/.exec(m[1]) || [])[1];
        const v = resolve((/<version>([^<]+)<\/version>/.exec(m[1]) || [])[1] || "", vars);
        const dep = { group: g, artifact: a, version: v, config: /<scope>import<\/scope>/.test(m[1]) ? "bom" : (/<scope>(\w+)<\/scope>/.exec(m[1]) || [, "compile"])[1], file: `${rel}:${lineAt(text, m.index)}` };
        inv.deps.push(dep);
        if (a === "spring-boot-dependencies") at(inv.boot, v, rel, lineAt(text, m.index), "bom");
        if (a === "spring-cloud-dependencies") at(inv.cloud, v, rel, lineAt(text, m.index), "bom");
      }
      for (const k of ["kotlin.version"]) if (vars[k]) at(inv.kotlin, vars[k], rel, lineAt(text, text.indexOf(`<${k}>`)), "property");
      for (const k of ["java.version", "maven.compiler.release", "maven.compiler.source"]) {
        const i = text.indexOf(`<${k}>`);
        if (i >= 0) at(inv.java, vars[k], rel, lineAt(text, i), k);
      }
    }
    if (b === "gradle-wrapper.properties") {
      const m = /gradle-([\d.]+(?:-rc-\d+)?)-(bin|all)\.zip/.exec(text);
      if (m) at(inv.gradle, m[1], rel, lineAt(text, m.index), "wrapper");
    }
    if (b === "maven-wrapper.properties") {
      const m = /apache-maven-([\d.]+)/.exec(text);
      if (m) at(inv.maven, m[1], rel, lineAt(text, m.index), "wrapper");
    }
    if (b === ".java-version") at(inv.java, (/(\d+)/.exec(text) || [])[1], rel, 1, ".java-version");
    if (b === ".sdkmanrc" || b === ".tool-versions") {
      const m = /java[=\s]+(?:[a-z]+-)?(\d+)/.exec(text);
      if (m) at(inv.java, m[1], rel, lineAt(text, m.index), b);
    }
    if (/^Dockerfile/.test(b)) for (const m of text.matchAll(/FROM\s+\S*(?:temurin|openjdk|corretto|jdk|jre|java|zulu|liberica|graalvm)\S*:(\d+)/gi)) at(inv.java, m[1], rel, lineAt(text, m.index), "docker");
  }
  inv.files = files;
  inv.vars = vars;
  return inv;
}

const first = (list) => (list.length ? list[0].version : "");
const maxVer = (list) => list.map((x) => x.version).sort(cmp).pop() || "";
const minVer = (list) => list.map((x) => x.version).sort(cmp)[0] || "";

// Intermediate stops: 2.7 before any 3.x, 3.0 for the Jakarta jump when coming from 2.x, 3.5 before any 4.x.
export function planSteps(from, to) {
  const stops = [];
  if (cmp(from, "2.7") < 0 && cmp(to, "3.0") >= 0) stops.push("2.7");
  if (cmp(from, "3.0") < 0 && cmp(to, "3.0") > 0) stops.push("3.0");
  for (const s of STEPPING) if (s !== "2.7" && cmp(from, s) < 0 && cmp(to, s) > 0 && cmp(line(to, true), line(s, true)) > 0) stops.push(s);
  stops.push(to);
  return uniq(stops);
}

export function requirements(inv, to, targetJava, targetKotlin) {
  const want = lookupBoot(to) || {};
  const out = [];
  const java = minVer(inv.java);
  const add = (what, current, need, target, note = "") => out.push({ what, current: current || "?", need, target: target || need, ok: !!current && cmp(current, need) >= 0 && (!target || cmp(current, target) >= 0), note });
  add("Java", java, want.java, targetJava, inv.java.length > 1 && uniq(inv.java.map((j) => j.version)).length > 1 ? "different Java versions in different files: align them" : "");
  if (inv.kotlin.length) add("Kotlin", maxVer(inv.kotlin), want.kotlin, targetKotlin);
  if (inv.gradle.length || inv.buildTool === "gradle") add("Gradle", first(inv.gradle), want.gradle);
  if (inv.maven.length) add("Maven", first(inv.maven), want.maven);
  if (inv.cloud.length) out.push({ what: "Spring Cloud", current: first(inv.cloud), need: `${want.cloud}.x`, target: `${want.cloud}.x`, ok: first(inv.cloud).startsWith(want.cloud), note: "release train must match the Boot line" });
  return { rows: out, managed: { framework: want.framework, security: want.security, hibernate: want.hibernate, flyway: want.flyway, springdoc: want.springdoc, jackson: want.jackson || "2" } };
}

export function checkLibs(inv, from, to) {
  const keys = inv.deps.map((d) => `${d.group}:${d.artifact}`);
  const has = (re) => keys.some((k) => re.test(k));
  const out = [];
  const seen = new Set();
  for (const d of inv.deps) {
    for (const r of LIB_RULES) {
      if (!r.match.test(`${d.group}:${d.artifact}`)) continue;
      const msg = r.check({ from, to, version: d.version, group: d.group, artifact: d.artifact, cmp, has });
      const key = `${r.id}|${d.group}:${d.artifact}`;
      if (msg && !seen.has(key)) {
        seen.add(key);
        out.push({ id: r.id, dep: `${d.group}:${d.artifact}${d.version ? `:${d.version}` : ""}`, file: d.file, message: msg });
      }
    }
  }
  const pinned = inv.deps.filter((d) => d.version && MANAGED.test(d.group) && d.config !== "bom" && d.group !== "org.springframework.cloud" && !/-(dependencies|bom)$/.test(d.artifact) && !/^spring-boot-gradle-plugin$/.test(d.artifact) && !(d.group === "org.jetbrains.kotlin" && d.artifact === "kotlin-gradle-plugin"));
  return { rules: out, pinned };
}

const KIND_FILES = { code: "code", config: "config", meta: "meta", build: "build" };

// application.yml → one entry per line with the full dotted key, so `spring:\n  redis:` reads as `spring.redis`.
export function yamlLines(text) {
  const stack = [];
  return text.split("\n").map((raw, i) => {
    const m = /^(\s*)(-\s+)?([\w.\-\[\]"']+)\s*:(.*)$/.exec(raw);
    if (!m || /^\s*#/.test(raw)) return { line: i + 1, text: raw };
    const indent = m[1].length + (m[2] ? m[2].length : 0);
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const key = [...stack.map((x) => x.key), m[3].replace(/["']/g, "")].join(".");
    stack.push({ indent, key: m[3].replace(/["']/g, "") });
    return { line: i + 1, text: `${key}:${m[4]}` };
  });
}
export function scanCode(inv, from, to, kotlinFrom, kotlinTo, max = 8) {
  const res = [];
  for (const r of CODE_RULES) {
    const applies = r.tool === "kotlin" ? kotlinFrom && cmp(kotlinFrom, r.at) < 0 && cmp(kotlinTo, r.at) >= 0 : cmp(from, r.at) < 0 && cmp(to, r.at) >= 0;
    if (!applies) continue;
    const hits = [];
    for (const f of inv.files) {
      if (f.kind !== KIND_FILES[r.files]) continue;
      const src = f.text.split("\n");
      const lines = /\.ya?ml$/.test(f.rel) ? yamlLines(f.text) : src.map((t, i) => ({ line: i + 1, text: t }));
      for (const x of lines) if (r.re.test(x.text)) hits.push({ file: f.rel, line: x.line, code: src[x.line - 1].trim().slice(0, 140), test: /(^|\/)src\/test\//.test(f.rel) });
    }
    if (hits.length) res.push({ ...r, re: undefined, hits: hits.slice(0, max), total: hits.length, files: uniq(hits.map((h) => h.file)).length });
  }
  const order = { removed: 0, behaviour: 1, deprecated: 2 };
  return res.sort((a, b) => order[a.kind] - order[b.kind] || cmp(a.at, b.at));
}

// Latest release on Maven Central (no milestones / RCs / snapshots).
export function latestRelease(group, artifact, fetch = fetchText) {
  const xml = fetch(`https://repo1.maven.org/maven2/${group.replace(/\./g, "/")}/${artifact}/maven-metadata.xml`);
  if (!xml) return null;
  const versions = [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]).filter((v) => !/(-|\.)(M\d|RC|SNAPSHOT|alpha|beta|CR\d|milestone|preview|rc)/i.test(v));
  return versions.sort(cmp).pop() || null;
}

export function analyze(root, opts = {}, fetch = fetchText) {
  const inv = inventory(root);
  const fromFull = minVer(inv.boot);
  const from = fromFull ? line(fromFull) : "";
  let latestBoot = null;
  if (opts.online) latestBoot = latestRelease("org.springframework.boot", "spring-boot", fetch);
  const tableMax = Object.keys(BOOT).sort(cmp).pop();
  const to = opts.boot ? line(opts.boot) : latestBoot ? line(latestBoot) : tableMax;
  const beyond = cmp(to, tableMax) > 0;
  const kotlinFrom = maxVer(inv.kotlin);
  const want = lookupBoot(to) || {};
  const kotlinTo = opts.kotlin || (kotlinFrom && want.kotlin && cmp(kotlinFrom, want.kotlin) < 0 ? want.kotlin : kotlinFrom);
  const steps = from ? planSteps(from, to) : [to];
  const req = requirements(inv, to, opts.java, opts.kotlin);
  const libs = checkLibs(inv, from || "0.0", to);
  const code = scanCode(inv, from || "0.0", to, kotlinFrom, kotlinTo);
  let latest = [];
  if (opts.online) {
    const explicit = inv.deps.filter((d) => d.version && !/\$/.test(d.version));
    const uniqDeps = [...new Map(explicit.map((d) => [`${d.group}:${d.artifact}`, d])).values()].slice(0, 40);
    latest = uniqDeps.map((d) => ({ dep: `${d.group}:${d.artifact}`, current: d.version, latest: latestRelease(d.group, d.artifact, fetch), file: d.file }));
  }
  let focus = null;
  if (opts.lib) {
    const q = opts.lib.toLowerCase();
    const matches = inv.deps.filter((d) => `${d.group}:${d.artifact}`.toLowerCase().includes(q));
    const uses = [];
    const pkgGuess = matches.length ? matches[0].group : q;
    for (const f of inv.files) if (f.kind === "code") f.text.split("\n").forEach((l, i) => {
      if (/^\s*import\s/.test(l) && l.toLowerCase().includes(pkgGuess.toLowerCase())) uses.push(`${f.rel}:${i + 1}`);
    });
    focus = { query: opts.lib, declared: matches, imports: uses.slice(0, 30), importsTotal: uses.length, latest: opts.online && matches[0] ? latestRelease(matches[0].group, matches[0].artifact, fetch) : null };
  }
  const recipes = steps.filter((s) => RECIPES[s]).map((s) => ({ line: s, recipe: RECIPES[s] }));
  return {
    buildTool: inv.buildTool, modules: uniq(inv.modules), parent: inv.parent, current: { boot: inv.boot, kotlin: inv.kotlin, java: inv.java, gradle: inv.gradle, maven: inv.maven, cloud: inv.cloud },
    from, fromFull, to, latestBoot, beyond, steps, kotlinFrom, kotlinTo, requirements: req, libs, code, latest, focus, recipes,
    usesKotlin: inv.files.some((f) => f.rel.endsWith(".kt")), deps: inv.deps.length,
  };
}

export function formatText(root, r) {
  const out = [];
  const L = (s = "") => out.push(s);
  L(`# Upgrade plan (Spring Boot): ${root}`);
  const src = (list) => (list.length ? list.map((x) => `${x.version} (${x.file})`).join(", ") : "not found");
  L(`Build: ${r.buildTool || "?"}  Modules: ${r.modules.length}  Declared dependencies: ${r.deps}`);
  L();
  L("## Current");
  L(`- Spring Boot: ${src(r.current.boot)}`);
  if (!r.current.boot.length && r.parent) L(`  - ⚠ parent POM \`${r.parent.group}:${r.parent.artifact}:${r.parent.version}\` (${r.parent.file}) probably manages Boot: ask which Boot version it brings`);
  L(`- Kotlin: ${src(r.current.kotlin)}`);
  L(`- Java: ${src(r.current.java)}`);
  if (r.current.gradle.length || r.buildTool === "gradle") L(`- Gradle: ${src(r.current.gradle)}`);
  if (r.current.maven.length) L(`- Maven: ${src(r.current.maven)}`);
  if (r.current.cloud.length) L(`- Spring Cloud: ${src(r.current.cloud)}`);
  L();
  L("## Target");
  L(`- Boot ${r.from || "?"} → ${r.to}${r.latestBoot ? ` (latest release on Maven Central: ${r.latestBoot})` : ""}`);
  if (r.beyond) L(`- ⚠ ${r.to} is newer than this skill's table: requirements below are from the last known line; read the ${r.to} release notes.`);
  if (!r.latestBoot && !r.beyond) L("- Newer lines may exist: run with --online or check the release notes.");
  L(`- Steps: ${[r.from || "?", ...r.steps].join(" → ")}  (build and test green after each)`);
  if (r.kotlinTo && r.kotlinTo !== r.kotlinFrom) L(`- Kotlin: ${r.kotlinFrom} → ${r.kotlinTo}`);
  L();
  L("## Required versions");
  for (const x of r.requirements.rows) L(`- ${x.ok ? "✅" : "❌"} ${x.what}: current ${x.current}, needs ≥ ${x.need}${x.target !== x.need ? `, target ${x.target}` : ""}${x.note ? ` — ${x.note}` : ""}`);
  const m = r.requirements.managed;
  L(`- Managed by the target BOM (approx.): Spring Framework ${m.framework}, Security ${m.security}, Hibernate ${m.hibernate}, Flyway ${m.flyway}, Jackson ${m.jackson}; pairs with springdoc ${m.springdoc}`);
  L();
  L(`## Libraries (${r.libs.rules.length})`);
  for (const x of r.libs.rules) L(`- ${x.dep} (${x.file}) [${x.id}]: ${x.message}`);
  if (!r.libs.rules.length) L("- no known blocker in declared dependencies (transitive ones are not checked)");
  L();
  L(`## Versions pinned over the Boot BOM (${r.libs.pinned.length})`);
  for (const d of r.libs.pinned) L(`- ${d.group}:${d.artifact}:${d.version} (${d.file}) — remove the version to let Boot ${r.to} manage it, unless pinned on purpose`);
  if (!r.libs.pinned.length) L("- none");
  if (r.latest.length) {
    L();
    L(`## Latest releases (Maven Central)`);
    for (const x of r.latest) L(`- ${x.dep}: ${x.current} → ${x.latest ?? "?"}${x.latest && cmp(x.current, x.latest) < 0 ? (parse(x.latest).major > parse(x.current).major ? "  (major)" : "") : "  (up to date)"}`);
  }
  if (r.focus) {
    L();
    L(`## Library: ${r.focus.query}`);
    L(`- declared: ${r.focus.declared.length ? r.focus.declared.map((d) => `${d.group}:${d.artifact}:${d.version || "(managed)"} (${d.file})`).join(", ") : "not declared"}`);
    if (r.focus.latest) L(`- latest: ${r.focus.latest}`);
    L(`- imported in ${r.focus.importsTotal} places${r.focus.imports.length ? `: ${r.focus.imports.join(", ")}` : ""}`);
  }
  L();
  L(`## Code, config and build to change (${r.code.length} rules)`);
  for (const c of r.code) {
    L(`### ${c.kind === "removed" ? "🔴" : c.kind === "behaviour" ? "🟡" : "⚪"} [${c.tool === "kotlin" ? `Kotlin ${c.at}` : `Boot ${c.at}`}] ${c.title} — ${c.total} hit(s) in ${c.files} file(s) [${c.id}]`);
    for (const h of c.hits) L(`  - ${h.file}:${h.line}${h.test ? " (test)" : ""} \`${h.code}\``);
    if (c.total > c.hits.length) L(`  - +${c.total - c.hits.length} more`);
    L(`  Fix: ${c.fix}`);
  }
  if (!r.code.length) L("- nothing found by the rules (still read the migration guide for each step)");
  L();
  L("## Automated help (run yourself, on a branch)");
  for (const x of r.recipes) L(`- Boot ${x.line}: OpenRewrite \`${x.recipe}\``);
  if (r.usesKotlin) L("- ⚠ OpenRewrite support for Kotlin sources is limited: expect build files and Java to change, Kotlin code mostly by hand.");
  L(`- Spring Boot properties migrator: add \`org.springframework.boot:spring-boot-properties-migrator\` (runtimeOnly) for one run to log renamed keys, then remove it.`);
  L();
  L("Limits: regex reading of build files (dynamic versions, convention plugins in buildSrc and transitive dependencies are partly or not resolved); rules cover common breaking changes, not every one; nothing was compiled.");
  return out.join("\n") + "\n";
}

export function parseArgs(argv) {
  const a = { root: "", boot: "", java: "", kotlin: "", lib: "", online: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--boot") a.boot = argv[++i];
    else if (v === "--java") a.java = argv[++i];
    else if (v === "--kotlin") a.kotlin = argv[++i];
    else if (v === "--lib") a.lib = argv[++i];
    else if (v === "--online") a.online = true;
    else if (v === "--json") a.json = true;
    else if (!a.root) a.root = v;
  }
  return a;
}

export function main(argv = process.argv.slice(2), out = process.stdout, fetch = fetchText) {
  const a = parseArgs(argv);
  if (!a.root) {
    out.write("Usage: node kt-upgrade.mjs <repo> [--boot <target>] [--java <n>] [--kotlin <v>] [--lib <name>] [--online] [--json]\n");
    return 2;
  }
  const root = path.resolve(a.root);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    out.write(`Not a directory: ${root}\n`);
    return 2;
  }
  if (a.boot && !parse(a.boot)) {
    out.write(`Not a version: ${a.boot}\n`);
    return 2;
  }
  const r = analyze(root, a, fetch);
  if (!r.buildTool) {
    out.write(`No build.gradle(.kts) or pom.xml under ${root}\n`);
    return 2;
  }
  out.write(a.json ? JSON.stringify(r, null, 2) + "\n" : formatText(root, r));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
