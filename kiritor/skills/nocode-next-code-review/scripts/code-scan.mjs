#!/usr/bin/env node
// Read-only code quality scan of a Next.js app, used by nocode-next-code-review.
// Usage: node code-scan.mjs <app-root> [--path <file|dir>[,<file|dir>...]]
//                           [--mode auto|branch|commit|wip|wip-only] [--base <ref>] [--commit <sha>|<a>..<b>]
//                           [--app <dir>] [--all] [--json]
// Scope: the whole app (default), some paths (--path), or the files of a change (--mode / --commit).
// With a change, each finding is tagged [new] (on a line the change wrote) or [existing].
// Prints: versions, scope, numbers and signs of good practice, then leads by severity with rule id and path:line.
// Every lead comes from regexes, not a compiler: the reader confirms it in the code before reporting it.
// Never writes files, never opens .env files, never prints string values that look like secrets (names only).
// Also importable: RULES, nextVersion, resolveScope, scan, formatText, parseArgs, main.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WORKTREE, git, resolveRange, changedFiles, readAt, blank, stripComments, parseModule, kindOf, isTestFile, buildGraph, importersOf } from "./next-review.mjs";

// id → [axis, default severity, what it means]. references/review-guide.md has one section per id (checked by a test).
export const RULES = {
  "token-storage": ["Security", "high", "token or credential in localStorage/sessionStorage"],
  "public-secret": ["Security", "high", "NEXT_PUBLIC_ variable whose name looks secret (it is shipped to the browser)"],
  "hardcoded-secret": ["Security", "high", "literal assigned to a name that looks secret (value not shown)"],
  "action-no-auth": ["Security", "high", "server action without a visible auth/session check"],
  "action-no-validation": ["Security", "high", "server action takes input without visible schema validation"],
  "handler-no-auth": ["Security", "medium", "state-changing route handler without a visible auth/session check"],
  "handler-no-validation": ["Security", "medium", "route handler reads the body without visible schema validation"],
  "dangerous-html": ["Security", "medium", "dangerouslySetInnerHTML"],
  "open-redirect": ["Security", "medium", "redirect target taken from the query string"],
  "post-message-star": ["Security", "medium", "postMessage to any origin (\"*\")"],
  "client-server-only": ["Server/client boundary", "high", "client component reaches a server-only module"],
  "client-env": ["Server/client boundary", "high", "client component reads an env var without NEXT_PUBLIC_"],
  "async-client-component": ["Server/client boundary", "high", "async client component"],
  "client-page": ["Server/client boundary", "medium", "whole page or layout is a client component"],
  "needless-use-client": ["Server/client boundary", "low", "'use client' without hooks, events or browser APIs"],
  "effect-fetch": ["Data and cache", "medium", "data fetched inside useEffect"],
  "self-api-fetch": ["Data and cache", "medium", "server component calls the app's own route handler"],
  "sequential-await": ["Data and cache", "medium", "independent awaits one after another (waterfall)"],
  "implicit-fetch-cache": ["Data and cache", "medium", "fetch without a cache option (cached by default before Next 15)"],
  "action-no-revalidate": ["Data and cache", "low", "server action file never revalidates or redirects"],
  "sync-params": ["Next version", "medium", "params/searchParams typed as a plain object (they are Promises from Next 15)"],
  "middleware-name": ["Next version", "low", "middleware file on Next 16+ (renamed proxy)"],
  "empty-catch": ["Error handling", "medium", "empty catch hides the error"],
  "no-error-boundary": ["Error handling", "medium", "page with no error file at its level or above"],
  "hooks-lint-off": ["React", "medium", "react-hooks lint rule disabled"],
  "component-in-component": ["React", "medium", "component defined inside another component (remounts on every render)"],
  "derived-state-effect": ["React", "medium", "effect that only sets state (value could be computed while rendering)"],
  "many-states": ["Component design", "low", "six or more useState in one component or hook"],
  "many-props": ["Component design", "low", "component with more than eight props"],
  "nested-ternary": ["Maintainability", "low", "ternary inside a ternary"],
  "index-key": ["React", "low", "array index used as key"],
  "raw-img": ["Performance", "low", "<img> instead of next/image"],
  "heavy-client-import": ["Performance", "medium", "large library imported in a client component"],
  "click-no-role": ["Accessibility", "medium", "onClick on a non-interactive element without role"],
  "img-no-alt": ["Accessibility", "medium", "image without alt"],
  "ts-suppress": ["Types", "medium", "type checking switched off (@ts-ignore / @ts-nocheck)"],
  "any-type": ["Types", "low", "`any` type"],
  "long-component": ["Maintainability", "low", "function or component over 150 lines"],
  "long-file": ["Maintainability", "low", "file over 400 lines"],
  "deep-relative-import": ["Maintainability", "low", "import that climbs three or more folders"],
  "console-log": ["Maintainability", "low", "console.log left in code"],
  "todo": ["Maintainability", "low", "TODO / FIXME"],
  "no-test-entry": ["Tests", "medium", "server action or route handler that no test imports"],
  "no-test-logic": ["Tests", "low", "hook or lib module that no test imports"],
};
const LEVELS = ["high", "medium", "low"];
const AUTH = /\b\w*(?:auth(?!or)|session)\w*\s*[(<]|\b(?:currentUser|requireUser|getUser|protect|verifyToken|verifySignature|constructEvent)\s*\(/i;
const VALIDATE = /\.(?:safeParse|parse|parseAsync|safeParseAsync|validate|validateSync)\s*\(|\bvalidate\w*\s*\(/;
const SERVER_ONLY = /^(?:server-only|next\/headers|(?:node:)?(?:fs|fs\/promises|child_process))$/;
const HIDDEN = /(?:^|\/)\.[^/]+\//; // .claude/, .github/, .storybook/: tooling, not the app
const HEAVY = /^(?:moment|moment-timezone|lodash|jquery|xlsx|three|pdfjs-dist|monaco-editor|highlight\.js|echarts)$/;

const lineAt = (s, i) => s.slice(0, i).split("\n").length;
const major = (v) => (v ? Number(v.split(".")[0]) : null);

// End index (exclusive) of the bracket opened at `open` in blanked code.
function closeOf(b, open) {
  let depth = 0;
  for (let i = open; i < b.length; i++) {
    if ("([{".includes(b[i])) depth++;
    else if (")]}".includes(b[i]) && --depth === 0) return i + 1;
  }
  return b.length;
}
// JSX opening tags: [{ name, index, attrs }], attribute expressions included.
function tags(code, b, names) {
  const out = [];
  for (const m of b.matchAll(new RegExp(`<(${names})(?=[\\s/>])`, "g"))) {
    let depth = 0;
    let i = m.index;
    for (; i < b.length; i++) {
      if (b[i] === "{") depth++;
      else if (b[i] === "}") depth--;
      else if (b[i] === ">" && depth === 0) break;
    }
    out.push({ name: m[1], index: m.index, attrs: code.slice(m.index, i) });
  }
  return out;
}

// Installed version, then lockfile (also of a parent workspace), then the declared range.
export function nextVersion(root, name = "next") {
  const read = (p) => {
    try {
      return fs.readFileSync(p, "utf8");
    } catch {
      return null;
    }
  };
  const json = (p) => {
    try {
      return JSON.parse(read(p));
    } catch {
      return null;
    }
  };
  let dir = path.resolve(root);
  for (let up = 0; up < 4; up++) {
    const inst = json(path.join(dir, "node_modules", name, "package.json"))?.version;
    if (inst) return { version: inst, source: "installed" };
    const npm = json(path.join(dir, "package-lock.json"))?.packages?.[`node_modules/${name}`]?.version;
    if (npm) return { version: npm, source: "package-lock.json" };
    const pnpm = new RegExp(`^\\s+'?/?${name}@(\\d+\\.\\d+\\.\\d+)`, "m").exec(read(path.join(dir, "pnpm-lock.yaml")) || "");
    if (pnpm) return { version: pnpm[1], source: "pnpm-lock.yaml" };
    const yarn = new RegExp(`^"?${name}@[^\\n]*:\\n\\s+version:?\\s+"?(\\d+\\.\\d+\\.\\d+)`, "m").exec(read(path.join(dir, "yarn.lock")) || "");
    if (yarn) return { version: yarn[1], source: "yarn.lock" };
    if (fs.existsSync(path.join(dir, ".git")) || path.dirname(dir) === dir) break;
    dir = path.dirname(dir);
  }
  const pkg = json(path.join(root, "package.json"));
  const decl = pkg?.dependencies?.[name] ?? pkg?.devDependencies?.[name];
  const v = /(\d+)(?:\.\d+){0,2}/.exec(decl || "");
  return v ? { version: v[0], source: `declared ${decl}` } : { version: null, source: decl ? `declared ${decl}` : "not found" };
}

// Lines written by the change, per file (path relative to the app root).
function addedLines(root, range) {
  const args = ["diff", "--relative", "-U0", "--no-color", "--no-ext-diff", "-M", "--src-prefix=a/", "--dst-prefix=b/", range.from];
  if (range.to !== WORKTREE) args.push(range.to);
  const map = new Map();
  let cur = null;
  for (const line of (git(root, args) || "").split("\n")) {
    if (line.startsWith("+++ ")) map.set(line.slice(6), (cur = new Set()));
    const h = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (h && cur) for (let i = 0; i < Number(h[2] ?? 1); i++) cur.add(Number(h[1]) + i);
  }
  return map;
}

// → { kind, label, files: Set|null (null = whole app), added: Map|null, texts: Map } or a range status / { error }.
export function resolveScope(root, graph, { paths, mode, base, commit } = {}) {
  if (paths?.length) {
    const files = new Set();
    for (const p of paths) {
      const n = path.posix.normalize(p.split(path.sep).join("/")).replace(/^\.\/|\/$/g, "");
      const hit = [...graph.mods.keys()].filter((f) => n === "." || f === n || f.startsWith(`${n}/`));
      if (!hit.length) return { error: `No source files under: ${p} (paths are relative to the app root)` };
      for (const f of hit) files.add(f);
    }
    return { kind: "path", label: paths.join(", "), files, added: null, texts: new Map() };
  }
  if (!mode && !commit) return { kind: "all", label: "whole app", files: null, added: null, texts: new Map() };
  const range = resolveRange(root, { mode: mode || "auto", base, commit });
  if (!range.from) return range;
  const lines = addedLines(root, range);
  const files = new Set();
  const added = new Map();
  const texts = new Map();
  for (const f of changedFiles(root, range.from, range.to)) {
    if (f.status === "D") continue;
    const rel = f.path;
    const text = readAt(root, range.to, rel);
    if (text === null || !/\.[cm]?[jt]sx?$/.test(rel) || rel.endsWith(".d.ts")) continue;
    files.add(rel);
    texts.set(rel, text);
    added.set(rel, f.untracked ? "all" : lines.get(rel) || new Set());
  }
  return { kind: "change", label: range.label, files, added, texts };
}

export function scan(root, { appDir, ...scopeOpts } = {}) {
  const graph = buildGraph(root, { appDir });
  const scope = resolveScope(root, graph, scopeOpts);
  if (!scope.label) return scope;
  // review the text of the compared commit, not whatever is on disk
  for (const [rel, text] of scope.texts) {
    const mod = parseModule(rel, text);
    const old = graph.mods.get(rel);
    for (const im of mod.imports) im.file = old?.imports.find((x) => x.spec === im.spec)?.file ?? null;
    graph.mods.set(rel, { ...mod, text, kind: kindOf(rel, mod, graph.roots), route: old?.route ?? null });
  }
  const next = nextVersion(root);
  const react = nextVersion(root, "react");
  const nextMajor = major(next.version);
  const findings = [];
  const inScope = [...graph.mods.values()].filter((m) => !HIDDEN.test(m.rel) && (!scope.files || scope.files.has(m.rel)) && !isTestFile(m.rel) && !/\.stories\.|\.config\.|(^|\/)(generated|__generated__|__mocks__)\//.test(m.rel));
  const add = (id, m, line, note = "") => {
    const a = scope.added?.get(m.rel);
    findings.push({ id, axis: RULES[id][0], level: RULES[id][1], file: m.rel, line, note, ...(scope.added ? { origin: a === "all" || a?.has(line) ? "new" : "existing" } : {}) });
  };
  for (const m of inScope) scanModule(m, { add, graph, nextMajor });
  const seen = new Set();
  const unique = findings.filter((f) => {
    const k = `${f.id}|${f.file}|${f.line}|${f.note}`;
    return !seen.has(k) && seen.add(k);
  });
  unique.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.id.localeCompare(b.id) || a.file.localeCompare(b.file) || a.line - b.line);
  return { root, next, react, scope: { kind: scope.kind, label: scope.label, files: inScope.length }, stats: stats(root, graph, inScope), findings: unique };
}

function scanModule(m, { add, graph, nextMajor }) {
  const raw = m.text;
  const code = stripComments(raw);
  const b = blank(raw);
  const client = m.directive === "client";
  const each = (re, src, id, note) => {
    for (const x of src.matchAll(re)) add(id, m, lineAt(src, x.index), typeof note === "function" ? note(x) : note);
  };
  const slice = (d) => ({ code: code.split("\n").slice(d.line - 1, d.endLine).join("\n"), blank: b.split("\n").slice(d.line - 1, d.endLine).join("\n") });
  const jsx = /\.[jt]sx$/.test(m.rel);
  const inApp = graph.roots.app.some((a) => m.rel.startsWith(`${a}/`));

  // security
  each(/\b(?:localStorage|sessionStorage)\.setItem\s*\(\s*[^)]*(?:token|jwt|password|credential|secret)/gi, code, "token-storage");
  each(/NEXT_PUBLIC_\w*(?:SECRET|PASSWORD|PRIVATE|TOKEN)\w*/g, code, "public-secret", (x) => x[0]);
  each(/\b(\w*(?:secret|password|api_?key|token)\w*)["']?\s*(?::\s*string\s*)?[:=]\s*["'](?=[^"'\s]*\d)(?=[^"'\s]*[a-z])[^"'\s]{16,}["']/gi, code, "hardcoded-secret", (x) => x[1]);
  each(/dangerouslySetInnerHTML/g, b, "dangerous-html");
  each(/\b(?:redirect|push|replace)\s*\(\s*(?:searchParams\b|[^()\n]*\.get\(\s*["'](?:next|redirect\w*|return\w*|callback\w*|url|to)["'])/gi, code, "open-redirect");
  each(/postMessage\s*\([^;]*?,\s*["'`]\*["'`]/g, code, "post-message-star");
  const isFn = (d) => d.exported && !d.alias && d.kind !== "type";
  if (m.directive === "server") {
    for (const d of m.decls.filter(isFn)) {
      const s = slice(d);
      if (!AUTH.test(s.blank)) add("action-no-auth", m, d.line, d.name);
      const params = /\(\s*\)/.exec(d.sig);
      if (!params && !VALIDATE.test(s.blank)) add("action-no-validation", m, d.line, d.name);
    }
    if (!m.revalidates && !/\bredirect\s*\(/.test(b)) add("action-no-revalidate", m, 1);
  }
  if (m.kind === "route-handler" && inApp) {
    for (const d of m.decls.filter((x) => isFn(x) && /^(POST|PUT|PATCH|DELETE)$/.test(x.name))) {
      const s = slice(d);
      if (!AUTH.test(s.blank)) add("handler-no-auth", m, d.line, d.name);
      if (/\.(?:json|formData|text)\s*\(\s*\)/.test(s.blank) && !VALIDATE.test(s.blank)) add("handler-no-validation", m, d.line, d.name);
    }
  }

  // server / client boundary
  if (client) {
    each(/process\.env\.(?!NEXT_PUBLIC_|NODE_ENV\b)([A-Z0-9_]+)/g, b, "client-env", (x) => x[1]);
    const chain = serverOnlyChain(graph, m);
    if (chain) add("client-server-only", m, 1, chain.join(" → "));
    if (jsx) for (const d of m.decls) if (/^[A-Z]/.test(d.name) && !d.alias && /\basync\b/.test(d.sig)) add("async-client-component", m, d.line, d.name);
    if (inApp && (m.kind === "page" || m.kind === "layout")) add("client-page", m, 1);
    const thirdParty = m.imports.some((i) => i.kind !== "type" && !i.file && !/^(?:react|next)(?:\/|$)|^[.@~]\//.test(i.spec));
    if (jsx && !thirdParty && !/\buse(?:[A-Z]\w*)?\s*[(<]|\bon[A-Z]\w*\s*=|\b(?:window|document|navigator|localStorage|createContext)\b|\bextends\b/.test(b)) add("needless-use-client", m, 1);
    for (const i of m.imports) if (i.kind === "import" && HEAVY.test(i.spec)) add("heavy-client-import", m, lineAt(code, Math.max(0, code.search(new RegExp(`from\\s*["']${i.spec.replace(/\./g, "\\.")}["']`)))), i.spec);
  }

  // component and hook design
  for (const d of m.decls.filter((x) => !x.alias && x.kind !== "type")) {
    const s = slice(d);
    const states = (s.blank.match(/\buseState\s*[(<]/g) || []).length;
    if (states >= 6) add("many-states", m, d.line, `${d.name} (${states})`);
    if (!jsx || !/^[A-Z]/.test(d.name)) continue;
    const props = /\(\s*\{([^}]*)\}/.exec(d.sig)?.[1].split(",").filter((x) => x.trim()).length ?? 0;
    if (props > 8) add("many-props", m, d.line, `${d.name} (${props})`);
    for (const x of s.blank.matchAll(/\n[ \t]+(?:const\s+([A-Z][a-z]\w*)\s*=\s*(?:\([^)]*\)|\w+)\s*=>|function\s+([A-Z][a-z]\w*)\s*\()/g)) add("component-in-component", m, d.line + lineAt(s.blank, x.index), `${x[1] || x[2]} in ${d.name}`);
  }
  each(/\buse(?:Layout)?Effect\s*\(\s*\(\)\s*=>\s*\{\s*(?:if\s*\([^{};]*\)\s*)?(?:set(?!Timeout|Interval)[A-Z]\w*\([^;{}]*\);?\s*)+\}\s*,\s*\[\s*[^\]\s]/g, b, "derived-state-effect");
  each(/\s\?\s[^;{}?]*\s:\s[^;{}?:]*\s\?\s[^;{}?]*\s:\s/g, b.replace(/^.*\bextends\b.*$/gm, (l) => " ".repeat(l.length)), "nested-ternary");

  // data and cache
  for (const x of b.matchAll(/\buse(?:Layout)?Effect\s*\(/g)) {
    const body = code.slice(x.index, closeOf(b, x.index + x[0].length - 1));
    if (/\bfetch\s*\(|\baxios\b|\b(?:api|http|client)\w*\.(?:get|post|put|patch|delete)\s*[(<]/i.test(body)) add("effect-fetch", m, lineAt(b, x.index));
  }
  if (!client && inApp && ["page", "layout"].includes(m.kind)) each(/\bfetch\s*\(\s*["'`](?:\$\{[^}]*\}|https?:\/\/localhost:\d+)?\/api\//g, code, "self-api-fetch");
  if (!client && nextMajor && nextMajor < 15 && inApp && m.kind !== "route-handler") {
    for (const x of b.matchAll(/\bfetch\s*\(/g)) {
      const call = b.slice(x.index, closeOf(b, x.index + x[0].length - 1));
      if (!/\b(?:cache|revalidate|tags)\b/.test(call)) add("implicit-fetch-cache", m, lineAt(b, x.index));
    }
  }
  const lines = code.split("\n");
  const aw = (l) => /^\s*const\s+(\{[^}]*\}|\[[^\]]*\]|\w+)\s*(?::[^=]+)?=\s*await\s+(.+)$/.exec(l || "");
  for (let i = 0; i + 1 < lines.length; i++) {
    const p = aw(lines[i]);
    const q = aw(lines[i + 1]);
    if (!p || !q) continue;
    const cheap = (s) => /^(?:params|searchParams|props\.|cookies\(|headers\(|connection\(|draftMode\(|import\()/.test(s) || AUTH.test(s);
    const names = p[1].match(/\w+/g) || [];
    if (!cheap(p[2]) && !cheap(q[2]) && !names.some((n) => new RegExp(`\\b${n}\\b`).test(q[2]))) add("sequential-await", m, i + 2);
  }

  // version
  if (nextMajor >= 15 && inApp && ["page", "layout", "route-handler"].includes(m.kind) && !client) {
    for (const d of m.decls.filter((x) => !x.alias)) if (/\b(?:params|searchParams)\??\s*:\s*\{/.test(d.kind === "type" ? d.text : d.sig)) add("sync-params", m, d.line, d.name);
  }
  if (nextMajor >= 16 && /^(?:src\/)?middleware\.[cm]?[jt]s$/.test(m.rel)) add("middleware-name", m, 1);

  // errors
  each(/\bcatch\s*(?:\([^)]*\)\s*)?\{\s*\}|\.catch\s*\(\s*\(\s*\w*\s*\)\s*=>\s*\{\s*\}\s*\)/g, b, "empty-catch");
  if (inApp && m.kind === "page") {
    const root = graph.roots.app.find((a) => m.rel.startsWith(`${a}/`));
    let dir = path.posix.dirname(m.rel);
    let ok = false;
    for (;;) {
      if ([".tsx", ".jsx", ".ts", ".js"].some((e) => graph.mods.has(`${dir}/error${e}`) || (dir === root && graph.mods.has(`${dir}/global-error${e}`)))) ok = true;
      if (ok || dir === root) break;
      dir = path.posix.dirname(dir);
    }
    if (!ok) add("no-error-boundary", m, 1, m.route?.route);
  }

  // react, performance, accessibility
  each(/eslint-disable[^\n]*react-hooks\/[\w-]+/g, raw, "hooks-lint-off");
  if (jsx) {
    each(/\bkey=\{\s*(?:(?:i|idx|index)\s*(?:\.toString\(\)\s*)?|`[^`]*\$\{\s*(?:i|idx|index)\s*\}[^`]*`\s*|String\(\s*(?:i|idx|index)\s*\)\s*)\}/g, code, "index-key");
    for (const t of tags(code, b, "img|Image")) {
      if (t.name === "img") add("raw-img", m, lineAt(b, t.index));
      if (!/\balt\s*=|\{\s*\.\.\./.test(t.attrs)) add("img-no-alt", m, lineAt(b, t.index));
    }
    for (const t of tags(code, b, "div|span|li|td|tr|p|section|article")) if (/\bonClick\s*=/.test(t.attrs) && !/\brole\s*=/.test(t.attrs)) add("click-no-role", m, lineAt(b, t.index), `<${t.name}>`);
  }

  // types and maintainability
  each(/@ts-(?:ignore|nocheck)\b/g, raw, "ts-suppress");
  if (/\.[cm]?tsx?$/.test(m.rel)) each(/(?::\s*|\bas\s+|<|,\s*)any\b(?=\s*(?:[;,)>=\]\[|&{}]|$))/gm, b, "any-type");
  for (const d of m.decls) if (!d.alias && d.kind !== "type" && d.endLine - d.line + 1 > 150) add("long-component", m, d.line, `${d.name} (${d.endLine - d.line + 1} lines)`);
  const n = raw.trimEnd().split("\n").length;
  if (n > 400) add("long-file", m, 1, `${n} lines`);
  each(/from\s*["'](?:\.\.\/){3,}/g, code, "deep-relative-import");
  each(/\bconsole\.log\s*\(/g, b, "console-log");
  each(/\b(?:TODO|FIXME)\b/g, raw, "todo");

  // tests
  const names = m.exports.filter((e) => m.decls.some((d) => d.name === e && d.kind !== "type"));
  if (names.length && ["server-action", "route-handler", "hook", "lib"].includes(m.kind) && !importersOf(graph, m.rel, "").some(isTestFile)) add(["server-action", "route-handler"].includes(m.kind) ? "no-test-entry" : "no-test-logic", m, 1, m.route?.kind === "route-handler" ? `${m.methods.join(",")} ${m.route.route}`.trim() : "");
}

// Import path from a client module to one that only works on the server. 'use server' files are a legal crossing.
function serverOnlyChain(graph, start) {
  const queue = [[start.rel]];
  const seen = new Set([start.rel]);
  while (queue.length) {
    const chain = queue.shift();
    const m = graph.mods.get(chain[chain.length - 1]);
    const direct = m.imports.find((i) => i.kind !== "type" && SERVER_ONLY.test(i.spec));
    if (direct) return [...chain, direct.spec];
    for (const i of m.imports) {
      if (i.kind === "type" || !i.file || seen.has(i.file)) continue;
      seen.add(i.file);
      if (graph.mods.get(i.file).directive !== "server") queue.push([...chain, i.file]);
    }
  }
  return null;
}

function stats(root, graph, mods) {
  const n = (f) => mods.filter(f).length;
  const has = (re) => n((m) => re.test(stripComments(m.text)));
  let strict = "no tsconfig";
  try {
    strict = /"strict"\s*:\s*true/.test(stripComments(fs.readFileSync(path.join(root, "tsconfig.json"), "utf8"))) ? "on" : "not set here (check `extends`)";
  } catch {
    /* JavaScript project */
  }
  return {
    pages: n((m) => m.kind === "page"),
    routeHandlers: n((m) => m.kind === "route-handler"),
    serverActionFiles: n((m) => m.directive === "server"),
    clientFiles: n((m) => m.directive === "client"),
    testFilesInApp: [...graph.mods.keys()].filter((f) => isTestFile(f) && !HIDDEN.test(f)).length,
    tsStrict: strict,
    good: {
      "server-only guard": has(/import\s*["']server-only["']/),
      "schema validation (parse/safeParse)": n((m) => m.validates),
      "auth/session check": has(AUTH),
      "error/not-found/loading files": n((m) => m.kind === "boundary"),
      "Suspense": has(/<Suspense\b/),
      "parallel fetch (Promise.all)": has(/\bPromise\.all(?:Settled)?\s*\(/),
      "next/image": has(/from\s*["']next\/image["']/),
      "next/dynamic or lazy": has(/from\s*["']next\/dynamic["']|\blazy\s*\(/),
      "metadata": n((m) => m.metadata),
      "revalidate after mutation": n((m) => m.revalidates),
    },
  };
}

export function formatText(r, { all = false, cap = 8 } = {}) {
  const o = [];
  o.push("# Next.js code scan", "", `- Scope: ${r.scope.label} (${r.scope.files} source files, tests and config excluded)`);
  o.push(`- next: ${r.next.version ?? "unknown"} (${r.next.source}) · react: ${r.react.version ?? "unknown"} (${r.react.source}) · TypeScript strict: ${r.stats.tsStrict}`);
  if (!r.next.version) o.push("- ⚠️ Next version unknown: version rules skipped (sync-params, implicit-fetch-cache, middleware-name). Ask the user.");
  const s = r.stats;
  o.push(`- In scope: ${s.pages} pages, ${s.routeHandlers} route handlers, ${s.serverActionFiles} server action files, ${s.clientFiles} 'use client' files · test files in the app: ${s.testFilesInApp}`);
  o.push("", "## Signs of good practice (files; read before praising)", "");
  for (const [k, v] of Object.entries(s.good)) o.push(`- ${k}: ${v}`);
  o.push("", "## Leads (confirm each in the code)");
  if (!r.findings.length) o.push("", "None. Regexes found nothing; the reading steps still apply.");
  for (const lv of LEVELS) {
    const list = r.findings.filter((f) => f.level === lv);
    if (!list.length) continue;
    o.push("", `### ${lv} (${list.length})`);
    for (const id of new Set(list.map((f) => f.id))) {
      // lines written by the change first, so the cap never hides them behind old problems
      const fs_ = list.filter((f) => f.id === id).sort((a, b) => (a.origin === "existing") - (b.origin === "existing"));
      o.push("", `**${id}** [${RULES[id][0]}] ${RULES[id][2]} (${fs_.length})`);
      for (const f of all ? fs_ : fs_.slice(0, cap)) o.push(`- ${f.origin ? `[${f.origin}] ` : ""}${f.file}:${f.line}${f.note ? ` ${f.note}` : ""}`);
      if (!all && fs_.length > cap) o.push(`- …(+${fs_.length - cap}, use --all)`);
    }
  }
  return o.join("\n") + "\n";
}

export function parseArgs(argv) {
  const a = { root: ".", opts: {}, json: false, all: false };
  const value = { "--mode": "mode", "--base": "base", "--commit": "commit", "--app": "appDir", "--path": "paths" };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--json") a.json = true;
    else if (x === "--all") a.all = true;
    else if (value[x]) {
      if (argv[i + 1] === undefined) return { error: `${x} needs a value` };
      const v = argv[++i];
      if (x === "--path") (a.opts.paths ??= []).push(...v.split(",").map((p) => p.trim()).filter(Boolean));
      else a.opts[value[x]] = v;
    } else if (x.startsWith("--")) return { error: `Unknown option: ${x}` };
    else a.root = x;
  }
  return a;
}

export function main(argv = process.argv.slice(2), out = process.stdout) {
  const a = parseArgs(argv);
  if (a.error) return out.write(`${a.error}\n`), 2;
  if (!fs.existsSync(path.join(a.root, "package.json"))) return out.write(`package.json not found in ${a.root}: pass the Next app folder\n`), 2;
  const r = scan(a.root, a.opts);
  if (r.error) return out.write(`ERROR: ${r.error}\n`), 2;
  if (r.needsChoice) return out.write(`NEEDS_CHOICE: uncommitted changes and ${r.state.ahead} commit(s) ahead of ${r.base}. Pass --mode ${r.options.join(" | ")}\n`), 3;
  if (r.nothing) return out.write("NOTHING_TO_REVIEW: no change in this range. Drop --mode to review the whole app.\n"), 0;
  out.write(a.json ? `${JSON.stringify(r, null, 2)}\n` : formatText(r, { all: a.all }));
  return 0;
}

/* node:coverage ignore next */
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
