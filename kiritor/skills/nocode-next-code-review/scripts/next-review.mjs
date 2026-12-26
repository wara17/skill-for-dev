#!/usr/bin/env node
// Read-only review of a change in a Next.js (App or Pages Router) git repo, used by nocode-next-change-review.
// Usage: node next-review.mjs <repo> [--mode auto|branch|commit|wip|wip-only] [--base <ref>]
//                             [--commit <sha> | --commit <from>..<to>] [--app <dir>] [--json]
// Modes are the same as nocode-kt-change-review (see git-range.mjs).
// Prints: the range; changed files by kind (page, layout, route handler, server action, component, hook, ...);
// old exports touched (signature, body, removed) with importers this change did NOT update; removed
// exports still imported; routes to test (pages, route handlers, server actions reached through the
// import graph, layouts expanded to every page under them) with tests that cover them; route contract
// changes; server/client boundary findings; rendering and cache changes; middleware/proxy, next.config,
// env vars (names only) and package.json dependency changes (major bumps); tests weakened and
// coverage gates lowered or bypassed.
// Never writes files, never checks out, never prints env values.
// Also importable: parseModule, topLevelDecls, diffDecls, buildGraph, routeOf, analyze, formatText, main.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WORKTREE, git, resolveRange, changedFiles, readAt } from "./git-range.mjs";

export { WORKTREE, git, resolveRange, changedFiles, readAt };

const IGNORE = new Set(["node_modules", ".next", ".git", "out", "dist", "build", "coverage", ".turbo", ".vercel", "storybook-static", "playwright-report", "test-results"]);
const SRC = /\.(tsx?|jsx?|mjs|cjs|mts|cts)$/;
const EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];
const norm = (t) => t.replace(/\s+/g, " ").trim();
const setDiff = (a, b) => a.filter((x) => !b.includes(x));
const uniq = (a) => [...new Set(a)];

export function isTestFile(rel) {
  return /(^|\/)(__tests__|__mocks__|e2e|playwright|cypress)\//.test(rel) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel);
}

// Blank out comments and the contents of strings / template literals (keeps quotes, offsets and newlines).
// Template literal expressions ${...} keep their code. keepStrings = only comments are blanked.
export function blank(src, keepStrings = false) {
  let out = "";
  let i = 0;
  const tpl = [];
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (tpl.length && tpl[tpl.length - 1] === "str") {
      if (c === "\\") {
        out += keepStrings ? src.slice(i, i + 2) : "  ";
        i += 2;
      } else if (c === "`") {
        tpl.pop();
        out += c;
        i++;
      } else if (c === "$" && n === "{") {
        tpl.push(0);
        out += "${";
        i += 2;
      } else {
        out += keepStrings || c === "\n" ? c : " ";
        i++;
      }
      continue;
    }
    if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") {
        out += " ";
        i++;
      }
    } else if (c === "/" && n === "*") {
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
        out += src[i] === "\n" ? "\n" : " ";
        i++;
      }
      out += "  ";
      i += 2;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      const closed = src[j] === c;
      out += keepStrings ? src.slice(i, closed ? j + 1 : j) : c + " ".repeat(Math.max(0, Math.min(j, src.length) - i - 1)) + (closed ? c : "");
      i = closed ? j + 1 : j;
    } else if (c === "`") {
      tpl.push("str");
      out += c;
      i++;
    } else if (tpl.length && c === "{") {
      tpl[tpl.length - 1]++;
      out += c;
      i++;
    } else if (tpl.length && c === "}") {
      if (tpl[tpl.length - 1] === 0) tpl.pop();
      else tpl[tpl.length - 1]--;
      out += c;
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out.slice(0, src.length);
}
// Comments removed, strings kept (for import paths and directive detection).
export const stripComments = (src) => blank(src, true);

const STMT_START = /^(export|import|const|let|var|function|async|class|type|interface|enum|declare|default|abstract|@|\}|$)/;

// Top-level declarations: name, kind, exported, default, signature, full text, start/end lines.
export function topLevelDecls(src) {
  const b = blank(src);
  const decls = [];
  let depth = 0;
  let i = 0;
  const lineOf = (k) => src.slice(0, k).split("\n").length;
  while (i < b.length) {
    const atLineStart = i === 0 || b[i - 1] === "\n";
    if (depth === 0 && atLineStart) {
      const rest = b.slice(i, i + 300);
      const m =
        /^(export\s+)?(default\s+)?(?:declare\s+)?(async\s+)?function\s*\*?\s*(\w+)?\s*(?:<[^>]*>)?\s*\(/.exec(rest) ||
        /^(export\s+)?(default\s+)?()(?:abstract\s+)?class\s+(\w+)/.exec(rest) ||
        /^(export\s+)?()()(?:const|let|var)\s+(\w+)\s*(?::[^=]+)?=/.exec(rest) ||
        /^(export\s+)?()()(?:type|interface|enum)\s+(\w+)/.exec(rest) ||
        /^(export\s+)(default\s+)()(?!function|class|async)(\w*)/.exec(rest);
      if (m) {
        const end = stmtEnd(b, i);
        const text = src.slice(i, end);
        const name = m[4] || (m[2] ? "default" : "");
        const kind = /^[^\n]*?\bfunction\b/.test(rest) ? "function" : /^[^\n]*?\bclass\b/.test(rest) ? "class" : /^(export\s+)?(type|interface|enum)\b/.test(rest) ? "type" : m[2] && !/^(export\s+)?(default\s+)?(?:const|let|var)/.test(rest) ? "default" : "const";
        decls.push({ name, kind, exported: !!m[1], isDefault: !!m[2], sig: signatureOf(text, b.slice(i, end)), text: norm(text), line: lineOf(i), endLine: lineOf(end) });
        i = end;
        continue;
      }
    }
    const c = b[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth = Math.max(0, depth - 1);
    i++;
  }
  // `export { a, b as c }` and `export default name`
  for (const m of b.matchAll(/^export\s*\{([^}]*)\}(?!\s*from)/gm)) {
    for (const part of src.slice(m.index, m.index + m[0].length).replace(/^export\s*\{|\}$/g, "").split(",")) {
      const [local, alias] = part.trim().split(/\s+as\s+/);
      const d = decls.find((x) => x.name === local);
      if (d && local) {
        d.exported = true;
        if (alias && alias !== local) decls.push({ ...d, name: alias, alias: local });
      }
    }
  }
  for (const m of b.matchAll(/^export\s+default\s+(\w+)\s*;?\s*$/gm)) {
    const d = decls.find((x) => x.name === m[1]);
    if (d) decls.push({ ...d, name: "default", isDefault: true, exported: true, alias: m[1] });
  }
  return decls;
}
function stmtEnd(b, start) {
  let depth = 0;
  for (let i = start; i < b.length; i++) {
    const c = b[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") {
      depth--;
      if (depth === 0 && c === "}") {
        // a block that closes at column 0 ends a function/class unless the statement continues
        const after = b.slice(i + 1).split("\n", 1)[0];
        const next = b.slice(i + 1 + after.length + 1).split("\n", 1)[0];
        if (!/^\s*[.?:,)=>]/.test(after) && !/[,(=:>]\s*$/.test(after) && (STMT_START.test(next.trimStart()) || !next.trim()) && !/^\s*[.?:]/.test(next)) {
          return i + 1 + after.length;
        }
      }
    } else if (depth === 0 && c === ";") return i + 1;
    else if (depth === 0 && c === "\n" && i > start) {
      const prev = b.slice(start, i).trimEnd();
      const next = b.slice(i + 1).split("\n", 1)[0];
      if (!/[,(=:>{[+\-*/&|?]$/.test(prev) && STMT_START.test(next.trimStart()) && !/^\s*[.?:)\]}]/.test(next) && next.length - next.trimStart().length === 0) return i;
    }
  }
  return b.length;
}
function signatureOf(text, btext) {
  let depth = 0;
  for (let i = 0; i < btext.length; i++) {
    const c = btext[i];
    if (c === "(" || c === "[" || c === "<") depth++;
    else if (c === ")" || c === "]" || (c === ">" && btext[i - 1] !== "=")) depth--;
    else if (depth === 0 && c === "{" && i > 0) return norm(text.slice(0, i));
    else if (depth === 0 && c === "=" && btext[i + 1] === ">") return norm(text.slice(0, i + 2));
  }
  return norm(text.split("\n")[0]);
}

export function parseModule(rel, raw) {
  const code = stripComments(raw);
  const b = blank(raw);
  const head = code.replace(/^\s*(#![^\n]*\n)?/, "");
  const directive = /^\s*["']use client["']/.test(head) ? "client" : /^\s*["']use server["']/.test(head) ? "server" : "";
  const imports = [];
  const add = (spec, names, kind) => imports.push({ spec, names, kind });
  for (const m of code.matchAll(/(?:^|[;\n])\s*import\s+(type\s+)?([^'"`;]*?)\s*from\s*["']([^"']+)["']/g)) {
    const clause = m[2];
    const names = [];
    const def = /^([\w$]+)\s*(,|$)/.exec(clause.trim());
    if (def) names.push("default");
    const ns = /\*\s+as\s+([\w$]+)/.exec(clause);
    if (ns) names.push(`* as ${ns[1]}`);
    const named = /\{([^}]*)\}/.exec(clause);
    if (named) for (const p of named[1].split(",")) if (p.trim()) names.push(p.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]);
    add(m[3], names, m[1] ? "type" : "import");
  }
  for (const m of code.matchAll(/(?:^|[;\n])\s*import\s*["']([^"']+)["']/g)) add(m[1], [], "side-effect");
  for (const m of code.matchAll(/(?:^|[;\n])\s*export\s+(?:type\s+)?(\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*["']([^"']+)["']/g)) {
    const names = m[1].startsWith("*") ? ["*"] : m[1].slice(1, -1).split(",").map((p) => p.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    add(m[2], names, "re-export");
  }
  for (const m of code.matchAll(/\b(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/g)) add(m[1], ["*"], "dynamic");
  const decls = topLevelDecls(raw);
  const exports = uniq(decls.filter((d) => d.exported).map((d) => d.name));
  const env = uniq([...b.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1]).concat([...code.matchAll(/process\.env\[\s*["']([A-Z0-9_]+)["']\s*\]/g)].map((m) => m[1])));
  const routeConfig = {};
  for (const m of code.matchAll(/export\s+const\s+(dynamic|revalidate|runtime|fetchCache|preferredRegion|maxDuration|dynamicParams)\s*=\s*([^;\n]+)/g)) routeConfig[m[1]] = m[2].trim();
  const queryKeys = uniq([...code.matchAll(/queryKey\s*:\s*(\[[^\]]*\])/g)].map((m) => norm(m[1])));
  return {
    rel,
    directive,
    imports,
    decls,
    exports,
    env,
    routeConfig,
    queryKeys,
    serverApis: uniq([...b.matchAll(/\b(cookies|headers|draftMode|connection)\s*\(/g)].map((m) => m[1])),
    usesSearchParams: /\bsearchParams\b/.test(b),
    fetchCache: uniq([...code.matchAll(/\b(cache\s*:\s*["'][\w-]+["']|revalidate\s*:\s*[\w.]+|tags\s*:\s*\[[^\]]*\])/g)].map((m) => norm(m[1]))),
    revalidates: /\b(revalidatePath|revalidateTag|updateTag|refresh)\s*\(/.test(b),
    validates: /\.(safeParse|parse|parseAsync|safeParseAsync)\s*\(/.test(b),
    authCheck: /\b(auth|getSession|getServerSession|currentUser|requireUser|requireAuth|verifySession|getUser)\s*\(/.test(b),
    metadata: decls.some((d) => d.exported && (d.name === "metadata" || d.name === "generateMetadata")),
    methods: decls.filter((d) => d.exported && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(d.name)).map((d) => d.name),
    matcher: (/matcher\s*:\s*(\[[^\]]*\]|["'][^"']*["'])/.exec(code) || [])[1] ? norm(/matcher\s*:\s*(\[[^\]]*\]|["'][^"']*["'])/.exec(code)[1]) : "",
  };
}

export function readTsconfigPaths(root) {
  for (const f of ["tsconfig.json", "jsconfig.json"]) {
    const p = path.join(root, f);
    if (!fs.existsSync(p)) continue;
    try {
      const txt = stripComments(fs.readFileSync(p, "utf8")).replace(/,(\s*[}\]])/g, "$1");
      const j = JSON.parse(txt);
      const co = j.compilerOptions || {};
      return { baseUrl: co.baseUrl || ".", paths: co.paths || {} };
    } catch {
      return { baseUrl: ".", paths: {} };
    }
  }
  return { baseUrl: ".", paths: {} };
}

export function resolveSpec(spec, fromRel, files, cfg) {
  const tryPath = (p) => {
    const n = path.posix.normalize(p).replace(/^\.\//, "");
    if (files.has(n)) return n;
    for (const e of EXTS) if (files.has(n + e)) return n + e;
    for (const e of EXTS) if (files.has(`${n}/index${e}`)) return `${n}/index${e}`;
    const noExt = n.replace(/\.(js|jsx|mjs|cjs)$/, "");
    if (noExt !== n) for (const e of EXTS) if (files.has(noExt + e)) return noExt + e;
    return null;
  };
  if (spec.startsWith(".")) return tryPath(path.posix.join(path.posix.dirname(fromRel), spec));
  for (const [pattern, targets] of Object.entries(cfg.paths)) {
    const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace("*", "(.*)")}$`);
    const m = re.exec(spec);
    if (!m) continue;
    for (const t of targets) {
      const r = tryPath(path.posix.join(cfg.baseUrl, t.replace("*", m[1] ?? "")));
      if (r) return r;
    }
  }
  return null;
}

export function walk(root) {
  const out = [];
  const rec = (dir) => {
    let ents;
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents.sort((a, b) => a.name.localeCompare(b.name))) {
      if (IGNORE.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) rec(full);
      else if (SRC.test(e.name) && !e.name.endsWith(".d.ts")) out.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  rec(root);
  return out;
}

// App Router and Pages Router roots: app/, src/app/, pages/, src/pages/ (or --app <dir>).
export function routeRoots(files, appDir) {
  const has = (d) => [...files].some((f) => f.startsWith(`${d}/`));
  const app = appDir ? [appDir] : ["app", "src/app"].filter(has);
  const pages = ["pages", "src/pages"].filter(has);
  return { app, pages };
}

// What a file is in Next terms and, for entry files, the route it serves.
export function routeOf(rel, roots) {
  for (const a of roots.app) {
    if (!rel.startsWith(`${a}/`)) continue;
    const sub = rel.slice(a.length + 1);
    const m = /^(.*?)(?:\/)?(page|layout|template|loading|error|global-error|not-found|default|route|forbidden|unauthorized)\.[cm]?[jt]sx?$/.exec(sub);
    const segs = (m ? m[1] : path.posix.dirname(sub)).split("/").filter((s) => s && s !== ".");
    if (segs.some((s) => s.startsWith("_"))) return { kind: "app-private", route: "" };
    const route = "/" + segs.filter((s) => !/^\(.*\)$/.test(s) && !s.startsWith("@")).join("/");
    if (!m) return { kind: "app-colocated", route: route === "/" ? "/" : route };
    const kind = { page: "page", route: "route-handler", layout: "layout", template: "layout" }[m[2]] || "boundary";
    return { kind, file: m[2], route: route === "/" ? "/" : route };
  }
  for (const p of roots.pages) {
    if (!rel.startsWith(`${p}/`)) continue;
    const sub = rel.slice(p.length + 1).replace(/\.[cm]?[jt]sx?$/, "");
    if (/^_(app|document)$/.test(sub)) return { kind: "layout", file: sub, route: "/" };
    if (sub.startsWith("_")) return { kind: "pages-special", route: "" };
    const route = "/" + sub.replace(/(^|\/)index$/, "").replace(/^\/+/, "");
    return { kind: sub.startsWith("api/") ? "route-handler" : "page", route: route === "/" ? "/" : route.replace(/\/$/, "") };
  }
  if (/^(src\/)?(middleware|proxy)\.[cm]?[jt]s$/.test(rel)) return { kind: "middleware", route: "*" };
  if (/^(src\/)?instrumentation\.[cm]?[jt]s$/.test(rel)) return { kind: "instrumentation", route: "*" };
  return null;
}

export function kindOf(rel, mod, roots) {
  if (isTestFile(rel)) return "test";
  const r = routeOf(rel, roots);
  if (r && !["app-colocated", "app-private", "pages-special"].includes(r.kind)) return r.kind;
  if (/^next\.config\.[cm]?[jt]s$/.test(rel)) return "next-config";
  if (/(vitest|jest)\.config\.[cm]?[jt]s$/.test(rel)) return "test-config";
  if (mod?.directive === "server") return "server-action";
  if (/(^|\/)(hooks?\/|use[A-Z]\w*\.[jt]sx?$)/.test(rel)) return "hook";
  if (/\.tsx$|\.jsx$/.test(rel) || /(^|\/)components?\//.test(rel)) return mod?.directive === "client" ? "client-component" : "component";
  if (/(^|\/)(api|services?|server|lib|utils?|actions?|schemas?|config|queries)\//.test(rel)) return "lib";
  return "module";
}

export function buildGraph(root, { appDir } = {}) {
  const list = walk(root);
  const files = new Set(list);
  const cfg = readTsconfigPaths(root);
  const roots = routeRoots(files, appDir);
  const mods = new Map();
  for (const rel of list) {
    const raw = fs.readFileSync(path.join(root, rel), "utf8");
    const mod = parseModule(rel, raw);
    mod.text = raw;
    mod.kind = kindOf(rel, mod, roots);
    mod.route = routeOf(rel, roots);
    for (const im of mod.imports) im.file = resolveSpec(im.spec, rel, files, cfg);
    mods.set(rel, mod);
  }
  const importers = new Map();
  for (const m of mods.values()) for (const im of m.imports) if (im.file) {
    if (!importers.has(im.file)) importers.set(im.file, []);
    importers.get(im.file).push({ from: m.rel, names: im.names, kind: im.kind });
  }
  return { root, mods, importers, roots, cfg };
}

// Files that import `name` from `file` (directly, through re-exports, namespace or dynamic imports).
export function importersOf(graph, file, name) {
  const out = [];
  const seen = new Set();
  const visit = (f, n) => {
    for (const im of graph.importers.get(f) || []) {
      const key = `${im.from}|${n}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const uses = !n || im.names.includes(n) || im.names.includes("*") || im.names.some((x) => x.startsWith("* as ")) || (im.kind === "side-effect");
      if (!uses) continue;
      if (im.kind === "re-export") visit(im.from, n);
      out.push(im.from);
    }
  };
  visit(file, name);
  return uniq(out);
}

// Entry points (pages, route handlers, layouts, middleware, server actions) reached upward from a file.
export function entriesFrom(graph, startFiles, maxDepth = 8) {
  const res = new Map();
  let frontier = startFiles.map((f) => ({ f, d: 0 }));
  const seen = new Set(startFiles);
  while (frontier.length) {
    const next = [];
    for (const { f, d } of frontier) {
      const m = graph.mods.get(f);
      if (m && ["page", "route-handler", "layout", "middleware", "server-action", "boundary"].includes(m.kind)) {
        if (!res.has(f) || res.get(f) > d) res.set(f, d);
      }
      if (d >= maxDepth) continue;
      for (const im of graph.importers.get(f) || []) if (!seen.has(im.from)) {
        seen.add(im.from);
        next.push({ f: im.from, d: d + 1 });
      }
    }
    frontier = next;
  }
  return res;
}

export function pagesUnder(graph, layoutFile) {
  const dir = path.posix.dirname(layoutFile);
  const m = graph.mods.get(layoutFile);
  if (m?.route?.kind === "layout" && /^_(app|document)$/.test(m.route.file || "")) return [...graph.mods.values()].filter((x) => x.kind === "page" && x.route && graph.roots.pages.some((p) => x.rel.startsWith(`${p}/`))).map((x) => x.rel);
  return [...graph.mods.values()].filter((x) => (x.kind === "page" || x.kind === "route-handler") && x.rel.startsWith(`${dir}/`) && graph.roots.app.some((a) => x.rel.startsWith(`${a}/`))).map((x) => x.rel);
}

export function diffDecls(oldRaw, newRaw) {
  const a = oldRaw ? topLevelDecls(oldRaw) : [];
  const b = newRaw ? topLevelDecls(newRaw) : [];
  const out = { touched: [], added: [], removed: [] };
  for (const d of a) {
    const e = b.find((x) => x.name === d.name && x.isDefault === d.isDefault);
    if (!e) {
      out.removed.push(d);
      continue;
    }
    const kinds = [];
    if (d.sig !== e.sig) kinds.push("signature");
    if (d.text !== e.text && d.sig === e.sig) kinds.push("body");
    else if (d.text !== e.text) kinds.push("body");
    if (d.exported && !e.exported) kinds.push("unexported");
    if (kinds.length) out.touched.push({ old: d, new: e, kinds: uniq(kinds) });
  }
  for (const e of b) if (!a.some((d) => d.name === e.name && d.isDefault === e.isDefault)) out.added.push(e);
  return out;
}

const EXPECT = /\b(expect|assert)\s*[.(]/;
export function testDelta(oldRaw, newRaw) {
  const code = (t) => (t ? stripComments(t) : "");
  const count = (t) => (code(t).match(/(^|[^.\w])(it|test)(\.each\([^)]*\))?\s*\(/g) || []).length;
  const lines = (t) => code(t).split("\n").map(norm).filter((l) => EXPECT.test(l));
  const skips = (t) => (code(t).match(/\b(it|test|describe)\.(skip|only|todo)\b|\bx(it|describe|test)\s*\(/g) || []).length;
  const after = new Map();
  for (const l of lines(newRaw)) after.set(l, (after.get(l) || 0) + 1);
  const removedAsserts = [];
  for (const l of lines(oldRaw)) {
    if (after.get(l)) after.set(l, after.get(l) - 1);
    else removedAsserts.push(l);
  }
  return { testsBefore: count(oldRaw), testsAfter: count(newRaw), removedAsserts, skipsBefore: skips(oldRaw), skipsAfter: skips(newRaw) };
}

export function coverageGate(raw) {
  if (!raw) return { thresholds: {}, excludes: 0 };
  const code = stripComments(raw);
  const thresholds = {};
  for (const m of code.matchAll(/\b(lines|branches|functions|statements|THRESHOLD)\s*[:=]\s*(\d+(?:\.\d+)?)/g)) thresholds[m[1]] = Number(m[2]);
  const ex = /\bexclude\s*:\s*\[([^\]]*)\]/.exec(code);
  return { thresholds, excludes: ex ? (ex[1].match(/["'`][^"'`]+["'`]/g) || []).length : 0 };
}

export function envKeys(raw) {
  return raw ? uniq(raw.split(/\r?\n/).map((l) => (/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=/.exec(l) || [])[1]).filter(Boolean)) : [];
}

export function semverJump(a, b) {
  const p = (v) => (/(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(String(v || "")) || []).slice(1).map((x) => Number(x || 0));
  const [x1, y1, z1] = p(a);
  const [x2, y2, z2] = p(b);
  if (x1 === undefined || x2 === undefined || Number.isNaN(x1) || Number.isNaN(x2)) return "changed";
  if (x2 !== x1) return x2 > x1 ? "major" : "downgrade";
  if (y2 !== y1) return y2 > y1 ? "minor" : "downgrade";
  if (z2 !== z1) return z2 > z1 ? "patch" : "downgrade";
  return "same";
}

export function depsDiff(oldRaw, newRaw) {
  const read = (t) => {
    try {
      return JSON.parse(t || "{}");
    } catch {
      return {};
    }
  };
  const ja = read(oldRaw);
  const jb = read(newRaw);
  const a = { ...ja.dependencies, ...ja.devDependencies };
  const b = { ...jb.dependencies, ...jb.devDependencies };
  const dev = new Set([...Object.keys(ja.devDependencies || {}), ...Object.keys(jb.devDependencies || {})]);
  const out = [];
  for (const k of uniq([...Object.keys(a), ...Object.keys(b)]).sort()) {
    if (a[k] === b[k]) continue;
    const jump = !a[k] ? "added" : !b[k] ? "removed" : semverJump(a[k], b[k]);
    const loose = b[k] && /^(\*|latest|next|canary|x)$|\b(git|file|link):|github:/.test(b[k]);
    out.push({ name: k, from: a[k] || "", to: b[k] || "", jump, dev: dev.has(k), loose: !!loose, core: /^(next|react|react-dom|typescript|eslint-config-next|@next\/.+)$/.test(k) });
  }
  return out;
}

export function analyze(root, range, { appDir } = {}) {
  const files = changedFiles(root, range.from, range.to);
  const changed = new Set(files.map((f) => f.path));
  const graph = buildGraph(root, { appDir });
  const res = {
    range,
    files: [],
    oldTouched: [],
    removed: [],
    newCode: [],
    routes: { pagesAdded: [], pagesRemoved: [], handlersAdded: [], handlersRemoved: [], methodsChanged: [], actionsChanged: [], middleware: [], nextConfig: [] },
    boundary: [],
    rendering: [],
    env: { added: [], removed: [], usedNew: [] },
    deps: [],
    tests: [],
    gates: [],
    warnings: [],
  };
  for (const f of files) {
    const oldRaw = f.status === "A" ? null : readAt(root, range.from, f.old);
    const newRaw = f.status === "D" ? null : readAt(root, range.to, f.path);
    const base = path.posix.basename(f.path);
    if (base === "package.json" && !f.path.includes("node_modules")) {
      res.deps.push(...depsDiff(oldRaw, newRaw).map((d) => ({ ...d, file: f.path })));
      res.files.push({ ...f, kind: "package", existing: f.status !== "A" });
      continue;
    }
    if (/^\.env(\.[\w.-]+)?$/.test(base)) {
      const ok = envKeys(oldRaw);
      const nk = envKeys(newRaw);
      for (const k of setDiff(nk, ok)) res.env.added.push({ key: k, file: f.path });
      for (const k of setDiff(ok, nk)) res.env.removed.push({ key: k, file: f.path });
      res.files.push({ ...f, kind: "env", existing: f.status !== "A" });
      continue;
    }
    if (!SRC.test(f.path)) {
      res.files.push({ ...f, kind: /\.(css|scss|sass|less)$/.test(f.path) ? "style" : "other", existing: f.status !== "A" });
      continue;
    }
    const om = oldRaw !== null ? parseModule(f.old, oldRaw) : null;
    const nm = newRaw !== null ? parseModule(f.path, newRaw) : null;
    const roots = graph.roots;
    const kind = kindOf(f.path, nm || om, roots);
    const route = routeOf(f.path, roots);
    res.files.push({ ...f, kind, route: route?.route || "", existing: f.status !== "A" });
    if (kind === "test") {
      const d = testDelta(oldRaw, newRaw);
      const weakened = f.status === "D" || d.testsAfter < d.testsBefore || d.removedAsserts.length > 0 || d.skipsAfter > d.skipsBefore;
      if (f.status !== "A" && weakened) res.tests.push({ file: f.path, status: f.status, ...d });
      else if (f.status === "A" || d.testsAfter > d.testsBefore) res.tests.push({ file: f.path, status: f.status, ...d, added: true });
      continue;
    }
    if (kind === "test-config") {
      const a = coverageGate(oldRaw);
      const b = coverageGate(newRaw);
      const lowered = Object.keys(a.thresholds).filter((k) => (b.thresholds[k] ?? 0) < a.thresholds[k]).map((k) => `${k} ${a.thresholds[k]} → ${b.thresholds[k] ?? "removed"}`);
      if (lowered.length || b.excludes > a.excludes) res.gates.push({ file: f.path, lowered, excludesBefore: a.excludes, excludesAfter: b.excludes });
      continue;
    }
    if (kind === "next-config") res.routes.nextConfig.push({ file: f.path, status: f.status });
    if (kind === "middleware") res.routes.middleware.push({ file: f.path, status: f.status, matcherBefore: om?.matcher || "", matcherAfter: nm?.matcher || "" });
    // ignore pragmas added (coverage bypass)
    const ign = (t) => (t ? (t.match(/(v8|istanbul|c8)\s+ignore/g) || []).length : 0);
    if (ign(newRaw) > ign(oldRaw)) res.gates.push({ file: f.path, lowered: [], ignoreAdded: ign(newRaw) - ign(oldRaw) });
    // routes added / removed
    if (route && kind === "page") {
      if (f.status === "A") res.routes.pagesAdded.push({ route: route.route, file: f.path });
      if (f.status === "D") res.routes.pagesRemoved.push({ route: route.route, file: f.path });
    }
    if (route && kind === "route-handler") {
      if (f.status === "A") res.routes.handlersAdded.push({ route: route.route, file: f.path, methods: nm?.methods || [] });
      else if (f.status === "D") res.routes.handlersRemoved.push({ route: route.route, file: f.path, methods: om?.methods || [] });
      else {
        const added = setDiff(nm.methods, om.methods);
        const removed = setDiff(om.methods, nm.methods);
        if (added.length || removed.length) res.routes.methodsChanged.push({ route: route.route, file: f.path, added, removed });
      }
    }
    // declarations
    const d = diffDecls(oldRaw, newRaw);
    for (const t of d.touched) res.oldTouched.push({ file: f.path, kind, ...t });
    for (const r of d.removed) res.removed.push({ file: f.path, kind, decl: r });
    for (const a of d.added) res.newCode.push({ file: f.path, kind, decl: a, newFile: f.status === "A" });
    if (kind === "server-action" && om) {
      for (const t of d.touched.filter((x) => x.new.exported)) res.routes.actionsChanged.push({ name: t.new.name, file: f.path, kinds: t.kinds, validates: nm?.validates, authCheck: nm?.authCheck, revalidates: nm?.revalidates });
    }
    if (!nm) continue;
    // boundary
    if ((om?.directive || "") !== nm.directive) res.boundary.push({ file: f.path, issue: `directive ${om ? `'${om.directive || "none"}'` : "(new file)"} → '${nm.directive || "none"}'`, level: om && om.directive === "client" && !nm.directive ? "check" : "info" });
    if (nm.directive === "client") {
      const leaked = nm.env.filter((e) => !e.startsWith("NEXT_PUBLIC_") && e !== "NODE_ENV");
      if (leaked.length) res.boundary.push({ file: f.path, issue: `client component reads server env ${leaked.join(", ")} (undefined in the browser; a secret must never be here)`, level: "high" });
      const known = new Set(graph.mods.keys());
      const serverOnly = nm.imports.filter((im) => {
        if (/^(server-only|next\/headers|fs|node:.+|child_process|crypto|path)$/.test(im.spec)) return true;
        const target = resolveSpec(im.spec, f.path, known, graph.cfg);
        return !!target && graph.mods.get(target).imports.some((x) => x.spec === "server-only");
      });
      for (const im of serverOnly) res.boundary.push({ file: f.path, issue: `client component imports server-only module '${im.spec}'`, level: "high" });
    }
    if (nm.directive === "server") {
      for (const dcl of nm.decls.filter((x) => x.exported && x.kind !== "type")) {
        if (!/\basync\b/.test(dcl.sig) && dcl.kind === "function") res.boundary.push({ file: f.path, issue: `server action file exports non-async '${dcl.name}'`, level: "high" });
      }
      if (!nm.validates) res.boundary.push({ file: f.path, issue: "server actions: no schema validation (parse/safeParse) found", level: "check" });
      if (!nm.authCheck) res.boundary.push({ file: f.path, issue: "server actions: no auth/session check found", level: "check" });
    }
    // rendering / cache
    if (kind !== "module") {
      const dynBefore = om ? om.serverApis.length > 0 : false;
      const dynAfter = nm.serverApis.length > 0;
      if (route && (kind === "page" || kind === "layout") && dynAfter && !dynBefore) res.rendering.push({ file: f.path, change: `now calls ${nm.serverApis.join(", ")}() → route becomes dynamic`, route: route.route });
      const rcA = JSON.stringify(om?.routeConfig || {});
      const rcB = JSON.stringify(nm.routeConfig);
      if (rcA !== rcB) res.rendering.push({ file: f.path, change: `route config ${rcA} → ${rcB}`, route: route?.route || "" });
      const fcA = (om?.fetchCache || []).join(" | ");
      const fcB = nm.fetchCache.join(" | ");
      if (fcA !== fcB) res.rendering.push({ file: f.path, change: `fetch cache options [${fcA}] → [${fcB}]`, route: route?.route || "" });
      const qA = om?.queryKeys || [];
      const qB = nm.queryKeys;
      if (om && (setDiff(qA, qB).length || setDiff(qB, qA).length)) res.rendering.push({ file: f.path, change: `TanStack Query keys removed ${setDiff(qA, qB).join("; ") || "none"} added ${setDiff(qB, qA).join("; ") || "none"} (check invalidateQueries)`, route: "" });
      if (om && om.metadata !== nm.metadata) res.rendering.push({ file: f.path, change: `metadata export ${om.metadata ? "removed" : "added"}`, route: route?.route || "" });
    }
    for (const e of setDiff(nm.env, om?.env || [])) res.env.usedNew.push({ key: e, file: f.path });
  }
  if (res.deps.some((d) => d.core && d.jump === "major")) res.warnings.push("Next/React/TypeScript major version change: read the upgrade guide and run the full check (typecheck, lint, test, build).");
  if (range.to !== WORKTREE && range.to !== "HEAD") res.warnings.push("Importers are scanned on the files on disk, not on the 'to' commit.");
  if (range.to === "HEAD" && (git(root, ["status", "--porcelain"]) || "").trim()) res.warnings.push("Working tree has uncommitted changes that are on disk but not in this range; importers reflect the disk.");

  // importers of touched / removed exports
  for (const t of res.oldTouched) {
    const name = t.new.isDefault ? "default" : t.new.name;
    const imps = t.new.exported || t.old.exported ? importersOf(graph, t.file, name) : [];
    t.importers = imps.filter((x) => !isTestFile(x));
    t.testImporters = imps.filter(isTestFile);
    t.notUpdated = t.kinds.some((k) => k === "signature" || k === "unexported") ? t.importers.filter((x) => !changed.has(x)) : [];
  }
  for (const r of res.removed) {
    const name = r.decl.isDefault ? "default" : r.decl.name;
    r.stillImported = r.decl.exported ? importersOf(graph, r.file, name).filter((x) => x !== r.file) : [];
  }
  res.routesToTest = routesToTest(graph, res, changed);
  res.size = sizeOf(res);
  return res;
}

export function sizeOf(res) {
  const main = res.files.filter((f) => f.kind !== "test").length;
  const entries = new Set(res.routesToTest.map((r) => r.route)).size;
  if (main <= 5 && entries <= 3) return "S";
  if (main <= 20 && entries <= 15) return "M";
  return "L";
}

// Routes to test: entry files reached from each touched/removed export (direct = entry imports it or is it).
export function routesToTest(graph, res, changed) {
  const out = new Map();
  const tests = [...graph.mods.values()].filter((m) => m.kind === "test");
  const addEntry = (entryFile, via, certainty) => {
    const m = graph.mods.get(entryFile);
    if (!m || !m.route) return;
    const targets = m.kind === "layout" ? pagesUnder(graph, entryFile) : [entryFile];
    for (const tf of targets) {
      const tm = graph.mods.get(tf);
      if (!tm?.route) continue;
      const label = tm.kind === "route-handler" ? `${(tm.methods.length ? tm.methods : ["*"]).join(",")} ${tm.route.route}` : tm.kind === "middleware" ? "middleware (every matched route)" : `page ${tm.route.route}`;
      const cur = out.get(label);
      const c = m.kind === "layout" && tf !== entryFile ? "possible" : certainty;
      if (cur) {
        if (!cur.via.includes(via)) cur.via.push(via);
        if (c === "direct") cur.certainty = "direct";
        continue;
      }
      const routeStr = tm.route.route;
      // a test covers the route if it imports the entry file or names the route's static prefix in a string
      const prefix = routeStr.split("[")[0].replace(/\/$/, "");
      const named = (t) => prefix.length > 1 && ['"', "'", "`"].some((q) => t.text.includes(q + prefix));
      const tested = tests.filter((t) => t.imports.some((im) => im.file === tf) || named(t)).map((t) => t.rel);
      out.set(label, { label, route: routeStr, file: tf, kind: tm.kind, certainty: c, via: [via], tested, viaLayout: m.kind === "layout" && tf !== entryFile ? entryFile : "" });
    }
  };
  const items = [
    ...res.oldTouched.map((t) => ({ file: t.file, name: t.new.isDefault ? "default" : t.new.name, exported: t.new.exported || t.old.exported, label: `${t.file}#${t.new.name}` })),
    ...res.removed.map((r) => ({ file: r.file, name: r.decl.isDefault ? "default" : r.decl.name, exported: r.decl.exported, label: `${r.file}#${r.decl.name} (removed)` })),
  ];
  for (const it of items) {
    const m = graph.mods.get(it.file);
    if (m && m.route && ["page", "route-handler", "layout", "middleware"].includes(m.kind)) addEntry(it.file, it.label, "direct");
    if (!it.exported) continue;
    const direct = importersOf(graph, it.file, it.name);
    for (const d of direct) {
      const dm = graph.mods.get(d);
      if (dm && dm.route && ["page", "route-handler", "layout", "middleware"].includes(dm.kind)) addEntry(d, it.label, "direct");
    }
    for (const [e] of entriesFrom(graph, direct)) addEntry(e, it.label, "possible");
  }
  // server actions changed: the pages that import them
  for (const a of res.routes.actionsChanged) for (const [e] of entriesFrom(graph, [a.file])) addEntry(e, `${a.file}#${a.name}`, "possible");
  // middleware changed: every request it matches
  for (const mw of res.routes.middleware) if (mw.status !== "D") addEntry(mw.file, mw.file, "direct");
  return [...out.values()].sort((a, b) => (a.certainty === b.certainty ? a.label.localeCompare(b.label) : a.certainty === "direct" ? -1 : 1));
}

export function formatText(root, res) {
  const out = [];
  const L = (s = "") => out.push(s);
  const sec = (title, items) => {
    L();
    L(`## ${title} (${items.length})`);
    for (const i of items.length ? items : ["none"]) L(`- ${i}`);
  };
  L(`# Next.js change review: ${root}`);
  L(`Compared: ${res.range.label}`);
  const newF = res.files.filter((f) => !f.existing).length;
  L(`Files: ${res.files.length} (${res.files.length - newF} existing, ${newF} new${res.files.some((f) => f.untracked) ? `, ${res.files.filter((f) => f.untracked).length} untracked` : ""})  Size: ${res.size}`);
  for (const w of res.warnings) L(`⚠ ${w}`);
  sec("Changed files", res.files.map((f) => `${f.status} [${f.kind}] ${f.old && f.old !== f.path ? `${f.old} → ` : ""}${f.path}${f.route ? `  (${f.route})` : ""}${f.untracked ? " (untracked)" : ""}`));
  L();
  L(`## Old code touched (${res.oldTouched.length})`);
  if (!res.oldTouched.length) L("- none");
  for (const t of res.oldTouched) {
    L(`- ${t.new.name}${t.new.exported ? "" : " (not exported)"}  ${t.file}:${t.new.line}  changed: ${t.kinds.join(", ")}`);
    if (t.kinds.includes("signature")) L(`  before: ${t.old.sig}\n  after:  ${t.new.sig}`);
    const entry = !t.importers.length && ["page", "route-handler", "layout", "boundary", "middleware", "server-action"].includes(t.kind) ? " (entry point: see Routes to test)" : "";
    L(`  importers: ${t.importers.length}${entry}${t.notUpdated.length ? `, NOT updated in this change: ${t.notUpdated.join(", ")}` : ""}; tests that import it: ${t.testImporters.length ? t.testImporters.join(", ") : "none"}`);
  }
  sec("Removed declarations (importers still on disk would break)", res.removed.map((r) => `${r.decl.name}${r.decl.exported ? "" : " (not exported)"} (${r.file}:${r.decl.line}) — still imported by: ${r.stillImported.length ? r.stillImported.join(", ") : "none"}`));
  sec("New code", res.newCode.map((n) => `${n.decl.name}${n.decl.exported ? " (exported)" : ""}  ${n.file}:${n.decl.line}${n.newFile ? " (new file)" : ""}`));
  sec(
    "Routes to test (pages, route handlers, middleware reaching old code this change touched)",
    res.routesToTest.map((r) => `[${r.certainty}] ${r.label}  (${r.file})${r.viaLayout ? ` under layout ${r.viaLayout}` : ""} via ${r.via.slice(0, 3).join(", ")}${r.via.length > 3 ? ` +${r.via.length - 3} more` : ""} — tests: ${r.tested.length ? r.tested.join(", ") : "NONE"}`),
  );
  const rt = res.routes;
  sec("Pages added", rt.pagesAdded.map((p) => `${p.route}  (${p.file})`));
  sec("Pages removed (breaking: links and bookmarks)", rt.pagesRemoved.map((p) => `${p.route}  (${p.file})`));
  sec("Route handlers added", rt.handlersAdded.map((p) => `${p.methods.join(",") || "?"} ${p.route}  (${p.file})`));
  sec("Route handlers removed (breaking)", rt.handlersRemoved.map((p) => `${p.methods.join(",") || "?"} ${p.route}  (${p.file})`));
  sec("Route handler methods changed", rt.methodsChanged.map((p) => `${p.route}: +[${p.added.join(",")}] -[${p.removed.join(",")}]  (${p.file})`));
  sec("Server actions changed", rt.actionsChanged.map((a) => `${a.name} (${a.file}) ${a.kinds.join(", ")}; validation: ${a.validates ? "yes" : "NOT FOUND"}, auth check: ${a.authCheck ? "yes" : "NOT FOUND"}, revalidate: ${a.revalidates ? "yes" : "no"}`));
  sec("Middleware / proxy", rt.middleware.map((m) => `${m.status} ${m.file}${m.matcherBefore !== m.matcherAfter ? `  matcher ${m.matcherBefore || "(none)"} → ${m.matcherAfter || "(none)"}` : ""}`));
  sec("next.config changed", rt.nextConfig.map((m) => `${m.status} ${m.file}`));
  sec("Server / client boundary", res.boundary.map((b) => `${b.level === "high" ? "🔴" : b.level === "check" ? "🟡" : "ℹ"} ${b.file}: ${b.issue}`));
  sec("Rendering and cache", res.rendering.map((r) => `${r.file}${r.route ? ` (${r.route})` : ""}: ${r.change}`));
  sec("Env vars (names only)", [...res.env.added.map((e) => `added ${e.key} (${e.file})`), ...res.env.removed.map((e) => `removed ${e.key} (${e.file})`), ...res.env.usedNew.map((e) => `newly read ${e.key} (${e.file})`)]);
  sec("Dependencies", res.deps.map((d) => `${d.name} ${d.from || "-"} → ${d.to || "-"} [${d.jump}${d.dev ? ", dev" : ""}${d.core ? ", core" : ""}${d.loose ? ", unpinned/loose" : ""}]`));
  const weak = res.tests.filter((t) => !t.added);
  sec(
    "Tests weakened (deleted, fewer tests, assertions removed, skip/only added)",
    weak.map((t) => `${t.status} ${t.file}: tests ${t.testsBefore} → ${t.testsAfter}${t.skipsAfter > t.skipsBefore ? `; skip/only ${t.skipsBefore} → ${t.skipsAfter}` : ""}${t.removedAsserts.length ? `; removed assertions: ${t.removedAsserts.slice(0, 5).map((a) => `\`${a}\``).join(", ")}${t.removedAsserts.length > 5 ? ` +${t.removedAsserts.length - 5} more` : ""}` : ""}`),
  );
  sec("Tests added", res.tests.filter((t) => t.added).map((t) => `${t.status} ${t.file}: tests ${t.testsBefore} → ${t.testsAfter}`));
  sec("Coverage gate lowered or bypassed", res.gates.map((g) => `${g.file}: ${[...g.lowered, g.excludesAfter > g.excludesBefore ? `exclude entries ${g.excludesBefore} → ${g.excludesAfter}` : "", g.ignoreAdded ? `${g.ignoreAdded} coverage ignore pragma(s) added` : ""].filter(Boolean).join("; ")}`));
  L();
  L("Limits: regex parse, not the TypeScript compiler. Run `tsc --noEmit` (run-checks) for exact broken importers. Does not see callers outside this repo, dynamic import paths built from strings, or runtime config.");
  return out.join("\n") + "\n";
}

export function parseArgs(argv) {
  const a = { root: "", mode: "auto", base: "", commit: "", app: "", json: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--mode") a.mode = argv[++i];
    else if (v === "--base") a.base = argv[++i];
    else if (v === "--commit") a.commit = argv[++i];
    else if (v === "--app") a.app = argv[++i];
    else if (v === "--json") a.json = true;
    else if (!a.root) a.root = v;
  }
  return a;
}

const USAGE = "Usage: node next-review.mjs <repo> [--mode auto|branch|commit|wip|wip-only] [--base <ref>] [--commit <sha>|<from>..<to>] [--app <dir>] [--json]\n";

export function main(argv = process.argv.slice(2), out = process.stdout) {
  const a = parseArgs(argv);
  if (!a.root) {
    out.write(USAGE);
    return 2;
  }
  const root = path.resolve(a.root);
  const range = resolveRange(root, { mode: a.mode, base: a.base || undefined, commit: a.commit || undefined });
  if (range.error) {
    out.write(`${range.error}\n`);
    return 2;
  }
  if (range.needsChoice) {
    out.write(`NEEDS_CHOICE: branch ${range.state.branch} has ${range.state.ahead} commit(s) over ${range.base} and uncommitted changes.\nOptions: --mode wip (committed + uncommitted, recommended), --mode branch (commits only), --mode wip-only (uncommitted only)\n`);
    return 0;
  }
  if (range.nothing) {
    out.write(`NOTHING_TO_REVIEW: no difference${range.base ? ` from ${range.base}` : ""} in the chosen mode.\n`);
    return 0;
  }
  const res = analyze(root, range, { appDir: a.app || undefined });
  if (a.json) {
    const slim = (d) => ({ name: d.name, kind: d.kind, exported: d.exported, isDefault: d.isDefault, sig: d.sig, line: d.line });
    out.write(
      JSON.stringify(
        {
          ...res,
          oldTouched: res.oldTouched.map((t) => ({ file: t.file, kind: t.kind, kinds: t.kinds, old: slim(t.old), new: slim(t.new), importers: t.importers, testImporters: t.testImporters, notUpdated: t.notUpdated })),
          removed: res.removed.map((r) => ({ file: r.file, decl: slim(r.decl), stillImported: r.stillImported })),
          newCode: res.newCode.map((n) => ({ file: n.file, decl: slim(n.decl), newFile: n.newFile })),
        },
        null,
        2,
      ) + "\n",
    );
  } else out.write(formatText(root, res));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
