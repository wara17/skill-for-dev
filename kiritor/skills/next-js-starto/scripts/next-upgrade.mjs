#!/usr/bin/env node
// Read-only upgrade planning for Next.js apps (App or Pages Router), used by nocode-next-upgrade-plan.
// Usage: node next-upgrade.mjs <app-root> [--next <target major>] [--react <major>] [--node <version>] [--lib <package>]
//                              [--online] [--json]
// Prints: current Next / React / TypeScript / Node (from package.json, the lockfile, .nvmrc, engines, Dockerfile, CI)
// and package manager; the target and the steps (one major at a time); Node, React and TypeScript the target needs;
// library rules that fire (blockers, required majors, packages that must follow Next); with --online, for every
// dependency, whether the installed and the latest version accept the target React/Next in peerDependencies; code,
// config, package and file-tree lines that hit a breaking, behaviour or deprecated change; official codemods.
// Never edits, installs or builds anything.
// Also importable: inventory, planSteps, requirements, checkLibs, peerCheck, scanCode, analyze, formatText, main.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse, cmp, satisfies, fetchText } from "./versions.mjs";
import { NEXT, LIB_RULES, CODE_RULES, CODEMODS, lookupNext } from "./next-rules.mjs";

const IGNORE = new Set(["node_modules", ".next", ".git", "out", "dist", "build", "coverage", ".turbo", ".vercel", "storybook-static"]);
const SRC = /\.(tsx?|jsx?|mjs|cjs|mts|cts)$/;
const uniq = (a) => [...new Set(a)];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const lineAt = (text, idx) => text.slice(0, idx).split("\n").length;
const major = (v) => (parse(v) ? parse(v).major : 0);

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

// Installed version of a package from whichever lockfile exists.
export function lockedVersion(lock, name) {
  if (!lock) return "";
  if (lock.kind === "npm") return lock.json?.packages?.[`node_modules/${name}`]?.version || lock.json?.dependencies?.[name]?.version || "";
  const n = esc(name);
  const res = {
    yarn: [new RegExp(`^"?${n}@[^\\n]*:\\n\\s+version:?\\s+"?([^"\\n]+)`, "m")],
    pnpm: [new RegExp(`\\n\\s+['"]?${n}['"]?:\\n\\s+specifier:[^\\n]*\\n\\s+version:\\s+['"]?(\\d[^\\s('"]*)`), new RegExp(`\\n\\s+['"]?/?${n}@(\\d[^:('"\\s]*)`)],
    bun: [new RegExp(`"${n}":\\s*\\[\\s*"${n}@(\\d[^"]*)"`)],
  }[lock.kind];
  for (const re of res) {
    const m = re.exec(lock.text);
    if (m) return m[1];
  }
  return "";
}

export function inventory(root) {
  const files = walk(root);
  const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
  const pkg = JSON.parse(read("package.json"));
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const dev = new Set(Object.keys(pkg.devDependencies || {}));
  let lock = null;
  if (files.includes("package-lock.json")) lock = { kind: "npm", file: "package-lock.json", json: JSON.parse(read("package-lock.json")) };
  else if (files.includes("pnpm-lock.yaml")) lock = { kind: "pnpm", file: "pnpm-lock.yaml", text: read("pnpm-lock.yaml") };
  else if (files.includes("yarn.lock")) lock = { kind: "yarn", file: "yarn.lock", text: read("yarn.lock") };
  else if (files.includes("bun.lock")) lock = { kind: "bun", file: "bun.lock", text: read("bun.lock") };
  const packages = Object.entries(deps).map(([name, range]) => ({ name, range, installed: lockedVersion(lock, name), dev: dev.has(name) }));
  const node = [];
  const add = (version, file, how) => version && node.push({ version, file, how });
  if (pkg.engines?.node) add(pkg.engines.node.replace(/^[^\d]*/, ""), "package.json", "engines");
  for (const f of [".nvmrc", ".node-version"]) if (files.includes(f)) add(read(f).trim().replace(/^v/, ""), `${f}:1`, f);
  if (files.includes(".tool-versions")) {
    const t = read(".tool-versions");
    const m = /^nodejs\s+(\S+)/m.exec(t);
    if (m) add(m[1], `.tool-versions:${lineAt(t, m.index)}`, "asdf");
  }
  for (const f of files.filter((x) => /(^|\/)Dockerfile[\w.-]*$/.test(x))) {
    const t = read(f);
    for (const m of t.matchAll(/FROM\s+(?:\S+\/)?node:(\d+(?:\.\d+)*)/gi)) add(m[1], `${f}:${lineAt(t, m.index)}`, "docker");
  }
  for (const f of files.filter((x) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(x))) {
    const t = read(f);
    for (const m of t.matchAll(/node-version:\s*\[?\s*['"]?(\d+(?:\.\d+)*)/g)) add(m[1], `${f}:${lineAt(t, m.index)}`, "ci");
  }
  const appDir = ["app", "src/app"].find((d) => files.some((f) => f.startsWith(`${d}/`))) || "";
  const pagesDir = ["pages", "src/pages"].find((d) => files.some((f) => f.startsWith(`${d}/`) && SRC.test(f))) || "";
  const config = files.find((f) => /^next\.config\.(js|mjs|cjs|ts|mts)$/.test(f)) || "";
  const ver = (name) => { const p = packages.find((x) => x.name === name); return p ? p.installed || (p.range.match(/\d+(\.\d+){0,2}/) || [""])[0] : ""; };
  return { pkg, packages, lock, node, appDir, pagesDir, config, files, packageManager: pkg.packageManager || (lock ? lock.kind : ""), next: ver("next"), react: ver("react"), typescript: ver("typescript") };
}

export function planSteps(from, to) {
  const out = [];
  for (let m = from + 1; m <= to; m++) out.push(m);
  return out.length ? out : [to];
}

export function requirements(inv, to, reactTo, nodeTarget) {
  const want = lookupNext(to) || {};
  const rows = [];
  const nodeMin = inv.node.map((n) => n.version).sort(cmp)[0] || "";
  const need = nodeTarget && cmp(nodeTarget, want.node) > 0 ? nodeTarget : want.node;
  rows.push({ what: "Node.js", current: nodeMin || "?", need, ok: !!nodeMin && cmp(nodeMin, need) >= 0, note: uniq(inv.node.map((n) => major(n.version))).length > 1 ? "different Node versions in different files: align them" : !nodeMin ? "no .nvmrc / engines / Dockerfile / CI version found" : "" });
  const reactNeed = inv.appDir ? `${reactTo}` : `${Math.min(reactTo, major(want.reactPages || want.react))}`;
  rows.push({ what: "React", current: inv.react || "?", need: reactNeed, ok: !!inv.react && major(inv.react) >= major(reactNeed), note: !inv.appDir && want.reactPages ? `Pages Router only: React ${want.reactPages} still works with Next ${to}` : "" });
  if (inv.typescript || inv.files.some((f) => /\.tsx?$/.test(f))) rows.push({ what: "TypeScript", current: inv.typescript || "?", need: want.ts, ok: !!inv.typescript && cmp(inv.typescript, want.ts) >= 0, note: "" });
  return rows;
}

export function checkLibs(inv, from, to, reactFrom, reactTo) {
  const has = (n) => inv.packages.some((p) => p.name === n);
  const need = lookupNext(to) || {};
  const out = [];
  for (const p of inv.packages) for (const r of LIB_RULES) {
    if (!r.match.test(p.name)) continue;
    const msg = r.check({ name: p.name, version: p.installed || p.range, from, to, reactFrom, reactTo, has, appRouter: !!inv.appDir, major, needTs: need.ts, lt: (a, b) => cmp(a, b) < 0 });
    if (msg) out.push({ id: r.id, pkg: `${p.name}@${p.installed || p.range}`, message: msg });
  }
  return out;
}

// For each dependency: do the installed and the latest version accept the target React / Next in peerDependencies?
export function peerCheck(inv, targets, fetch = fetchText, limit = 40) {
  const skip = /^(next|react|react-dom|typescript|@types\/.*|eslint.*|prettier.*|@next\/.*)$/;
  const res = [];
  for (const p of inv.packages.filter((x) => !skip.test(x.name)).slice(0, limit)) {
    const get = (v) => {
      const t = fetch(`https://registry.npmjs.org/${p.name.replace("/", "%2F")}/${v}`);
      try {
        return t ? JSON.parse(t) : null;
      } catch {
        return null;
      }
    };
    const latest = get("latest");
    if (!latest) {
      res.push({ name: p.name, installed: p.installed, latest: null, status: "unknown" });
      continue;
    }
    const peersOk = (doc) => Object.entries(targets).every(([dep, v]) => !doc.peerDependencies?.[dep] || satisfies(v, doc.peerDependencies[dep]));
    const peerText = (doc) => Object.keys(targets).filter((d) => doc.peerDependencies?.[d]).map((d) => `${d} ${doc.peerDependencies[d]}`).join(", ");
    const relevant = Object.keys(targets).some((d) => latest.peerDependencies?.[d]);
    // Without a lockfile, judge the lowest version the range allows ("^10.1" → 10.1.0).
    const low = (p.range.match(/\d+(\.\d+){0,2}/) || [""])[0].split(".").filter(Boolean);
    const have = p.installed || (low.length ? [...low, "0", "0"].slice(0, 3).join(".") : "");
    const cur = have && have !== latest.version ? get(have) : latest;
    const curOk = cur ? peersOk(cur) : null;
    const status = !relevant && !(cur && Object.keys(targets).some((d) => cur.peerDependencies?.[d])) ? "no-peer" : !cur ? (peersOk(latest) ? "latest-ok" : "blocked") : curOk ? "ok" : peersOk(latest) ? "upgrade" : "blocked";
    res.push({ name: p.name, installed: p.installed || p.range, latest: latest.version, status, peers: cur ? peerText(cur) : "", latestPeers: peerText(latest) });
  }
  return res;
}

const isEntry = (rel) => /(^|\/)(page|layout|template|default|route|not-found|error|opengraph-image|twitter-image|icon|sitemap)\.[cm]?[jt]sx?$/.test(rel);

export function scanCode(inv, root, from, to, reactFrom, reactTo, max = 8) {
  const res = [];
  const texts = new Map();
  const text = (rel) => {
    if (!texts.has(rel)) texts.set(rel, fs.readFileSync(path.join(root, rel), "utf8"));
    return texts.get(rel);
  };
  const code = inv.files.filter((f) => SRC.test(f) && !/^next\.config\./.test(f) && !/(^|\/)(node_modules|\.next)\//.test(f));
  for (const r of CODE_RULES) {
    const applies = r.react ? reactFrom < r.at && reactTo >= r.at : (from < r.at || (r.alsoUntil && from < r.alsoUntil)) && to >= r.at;
    if (!applies) continue;
    const hits = [];
    if (r.files === "tree") {
      if (r.slotCheck) {
        const slots = uniq(inv.files.filter((f) => inv.appDir && f.startsWith(`${inv.appDir}/`) && r.re.test(`/${f}`)).map((f) => f.slice(0, f.search(/\/@[\w-]+\//) + 1) + f.slice(f.search(/\/@[\w-]+\//) + 1).split("/")[0]));
        for (const s of slots) if (!inv.files.some((f) => new RegExp(`^${esc(s)}/default\\.[cm]?[jt]sx?$`).test(f))) hits.push({ file: s, line: 0, code: "no default.tsx" });
      } else for (const f of inv.files) if (r.re.test(f)) hits.push({ file: f, line: 1, code: f });
    } else {
      const targets = r.files === "package" ? ["package.json"] : r.files === "config" ? (inv.config ? [inv.config] : []) : code;
      for (const rel of targets) {
        if (r.appOnly && !(inv.appDir && rel.startsWith(`${inv.appDir}/`))) continue;
        if (r.entryOnly && !isEntry(rel)) continue;
        if (r.routeOnly && !/(^|\/)route\.[cm]?[jt]sx?$/.test(rel)) continue;
        const t = text(rel);
        if (r.serverOnly && /^\s*["']use client["']/m.test(t)) continue;
        if (r.unless && r.unless.test(t)) continue;
        const g = new RegExp(r.re.source, r.re.flags + "g");
        for (const m of t.matchAll(g)) {
          const l = lineAt(t, m.index);
          hits.push({ file: rel, line: l, code: t.split("\n")[l - 1].trim().slice(0, 140) });
          if (r.files === "code" && ["n15-fetch-cache", "n15-get-route-cache"].includes(r.id)) break;
        }
      }
    }
    if (hits.length) res.push({ ...r, re: undefined, unless: undefined, hits: hits.slice(0, max), total: hits.length, fileCount: uniq(hits.map((h) => h.file)).length });
  }
  const order = { removed: 0, behaviour: 1, deprecated: 2 };
  return res.sort((a, b) => order[a.kind] - order[b.kind] || a.at - b.at);
}

export function analyze(root, opts = {}, fetch = fetchText) {
  const inv = inventory(root);
  const from = major(inv.next);
  let latestNext = null;
  if (opts.online) {
    try {
      latestNext = JSON.parse(fetch("https://registry.npmjs.org/next/latest") || "null")?.version || null;
    } catch {
      latestNext = null;
    }
  }
  const tableMax = Math.max(...Object.keys(NEXT).map(Number));
  const to = opts.next ? major(opts.next) : latestNext ? major(latestNext) : tableMax;
  const want = lookupNext(to) || {};
  const reactFrom = major(inv.react);
  const reactTo = opts.react ? major(opts.react) : Math.max(reactFrom, inv.appDir ? major(want.react) : major(want.reactPages || want.react));
  const steps = from ? planSteps(from, to) : [to];
  const reqs = requirements(inv, to, reactTo, opts.node);
  const libs = checkLibs(inv, from, to, reactFrom, reactTo);
  const code = scanCode(inv, root, from, to, reactFrom, reactTo);
  const peers = opts.online ? peerCheck(inv, { react: `${reactTo}.0.0`, "react-dom": `${reactTo}.0.0`, next: `${to}.0.0` }, fetch) : [];
  let focus = null;
  if (opts.lib) {
    const p = inv.packages.find((x) => x.name === opts.lib);
    const imports = [];
    for (const rel of inv.files.filter((f) => SRC.test(f))) {
      const t = fs.readFileSync(path.join(root, rel), "utf8");
      for (const m of t.matchAll(new RegExp(`(?:from\\s+|import\\s*\\(\\s*|require\\(\\s*)["']${esc(opts.lib)}(?:/[^"']*)?["']`, "g"))) imports.push(`${rel}:${lineAt(t, m.index)}`);
    }
    focus = { name: opts.lib, declared: p || null, imports: imports.slice(0, 30), importsTotal: imports.length, peers: opts.online ? peerCheck({ packages: p ? [p] : [{ name: opts.lib, range: "", installed: "" }] }, { react: `${reactTo}.0.0`, "react-dom": `${reactTo}.0.0`, next: `${to}.0.0` }, fetch)[0] : null };
  }
  const fired = new Set(code.map((c) => c.id));
  const needs = { "middleware-to-proxy": ["n16-middleware"], "next-lint-to-eslint-cli": ["n16-next-lint"], "remove-experimental-ppr": ["n16-ppr"], "remove-unstable-prefix": ["n16-unstable-cache"], "next-async-request-api": ["n15-sync-request-api", "n15-sync-params"], "built-in-next-font": ["n14-next-font"], "next-og-import": ["n14-og"] };
  const codemods = steps.flatMap((s) => (CODEMODS[s] || []).map((c) => ({ major: s, cmd: c }))).filter((c) => {
    if (/react\/19|types-react/.test(c.cmd)) return reactFrom < 19 && reactTo >= 19;
    const key = Object.keys(needs).find((k) => c.cmd.includes(` ${k} `));
    return !key || needs[key].some((id) => fired.has(id));
  });
  return { from, fromFull: inv.next, to, latestNext, beyond: to > tableMax, steps, reactFrom, reactTo, router: inv.appDir && inv.pagesDir ? "app + pages" : inv.appDir ? "app" : inv.pagesDir ? "pages" : "?", appDir: inv.appDir, config: inv.config, packageManager: inv.packageManager, lockfile: inv.lock?.file || "", node: inv.node, current: { next: inv.next, react: inv.react, typescript: inv.typescript }, requirements: reqs, libs, peers, code, focus, codemods, packages: inv.packages.length };
}

export function formatText(root, r) {
  const out = [];
  const L = (s = "") => out.push(s);
  L(`# Upgrade plan (Next.js): ${root}`);
  L(`Router: ${r.router}  Config: ${r.config || "none"}  Package manager: ${r.packageManager || "?"}  Lockfile: ${r.lockfile || "NONE (versions below are ranges)"}  Packages: ${r.packages}`);
  L();
  L("## Current");
  L(`- next ${r.current.next || "?"}, react ${r.current.react || "?"}, typescript ${r.current.typescript || "-"}`);
  L(`- Node.js: ${r.node.length ? r.node.map((n) => `${n.version} (${n.file}, ${n.how})`).join(", ") : "not pinned anywhere"}`);
  L();
  L("## Target");
  L(`- Next ${r.from || "?"} → ${r.to}${r.latestNext ? ` (latest on npm: ${r.latestNext})` : ""}; React ${r.reactFrom || "?"} → ${r.reactTo}`);
  if (r.beyond) L(`- ⚠ Next ${r.to} is newer than this skill's table: requirements below are from the last known major; read the ${r.to} upgrade guide.`);
  if (!r.latestNext && !r.beyond) L("- Newer majors may exist: run with --online or check the upgrade guides.");
  L(`- Steps: ${[r.from || "?", ...r.steps].join(" → ")}  (one major at a time; build, typecheck and test green after each)`);
  L();
  L("## Required versions");
  for (const x of r.requirements) L(`- ${x.ok ? "✅" : "❌"} ${x.what}: current ${x.current}, needs ≥ ${x.need}${x.note ? ` — ${x.note}` : ""}`);
  L();
  L(`## Libraries (${r.libs.length})`);
  for (const x of r.libs) L(`- ${x.pkg} [${x.id}]: ${x.message}`);
  if (!r.libs.length) L("- no known blocker in package.json (run with --online to check peerDependencies)");
  if (r.peers.length) {
    const label = { ok: "✅ installed version accepts the target", "latest-ok": "✅? latest accepts the target (installed version not checked)", upgrade: "⬆️ upgrade needed (latest accepts the target)", blocked: "⛔ even the latest does not accept the target", "no-peer": "· no React/Next peer", unknown: "? not found on npm" };
    L();
    L(`## peerDependencies vs target (npm)`);
    for (const s of ["blocked", "upgrade", "unknown", "latest-ok", "ok"]) for (const p of r.peers.filter((x) => x.status === s)) L(`- ${label[s]}: ${p.name} ${p.installed} → latest ${p.latest ?? "?"}${p.peers ? ` (installed peers: ${p.peers})` : ""}${s !== "ok" && p.latestPeers ? ` (latest peers: ${p.latestPeers})` : ""}`);
    L(`- ${r.peers.filter((p) => p.status === "no-peer").length} packages declare no React/Next peer`);
  }
  if (r.focus) {
    L();
    L(`## Library: ${r.focus.name}`);
    L(`- declared: ${r.focus.declared ? `${r.focus.declared.range}${r.focus.declared.installed ? ` (installed ${r.focus.declared.installed})` : ""}` : "not in package.json"}`);
    if (r.focus.peers) L(`- npm: latest ${r.focus.peers.latest ?? "?"} — ${r.focus.peers.status}${r.focus.peers.latestPeers ? ` (peers: ${r.focus.peers.latestPeers})` : ""}`);
    L(`- imported in ${r.focus.importsTotal} places${r.focus.imports.length ? `: ${r.focus.imports.join(", ")}` : ""}`);
  }
  L();
  L(`## Code, config and files to change (${r.code.length} rules)`);
  for (const c of r.code) {
    L(`### ${c.kind === "removed" ? "🔴" : c.kind === "behaviour" ? "🟡" : "⚪"} [${c.react ? "React" : "Next"} ${c.at}] ${c.title} — ${c.total} hit(s) in ${c.fileCount} file(s) [${c.id}]`);
    for (const h of c.hits) L(`  - ${h.file}${h.line ? `:${h.line}` : ""} \`${h.code}\``);
    if (c.total > c.hits.length) L(`  - +${c.total - c.hits.length} more`);
    L(`  Fix: ${c.fix}`);
  }
  if (!r.code.length) L("- nothing found by the rules (still read the upgrade guide for each step)");
  L();
  L("## Codemods (run yourself, on a clean branch, one step at a time)");
  for (const c of r.codemods) L(`- Next ${c.major}: \`${c.cmd}\``);
  if (!r.codemods.length) L("- none for these steps");
  L();
  L("Limits: regex reading of source files (aliases, re-exports and generated code are not followed); rules cover common breaking changes, not every one; nothing was installed or built.");
  return out.join("\n") + "\n";
}

export function parseArgs(argv) {
  const a = { root: "", next: "", react: "", node: "", lib: "", online: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--next") a.next = argv[++i];
    else if (v === "--react") a.react = argv[++i];
    else if (v === "--node") a.node = argv[++i];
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
    out.write("Usage: node next-upgrade.mjs <app-root> [--next <major>] [--react <major>] [--node <version>] [--lib <package>] [--online] [--json]\n");
    return 2;
  }
  const root = path.resolve(a.root);
  if (!fs.existsSync(path.join(root, "package.json"))) {
    out.write(`No package.json in ${root} (run it on the Next app folder)\n`);
    return 2;
  }
  for (const v of [a.next, a.react, a.node].filter(Boolean)) if (!parse(v)) {
    out.write(`Not a version: ${v}\n`);
    return 2;
  }
  const r = analyze(root, a, fetch);
  if (!r.current.next) {
    out.write(`next is not a dependency in ${root}/package.json\n`);
    return 2;
  }
  out.write(a.json ? JSON.stringify(r, null, 2) + "\n" : formatText(root, r));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
