#!/usr/bin/env node
// Read-only impact scan of a Kotlin / Spring Boot project, used by nocode-kt-ia.
// Usage: node ia-scan.mjs <project-root> --seed <seed> [--seed <seed>...] [--depth N] [--max-files N] [--json]
//        node ia-scan.mjs <project-root> --index [--json]
// Seeds:
//   OrderService            a type (class, interface, object, enum) declared in the project
//   OrderService#cancel     a function on that type: only files that call `.cancel(` and use the type
//   /api/orders             an endpoint path (prefix match on class + method mappings)
//   table:orders            a DB table: @Table/@Entity name and SQL/migration files
//   config:payment.retry    a config key: application*.yml|properties, @Value, @ConfigurationProperties
//   topic:order-created     a message topic: @KafkaListener, KafkaTemplate.send, config
//   text:anything           plain word search
// Prints, for each seed, where it is declared and every file that uses it (directly, then through
// the types in those files, up to --depth), grouped by layer, with endpoints, entities, listeners,
// jobs, clients, migrations and tests touched, and main types that no test references.
// Never writes files and never prints config values (keys only).
// Also importable: indexProject(root), resolveSeed(index, seed), trace(index, seeds, opts), formatText, main.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const IGNORE_DIRS = new Set([".git", ".gradle", ".idea", ".vscode", "build", "out", "target", "node_modules", ".kotlin", "bin"]);
const CODE_EXT = new Set([".kt", ".kts", ".java"]);
const TEXT_EXT = new Set([".kt", ".kts", ".java", ".yml", ".yaml", ".properties", ".sql", ".graphqls", ".graphql", ".gql", ".xml", ".json", ".avsc", ".proto"]);
const MAX_BYTES = 1_000_000;

const LAYER_BY_ANNOTATION = [
  ["RestController", "controller"],
  ["Controller", "controller"],
  ["ControllerAdvice", "controller"],
  ["RestControllerAdvice", "controller"],
  ["Service", "service"],
  ["Repository", "repository"],
  ["Entity", "entity"],
  ["Table", "entity"],
  ["Embeddable", "entity"],
  ["Document", "entity"],
  ["Configuration", "config"],
  ["ConfigurationProperties", "config"],
  ["EnableWebSecurity", "config"],
  ["FeignClient", "client"],
  ["HttpExchange", "client"],
  ["Component", "component"],
];
const LAYER_BY_PATH = [
  [/(^|\/)(controllers?|web|api|rest|graphql|resolvers?|handlers?)(\/|$)/i, "controller"],
  [/(^|\/)(services?|usecases?|application)(\/|$)/i, "service"],
  [/(^|\/)(repositor(y|ies)|persistence|dao)(\/|$)/i, "repository"],
  [/(^|\/)(entit(y|ies))(\/|$)/i, "entity"],
  [/(^|\/)(dtos?|requests?|responses?|payloads?)(\/|$)/i, "dto"],
  [/(^|\/)(domain|models?)(\/|$)/i, "domain"],
  [/(^|\/)(config|configuration)(\/|$)/i, "config"],
  [/(^|\/)(clients?|gateways?|integrations?|external)(\/|$)/i, "client"],
  [/(^|\/)(listeners?|consumers?|messaging|events?|kafka)(\/|$)/i, "messaging"],
  [/(^|\/)(jobs?|schedul(er|ers|ing)|batch)(\/|$)/i, "job"],
  [/(^|\/)(adapters?|infrastructure)(\/|$)/i, "adapter"],
];
export const LAYER_ORDER = ["controller", "messaging", "job", "client", "service", "domain", "dto", "repository", "entity", "adapter", "component", "config", "migration", "schema", "resource", "build", "other", "test"];

export function walk(root) {
  const out = [];
  const rec = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (IGNORE_DIRS.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) rec(full);
      else if (e.isFile() && TEXT_EXT.has(path.extname(e.name).toLowerCase())) out.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  rec(root);
  return out;
}

// Blank out comments, keep line breaks so line numbers stay right. Strings are kept (config keys live there).
export function stripComments(src) {
  let out = "";
  let i = 0;
  let inStr = false;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (inStr) {
      out += c;
      if (c === "\\") {
        out += src[i + 1] ?? "";
        i += 2;
        continue;
      }
      if (c === '"') inStr = false;
      i++;
    } else if (c === '"') {
      inStr = true;
      out += c;
      i++;
    } else if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && n === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

export function moduleOf(rel) {
  const idx = rel.indexOf("/src/");
  if (idx > 0) return rel.slice(0, idx);
  return rel.startsWith("src/") ? "." : rel.includes("/") ? rel.split("/")[0] : ".";
}

export function isTest(rel) {
  return /(^|\/)src\/(test|integrationTest|testFixtures|it)[^/]*\//.test(rel) || /(Test|Tests|IT|Spec)\.(kt|java)$/.test(rel);
}

function annotationArgs(text, name) {
  const out = [];
  const re = new RegExp(`@${name}\\s*(\\(([^)]*)\\))?`, "g");
  for (const m of text.matchAll(re)) out.push(m[2] ?? "");
  return out;
}
function firstString(args) {
  const m = /"([^"]*)"/.exec(args);
  return m ? m[1] : "";
}
function allStrings(args) {
  return [...args.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}
export function joinPath(a, b) {
  const s = `/${a}/${b}`.replace(/\/+/g, "/");
  return s.length > 1 ? s.replace(/\/$/, "") : s;
}

// Parse one Kotlin/Java source file with regexes. Good enough for impact hints, not a compiler.
export function parseCode(rel, raw) {
  const text = stripComments(raw);
  const pkg = (/^\s*package\s+([\w.]+)/m.exec(text) || [])[1] || "";
  const types = [];
  const typeRe = /^[ \t]*((?:@[\w.]+(?:\([^)]*\))?\s*)*)((?:public|internal|private|protected|abstract|open|final|sealed|data|enum|annotation|inner|value|static)\s+)*(class|interface|object|record|@interface|typealias)\s+([A-Z]\w*)/gm;
  for (const m of text.matchAll(typeRe)) {
    const at = m.index + m[0].lastIndexOf(m[3]);
    types.push({ name: m[4], kind: /enum\s+class/.test(m[0]) ? "enum" : m[3], line: text.slice(0, at).split("\n").length, entity: /@(Entity|Table|Document)\b/.test(m[1] || "") });
  }
  const annotations = new Set([...text.matchAll(/@([A-Z]\w*)/g)].map((m) => m[1]));
  let layer = "";
  for (const [a, l] of LAYER_BY_ANNOTATION) {
    if (new RegExp(`@${a}\\b`).test(text)) {
      layer = l;
      break;
    }
  }
  const hasGraphql = /@(QueryMapping|MutationMapping|SubscriptionMapping|SchemaMapping|BatchMapping|DgsQuery|DgsMutation|DgsData)\b/.test(text);
  if (hasGraphql) layer = "controller";
  if (/@(KafkaListener|RabbitListener|JmsListener|SqsListener|StreamListener)\b/.test(text) && (!layer || layer === "component" || layer === "service")) layer = "messaging";
  if (/@Scheduled\b/.test(text) && (!layer || layer === "component")) layer = "job";
  if (!layer || layer === "component") {
    if (/:\s*(JpaRepository|CrudRepository|CoroutineCrudRepository|ReactiveCrudRepository|PagingAndSortingRepository|MongoRepository|R2dbcRepository)\b/.test(text)) layer = "repository";
  }
  if (!layer || layer === "component") {
    for (const [re, l] of LAYER_BY_PATH) {
      if (re.test(rel)) {
        layer = l;
        break;
      }
    }
  }
  layer = layer || "other";

  // Endpoints: class-level @RequestMapping prefix + method mappings.
  const endpoints = [];
  const classMap = /@RequestMapping\s*\(([^)]*)\)\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*(?:(?:public|internal|open|abstract|final)\s+)*(?:class|interface)/m.exec(text);
  const prefixes = classMap ? allStrings(classMap[1]) : [];
  if (!prefixes.length) prefixes.push("");
  const lines = text.split("\n");
  const methodRe = /@(Get|Post|Put|Delete|Patch|Request)Mapping\b(\s*\(([^)]*)\))?/;
  lines.forEach((ln, i) => {
    const m = methodRe.exec(ln);
    if (!m) return;
    let verb = m[1].toUpperCase();
    const args = m[3] ?? "";
    if (verb === "REQUEST") {
      const vm = /RequestMethod\.(\w+)/.exec(args);
      verb = vm ? vm[1] : "ANY";
    }
    const subs = allStrings(args.replace(/(produces|consumes|headers|params)\s*=\s*(\[[^\]]*\]|"[^"]*")/g, ""));
    for (const p of prefixes) for (const s of subs.length ? subs : [""]) endpoints.push({ method: verb, path: joinPath(p, s), line: i + 1 });
  });
  // the class-level @RequestMapping line itself is not an endpoint
  const classLine = classMap ? text.slice(0, classMap.index).split("\n").length : -1;
  const eps = endpoints.filter((e) => !(e.line === classLine && e.method === "ANY"));
  lines.forEach((ln, i) => {
    const m = /@(Query|Mutation|Subscription|Schema|Batch)Mapping\b(\s*\(([^)]*)\))?/.exec(ln);
    if (!m) return;
    let field = firstString(m[3] ?? "");
    if (!field) {
      for (let j = i; j < Math.min(lines.length, i + 4); j++) {
        const f = /fun\s+(\w+)/.exec(lines[j]);
        if (f) {
          field = f[1];
          break;
        }
      }
    }
    eps.push({ method: `GRAPHQL ${m[1].toUpperCase()}`, path: field, line: i + 1 });
  });

  const tables = [];
  for (const a of annotationArgs(text, "Table")) {
    const n = /name\s*=\s*"([^"]+)"/.exec(a) || /^\s*"([^"]+)"/.exec(a);
    if (n) tables.push(n[1]);
  }
  const entityType = types.find((t) => t.entity) || types[0];
  if (!tables.length && /@Entity\b/.test(text) && entityType) tables.push(`(default) ${entityType.name}`);

  const topics = [];
  for (const a of annotationArgs(text, "KafkaListener")) topics.push(...allStrings((/topics\s*=\s*(\[[^\]]*\]|"[^"]*"|\{[^}]*\})/.exec(a) || [, ""])[1]));
  for (const m of text.matchAll(/\.send\s*\(\s*"([^"]+)"/g)) topics.push(m[1]);
  const configKeys = [];
  for (const m of text.matchAll(/\$\{([\w.\-\[\]]+)(?::[^}]*)?\}/g)) configKeys.push(m[1]);
  for (const a of annotationArgs(text, "ConfigurationProperties")) {
    const p = /prefix\s*=\s*"([^"]+)"/.exec(a) || /^\s*"([^"]+)"/.exec(a);
    if (p) configKeys.push(`${p[1]}.*`);
  }
  const jobs = [];
  lines.forEach((ln, i) => {
    if (/@Scheduled\b/.test(ln)) jobs.push({ line: i + 1, spec: ln.trim() });
  });
  const clients = [];
  for (const a of annotationArgs(text, "FeignClient")) clients.push(`Feign ${firstString(a) || (/name\s*=\s*"([^"]+)"/.exec(a) || [, ""])[1]}`.trim());
  if (/\bWebClient\b/.test(text)) clients.push("WebClient");
  if (/\bRestTemplate\b/.test(text)) clients.push("RestTemplate");
  if (/\bRestClient\b/.test(text)) clients.push("RestClient");
  if (/@HttpExchange\b/.test(text)) clients.push("HttpExchange");
  const transactional = /@Transactional\b/.test(text);
  const security = /SecurityFilterChain|@PreAuthorize|@Secured|@RolesAllowed|EnableWebSecurity/.test(text);
  const cache = /@(Cacheable|CacheEvict|CachePut)\b/.test(text);
  return { rel, pkg, types, annotations: [...annotations], layer, endpoints: eps, tables, topics: [...new Set(topics)], configKeys: [...new Set(configKeys)], jobs, clients: [...new Set(clients)], transactional, security, cache };
}

// Flatten simple YAML (indent-based) into dotted keys. Values are never kept.
export function yamlKeys(raw) {
  const keys = [];
  const stack = [];
  raw.split(/\r?\n/).forEach((line, i) => {
    if (/^\s*(#|$|---)/.test(line) || /^\s*-/.test(line)) return;
    const m = /^(\s*)([\w.\-"'\[\]]+)\s*:(.*)$/.exec(line);
    if (!m) return;
    const indent = m[1].length;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const k = m[2].replace(/["']/g, "");
    stack.push({ indent, k });
    keys.push({ key: stack.map((s) => s.k).join("."), line: i + 1 });
  });
  return keys;
}
export function propertiesKeys(raw) {
  const keys = [];
  raw.split(/\r?\n/).forEach((line, i) => {
    const m = /^\s*([^#!\s=:][^=:\s]*)\s*[=:]/.exec(line);
    if (m) keys.push({ key: m[1], line: i + 1 });
  });
  return keys;
}

export function classifyFile(rel) {
  const ext = path.extname(rel).toLowerCase();
  if (isTest(rel)) return "test";
  if (/(^|\/)(db\/migration|db\/changelog|migrations?|flyway|liquibase)\//i.test(rel) || ext === ".sql") return "migration";
  if (ext === ".graphqls" || ext === ".graphql" || ext === ".gql" || ext === ".avsc" || ext === ".proto") return "schema";
  if (ext === ".kts" || /(^|\/)(pom\.xml|build\.gradle)$/.test(rel)) return "build";
  if (/application[^/]*\.(ya?ml|properties)$/.test(rel) || /bootstrap[^/]*\.(ya?ml|properties)$/.test(rel)) return "config";
  return "resource";
}

export function indexProject(root) {
  const files = [];
  for (const rel of walk(root)) {
    const full = path.join(root, rel);
    let raw;
    try {
      if (fs.statSync(full).size > MAX_BYTES) continue;
      raw = fs.readFileSync(full, "utf8");
    } catch {
      continue;
    }
    const ext = path.extname(rel).toLowerCase();
    const base = { rel, module: moduleOf(rel), test: isTest(rel) };
    if (CODE_EXT.has(ext) && ext !== ".kts") {
      const p = parseCode(rel, raw);
      files.push({ ...base, ...p, layer: base.test ? "test" : p.layer, text: stripComments(raw) });
    } else {
      const layer = classifyFile(rel);
      const f = { ...base, layer, types: [], endpoints: [], tables: [], topics: [], configKeys: [], jobs: [], clients: [], text: raw };
      if (layer === "config" && /\.ya?ml$/.test(rel)) f.keys = yamlKeys(raw);
      if (layer === "config" && /\.properties$/.test(rel)) f.keys = propertiesKeys(raw);
      files.push(f);
    }
  }
  const typeIndex = new Map();
  for (const f of files) for (const t of f.types) {
    if (!typeIndex.has(t.name)) typeIndex.set(t.name, []);
    typeIndex.get(t.name).push(f);
  }
  const buildFiles = files.filter((f) => /(^|\/)(build\.gradle\.kts|build\.gradle|pom\.xml|settings\.gradle\.kts|settings\.gradle)$/.test(f.rel)).map((f) => f.rel);
  return { root, files, typeIndex, buildFiles };
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function wordHits(text, word, max = 3) {
  const re = new RegExp(`(?<![\\w$])${escapeRe(word)}(?![\\w$])`);
  const hits = [];
  text.split("\n").forEach((ln, i) => {
    if (hits.length < max && re.test(ln)) hits.push(i + 1);
  });
  return hits;
}
function countHits(text, word) {
  const re = new RegExp(`(?<![\\w$])${escapeRe(word)}(?![\\w$])`, "g");
  return (text.match(re) || []).length;
}

export function seedKind(seed) {
  const m = /^(type|table|config|topic|text|endpoint):(.+)$/.exec(seed);
  if (m) return { kind: m[1], value: m[2] };
  if (seed.startsWith("/")) return { kind: "endpoint", value: seed };
  if (/^[A-Z]\w*#\w+$/.test(seed)) return { kind: "member", value: seed };
  if (/^[A-Z]\w*$/.test(seed)) return { kind: "type", value: seed };
  return { kind: "text", value: seed };
}

// Turn a seed into: declaring files (depth 0), names to follow (types), and direct hit files.
export function resolveSeed(index, seed) {
  const { kind, value } = seedKind(seed);
  const r = { seed, kind, value, declared: [], follow: [], direct: [], note: "" };
  const addDirect = (f, lines, why) => {
    if (!r.direct.some((d) => d.file === f)) r.direct.push({ file: f, lines, why });
  };
  if (kind === "type") {
    r.declared = index.typeIndex.get(value) || [];
    r.follow = [value];
    if (!r.declared.length) r.note = "type not declared in this project (library type or typo); searched as a word";
  } else if (kind === "member") {
    const [type, fn] = value.split("#");
    r.declared = index.typeIndex.get(type) || [];
    for (const f of index.files) {
      if (r.declared.includes(f)) continue;
      const calls = wordHits(f.text, `${fn}`, 3).filter((ln) => new RegExp(`(\\.|::)${escapeRe(fn)}\\b`).test(f.text.split("\n")[ln - 1]));
      if (calls.length && countHits(f.text, type) > 0) addDirect(f, calls, `calls .${fn}(`);
    }
    for (const f of r.declared) {
      const sub = index.files.filter((g) => g !== f && supertypes(g.text).includes(type));
      for (const g of sub) addDirect(g, wordHits(g.text, type), `implements or extends ${type}`);
    }
    r.follow = [...new Set(r.direct.filter((d) => !d.file.test).flatMap((d) => d.file.types.map((t) => t.name)))];
    if (!r.declared.length) r.note = `type ${type} not declared in this project`;
  } else if (kind === "endpoint") {
    for (const f of index.files) {
      const hit = f.endpoints.filter((e) => e.path === value || e.path.startsWith(value.endsWith("/") ? value : `${value}/`) || e.path === value.replace(/\/$/, ""));
      if (hit.length) r.declared.push(f);
    }
    r.follow = [...new Set(r.declared.flatMap((f) => f.types.map((t) => t.name)))];
    for (const f of index.files) {
      if (r.declared.includes(f)) continue;
      const ls = [];
      f.text.split("\n").forEach((ln, i) => {
        if (ls.length < 3 && ln.includes(`"${value}`)) ls.push(i + 1);
      });
      if (ls.length) addDirect(f, ls, "names the path in a string (test, client or config)");
    }
    if (!r.declared.length) r.note = "no controller mapping matches this path";
  } else if (kind === "table") {
    const v = value.toLowerCase();
    for (const f of index.files) {
      if (f.tables.some((t) => t.toLowerCase() === v || t.toLowerCase() === `(default) ${v}`)) r.declared.push(f);
    }
    if (!r.declared.length) {
      // default naming: entity OrderItem -> order_item
      for (const f of index.files) {
        if (f.tables.some((t) => t.startsWith("(default) ") && snake(t.slice(10)) === v)) r.declared.push(f);
      }
    }
    r.follow = [...new Set(r.declared.flatMap((f) => (f.types.some((t) => t.entity) ? f.types.filter((t) => t.entity) : f.types).map((t) => t.name)))];
    const re = new RegExp(`(?<![\\w])${escapeRe(value)}(?![\\w])`, "i");
    for (const f of index.files) {
      if (r.declared.includes(f)) continue;
      if (f.layer === "migration" || f.layer === "test" || /\.(xml|kt|java)$/.test(f.rel)) {
        const ls = [];
        f.text.split("\n").forEach((ln, i) => {
          if (ls.length < 3 && re.test(ln) && (f.layer === "migration" || /\b(select|insert|update|delete|from|join|into|table|nativeQuery|@Query)\b/i.test(ln))) ls.push(i + 1);
        });
        if (ls.length) addDirect(f, ls, f.layer === "migration" ? "migration/SQL names the table" : "SQL or native query names the table");
      }
    }
    if (!r.declared.length) r.note = "no @Table/@Entity maps to this table";
  } else if (kind === "config") {
    for (const f of index.files) {
      const keys = (f.keys || []).filter((k) => k.key === value || k.key.startsWith(`${value}.`));
      if (keys.length) {
        r.declared.push(f);
        continue;
      }
      const ls = [];
      f.text.split("\n").forEach((ln, i) => {
        if (ls.length < 3 && (ln.includes(`\${${value}`) || ln.includes(`"${value}`) || (f.configKeys || []).some((k) => k.endsWith(".*") && value.startsWith(k.slice(0, -2)) && ln.includes(k.slice(0, -2))))) ls.push(i + 1);
      });
      if (ls.length) addDirect(f, ls, "reads the key (@Value, @ConfigurationProperties, env)");
    }
    r.follow = [...new Set(r.direct.filter((d) => !d.file.test).flatMap((d) => d.file.types.map((t) => t.name)))];
    if (!r.declared.length) r.note = "key not found in application*.yml/properties (maybe set by env or a config server)";
  } else if (kind === "topic") {
    for (const f of index.files) {
      const ls = [];
      f.text.split("\n").forEach((ln, i) => {
        if (ls.length < 3 && ln.includes(value)) ls.push(i + 1);
      });
      if (!ls.length) continue;
      if (f.topics.includes(value)) r.declared.push(f);
      else addDirect(f, ls, f.layer === "config" ? "config names the topic" : "names the topic");
    }
    r.follow = [...new Set([...r.declared, ...r.direct.map((d) => d.file)].filter((f) => !f.test).flatMap((f) => f.types.map((t) => t.name)))];
    if (!r.declared.length && !r.direct.length) r.note = "topic not found";
  } else {
    for (const f of index.files) {
      const ls = wordHits(f.text, value, 3);
      if (ls.length) addDirect(f, ls, "contains the word");
    }
    if (!r.direct.length) r.note = "word not found";
  }
  return r;
}
// Names after `class X(...) :` (Kotlin) or `extends` / `implements` (Java).
export function supertypes(text) {
  const out = [];
  const kt = /\b(?:class|object|interface)\s+\w+(?:<[^>{]*>)?(?:\s*(?:\w+\s+)?constructor)?\s*(?:\((?:[^()]|\([^()]*\))*\))?\s*:\s*([^{\n=]+)/g;
  for (const m of text.matchAll(kt)) out.push(...m[1].split(",").map((x) => x.trim().replace(/[<(].*$/, "").split(".").pop()));
  for (const m of text.matchAll(/\b(?:extends|implements)\s+([\w.,<>\s]+?)\s*\{/g)) out.push(...m[1].split(/[,\s]+/).filter((x) => /^[A-Z]/.test(x)).map((x) => x.replace(/<.*$/, "")));
  return out;
}

export function snake(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

// Breadth-first: files that use the followed type names, then the types those files declare.
export function trace(index, seeds, { depth = 2, maxFiles = 300 } = {}) {
  const resolved = seeds.map((s) => resolveSeed(index, s));
  const hits = new Map(); // rel -> {file, depth, via:Set, lines, why}
  const add = (f, d, via, lines, why) => {
    const cur = hits.get(f.rel);
    if (cur) {
      cur.via.add(via);
      if (d < cur.depth) {
        cur.depth = d;
        cur.why = why;
        cur.lines = lines;
      }
      return false;
    }
    if (hits.size >= maxFiles) return false;
    hits.set(f.rel, { file: f, depth: d, via: new Set([via]), lines, why });
    return true;
  };
  let frontier = [];
  const followed = new Set();
  for (const r of resolved) {
    for (const f of r.declared) add(f, 0, r.seed, [], "declares the seed");
    for (const d of r.direct) add(d.file, 1, r.seed, d.lines, d.why);
    for (const n of r.follow) frontier.push({ name: n, d: 1, via: r.seed });
  }
  let truncated = false;
  while (frontier.length) {
    const next = [];
    for (const { name, d, via } of frontier) {
      if (followed.has(name) || d > depth) continue;
      followed.add(name);
      const decl = new Set((index.typeIndex.get(name) || []).map((f) => f.rel));
      for (const f of index.files) {
        if (decl.has(f.rel)) continue;
        const lines = wordHits(f.text, name, 3);
        if (!lines.length) continue;
        const isNew = add(f, d, via === name ? via : `${via} → ${name}`, lines, `uses ${name}`);
        if (hits.size >= maxFiles) truncated = true;
        if (isNew && !f.test && d < depth) for (const t of f.types) next.push({ name: t.name, d: d + 1, via: `${via} → ${name}` });
      }
    }
    frontier = next;
  }
  const list = [...hits.values()].sort((a, b) => a.depth - b.depth || LAYER_ORDER.indexOf(a.file.layer) - LAYER_ORDER.indexOf(b.file.layer) || a.file.rel.localeCompare(b.file.rel));
  return { resolved, hits: list, truncated, summary: summarize(index, list) };
}

export function summarize(index, hits) {
  const files = hits.map((h) => h.file);
  const main = files.filter((f) => !f.test);
  const byLayer = {};
  for (const f of files) byLayer[f.layer] = (byLayer[f.layer] || 0) + 1;
  const modules = [...new Set(main.map((f) => f.module))].sort();
  const endpoints = main.flatMap((f) => f.endpoints.map((e) => ({ ...e, file: f.rel })));
  const entities = main.filter((f) => f.tables.length).map((f) => ({ file: f.rel, tables: f.tables }));
  const listeners = main.filter((f) => f.topics.length).map((f) => ({ file: f.rel, topics: f.topics }));
  const jobs = main.flatMap((f) => f.jobs.map((j) => ({ file: f.rel, line: j.line })));
  const clients = main.filter((f) => f.clients.length).map((f) => ({ file: f.rel, clients: f.clients }));
  const migrations = main.filter((f) => f.layer === "migration").map((f) => f.rel);
  const schemas = main.filter((f) => f.layer === "schema").map((f) => f.rel);
  const configs = main.filter((f) => f.layer === "config").map((f) => f.rel);
  const configKeys = [...new Set(main.flatMap((f) => f.configKeys))].sort();
  const flags = {
    transactional: main.filter((f) => f.transactional).map((f) => f.rel),
    security: main.filter((f) => f.security).map((f) => f.rel),
    cache: main.filter((f) => f.cache).map((f) => f.rel),
  };
  const tests = files.filter((f) => f.test).map((f) => f.rel);
  // main types with no test anywhere in the project that names them
  const testTexts = index.files.filter((f) => f.test);
  const untested = [];
  for (const f of main) {
    if (!["controller", "service", "domain", "repository", "messaging", "job", "client", "adapter", "component"].includes(f.layer)) continue;
    for (const t of f.types) {
      if (!testTexts.some((tf) => countHits(tf.text, t.name) > 0)) untested.push(`${t.name} (${f.rel})`);
    }
  }
  return { files: files.length, mainFiles: main.length, testFiles: tests.length, byLayer, modules, endpoints, entities, listeners, jobs, clients, migrations, schemas, configs, configKeys, flags, tests, untested };
}

export function sizeOf(summary) {
  const n = summary.mainFiles;
  if (n <= 5 && summary.modules.length <= 1) return "S";
  if (n <= 20 && summary.modules.length <= 2) return "M";
  return "L";
}

export function formatIndex(index) {
  const out = [];
  const files = index.files;
  const main = files.filter((f) => !f.test);
  out.push(`# Project index: ${index.root}`);
  out.push(`Build files: ${index.buildFiles.join(", ") || "none found"}`);
  out.push(`Modules: ${[...new Set(main.map((f) => f.module))].sort().join(", ")}`);
  out.push(`Files scanned: ${files.length} (${main.length} main, ${files.length - main.length} test)`);
  const byLayer = {};
  for (const f of files) byLayer[f.layer] = (byLayer[f.layer] || 0) + 1;
  out.push(`By layer: ${LAYER_ORDER.filter((l) => byLayer[l]).map((l) => `${l} ${byLayer[l]}`).join(", ")}`);
  const eps = main.flatMap((f) => f.endpoints.map((e) => `${e.method} ${e.path}  (${f.rel}:${e.line})`));
  out.push("", `## Endpoints (${eps.length})`, ...(eps.length ? eps.map((e) => `- ${e}`) : ["- none"]));
  const ents = main.filter((f) => f.tables.length).map((f) => `${f.types[0]?.name ?? "?"} → ${f.tables.join(", ")}  (${f.rel})`);
  out.push("", `## Entities (${ents.length})`, ...(ents.length ? ents.map((e) => `- ${e}`) : ["- none"]));
  const lst = main.filter((f) => f.topics.length).map((f) => `${f.topics.join(", ")}  (${f.rel})`);
  out.push("", `## Topics (${lst.length})`, ...(lst.length ? lst.map((e) => `- ${e}`) : ["- none"]));
  const jobs = main.flatMap((f) => f.jobs.map((j) => `${f.rel}:${j.line}`));
  out.push("", `## Scheduled jobs (${jobs.length})`, ...(jobs.length ? jobs.map((e) => `- ${e}`) : ["- none"]));
  const cl = main.filter((f) => f.clients.length).map((f) => `${f.clients.join(", ")}  (${f.rel})`);
  out.push("", `## Outbound clients (${cl.length})`, ...(cl.length ? cl.map((e) => `- ${e}`) : ["- none"]));
  return out.join("\n") + "\n";
}

export function formatText(index, result, { depth }) {
  const out = [];
  const s = result.summary;
  out.push(`# Impact scan: ${index.root}`);
  out.push(`Depth: ${depth}  Files hit: ${s.files} (${s.mainFiles} main, ${s.testFiles} test)  Size: ${sizeOf(s)}  Modules: ${s.modules.join(", ") || "-"}`);
  if (result.truncated) out.push("⚠ Stopped at --max-files: the list is incomplete. Narrow the seeds or lower --depth.");
  out.push("", "## Seeds");
  for (const r of result.resolved) {
    const decl = r.declared.map((f) => f.rel).join(", ") || "-";
    out.push(`- ${r.seed} [${r.kind}] declared in: ${decl}${r.direct.length ? `; direct hits: ${r.direct.length}` : ""}${r.note ? `  ⚠ ${r.note}` : ""}`);
  }
  out.push("", "## Files hit (depth 0 = declares the seed, 1 = uses it directly, 2+ = through another type)");
  let lastDepth = -1;
  for (const h of result.hits) {
    if (h.depth !== lastDepth) {
      out.push(`### depth ${h.depth}`);
      lastDepth = h.depth;
    }
    const where = h.lines.length ? `:${h.lines.join(",")}` : "";
    const via = [...h.via];
    out.push(`- [${h.file.layer}] ${h.file.rel}${where} — ${h.why} (via ${via.slice(0, 2).join("; ")}${via.length > 2 ? `; +${via.length - 2} more` : ""})`);
  }
  if (!result.hits.length) out.push("- none");
  const sec = (title, items) => out.push("", `## ${title} (${items.length})`, ...(items.length ? items.map((i) => `- ${i}`) : ["- none"]));
  sec("By layer", LAYER_ORDER.filter((l) => s.byLayer[l]).map((l) => `${l}: ${s.byLayer[l]}`));
  sec("Endpoints in hit files (API contract)", s.endpoints.map((e) => `${e.method} ${e.path}  (${e.file}:${e.line})`));
  sec("Entities / tables", s.entities.map((e) => `${e.tables.join(", ")}  (${e.file})`));
  sec("Migrations / SQL", s.migrations);
  sec("Schemas (GraphQL, Avro, Proto)", s.schemas);
  sec("Topics / listeners", s.listeners.map((e) => `${e.topics.join(", ")}  (${e.file})`));
  sec("Scheduled jobs", s.jobs.map((j) => `${j.file}:${j.line}`));
  sec("Outbound clients", s.clients.map((c) => `${c.clients.join(", ")}  (${c.file})`));
  sec("Config files", s.configs);
  sec("Config keys read by hit files (keys only)", s.configKeys);
  sec("@Transactional in hit files", s.flags.transactional);
  sec("Security in hit files", s.flags.security);
  sec("Cache annotations in hit files", s.flags.cache);
  sec("Tests that reference hit code", s.tests);
  sec("Main types no test references", s.untested);
  out.push("", "Limits: regex scan, not a compiler. Misses reflection, string-built names, other repos and consumers outside this project. Confirm by reading the files.");
  return out.join("\n") + "\n";
}

export function parseArgs(argv) {
  const a = { root: "", seeds: [], depth: 2, maxFiles: 300, json: false, index: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--seed") a.seeds.push(argv[++i]);
    else if (v.startsWith("--seed=")) a.seeds.push(v.slice(7));
    else if (v === "--depth") a.depth = Number(argv[++i]);
    else if (v === "--max-files") a.maxFiles = Number(argv[++i]);
    else if (v === "--json") a.json = true;
    else if (v === "--index") a.index = true;
    else if (!a.root) a.root = v;
    else a.seeds.push(v);
  }
  a.seeds = a.seeds.filter(Boolean);
  if (!Number.isFinite(a.depth) || a.depth < 0) a.depth = 2;
  if (!Number.isFinite(a.maxFiles) || a.maxFiles < 1) a.maxFiles = 300;
  return a;
}

const USAGE = "Usage: node ia-scan.mjs <project-root> --seed <seed> [--seed <seed>...] [--depth N] [--max-files N] [--json]\n       node ia-scan.mjs <project-root> --index [--json]\n";

export function main(argv = process.argv.slice(2), out = process.stdout) {
  const a = parseArgs(argv);
  if (!a.root || (!a.index && !a.seeds.length)) {
    out.write(USAGE);
    return 2;
  }
  const root = path.resolve(a.root);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    out.write(`Not a directory: ${root}\n`);
    return 2;
  }
  const index = indexProject(root);
  if (a.index) {
    if (a.json) {
      const main = index.files.filter((f) => !f.test);
      out.write(JSON.stringify({ root, buildFiles: index.buildFiles, modules: [...new Set(main.map((f) => f.module))].sort(), endpoints: main.flatMap((f) => f.endpoints.map((e) => ({ ...e, file: f.rel }))), entities: main.filter((f) => f.tables.length).map((f) => ({ file: f.rel, tables: f.tables })) }, null, 2) + "\n");
    } else out.write(formatIndex(index));
    return 0;
  }
  const result = trace(index, a.seeds, { depth: a.depth, maxFiles: a.maxFiles });
  if (a.json) {
    out.write(
      JSON.stringify(
        {
          root,
          depth: a.depth,
          size: sizeOf(result.summary),
          truncated: result.truncated,
          seeds: result.resolved.map((r) => ({ seed: r.seed, kind: r.kind, declared: r.declared.map((f) => f.rel), direct: r.direct.map((d) => ({ file: d.file.rel, lines: d.lines, why: d.why })), note: r.note })),
          hits: result.hits.map((h) => ({ file: h.file.rel, layer: h.file.layer, module: h.file.module, depth: h.depth, lines: h.lines, why: h.why, via: [...h.via] })),
          summary: result.summary,
        },
        null,
        2,
      ) + "\n",
    );
  } else out.write(formatText(index, result, { depth: a.depth }));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
