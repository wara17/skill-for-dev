#!/usr/bin/env node
// Read-only review of a change in a Kotlin / Spring Boot git repo, used by nocode-kt-change-review.
// Usage: node change-review.mjs <repo> [--mode auto|branch|commit|wip|wip-only] [--base <ref>]
//                               [--commit <sha> | --commit <from>..<to>] [--depth N] [--json]
// Modes (what is compared with what):
//   branch    merge-base(base, HEAD) ↔ HEAD               every commit on this branch
//   commit    <sha>^ ↔ <sha>, or <from> ↔ <to>             one commit or a range
//   wip       merge-base(base, HEAD) ↔ working tree        committed + uncommitted + untracked
//   wip-only  HEAD ↔ working tree                          only what is not committed yet
//   auto      picks from git state; prints NEEDS_CHOICE when more than one mode fits
// Prints: the range, changed files (new vs existing code), old functions touched (body, signature,
// annotations, removed) with their callers and which callers this change did NOT update, new code,
// contract changes (endpoints, tables, migrations, config keys, topics), test changes (deleted
// tests, fewer @Test, removed assertions) and main types no test references.
// Never writes files, never checks out, never prints config values.
// Also importable: parseFunctions, diffFunctions, resolveRange, analyze, formatText, main.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { indexProject, resolveSeed, trace, parseCode, stripComments, yamlKeys, propertiesKeys, classifyFile, isTest, moduleOf, sizeOf } from "./ia-scan.mjs";

export const WORKTREE = "WORKTREE";
const CODE = /\.(kt|java)$/;

export function git(root, args) {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}
const short = (root, ref) => git(root, ["rev-parse", "--short", ref]).trim();

export function detectBase(root, given) {
  const cands = [];
  if (given) cands.push(given);
  else {
    const head = git(root, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"]);
    if (head) cands.push(head.trim().replace(/^refs\/remotes\//, ""));
    cands.push("origin/main", "main", "origin/master", "master", "origin/develop", "develop");
  }
  for (const c of cands) if (git(root, ["rev-parse", "--verify", "--quiet", `${c}^{commit}`])) return c;
  return null;
}

export function gitState(root, base) {
  const dirty = (git(root, ["status", "--porcelain"]) || "").trim().length > 0;
  const mergeBase = base ? (git(root, ["merge-base", base, "HEAD"]) || "").trim() || null : null;
  const ahead = mergeBase ? Number((git(root, ["rev-list", "--count", `${mergeBase}..HEAD`]) || "0").trim()) : 0;
  const branch = (git(root, ["rev-parse", "--abbrev-ref", "HEAD"]) || "").trim();
  return { dirty, mergeBase, ahead, branch };
}

// Returns { mode, from, to, label } or { needsChoice, options } or { error }.
export function resolveRange(root, { mode = "auto", base, commit } = {}) {
  if (git(root, ["rev-parse", "--git-dir"]) === null) return { error: `Not a git repository: ${root}` };
  if (!git(root, ["rev-parse", "--verify", "--quiet", "HEAD"])) return { error: "Repository has no commits yet" };
  if (commit && mode === "auto") mode = "commit";
  const needBase = mode === "branch" || mode === "wip" || mode === "auto";
  const baseRef = needBase ? detectBase(root, base) : null;
  if (needBase && !baseRef) return { error: `Base branch not found${base ? `: ${base}` : " (tried origin/HEAD, main, master, develop)"}. Pass --base <ref>.` };
  const st = gitState(root, baseRef);
  if (mode === "auto") {
    if (st.dirty && st.ahead) return { needsChoice: true, state: st, base: baseRef, options: ["wip", "branch", "wip-only"] };
    if (st.dirty) mode = "wip-only";
    else if (st.ahead) mode = "branch";
    else return { nothing: true, state: st, base: baseRef };
  }
  if (mode === "branch") {
    if (!st.ahead) return { nothing: true, state: st, base: baseRef };
    return { mode, from: st.mergeBase, to: "HEAD", base: baseRef, label: `${baseRef}@${short(root, st.mergeBase)} (merge-base) ↔ HEAD@${short(root, "HEAD")} (${st.ahead} commit${st.ahead > 1 ? "s" : ""})` };
  }
  if (mode === "wip") return { mode, from: st.mergeBase, to: WORKTREE, base: baseRef, label: `${baseRef}@${short(root, st.mergeBase)} (merge-base) ↔ working tree` };
  if (mode === "wip-only") {
    if (!st.dirty) return { nothing: true, state: st };
    return { mode, from: "HEAD", to: WORKTREE, label: `HEAD@${short(root, "HEAD")} ↔ working tree (uncommitted only)` };
  }
  if (mode === "commit") {
    if (!commit) return { error: "--mode commit needs --commit <sha> or <from>..<to>" };
    let from;
    let to;
    if (commit.includes("..")) [from, to] = commit.split(/\.\.\.?/);
    else {
      to = commit;
      from = `${commit}^`;
    }
    for (const r of [from, to]) if (!git(root, ["rev-parse", "--verify", "--quiet", `${r}^{commit}`])) return { error: `Unknown commit: ${r}` };
    return { mode, from, to, label: `${short(root, from)} ↔ ${short(root, to)}` };
  }
  return { error: `Unknown mode: ${mode}` };
}

export function changedFiles(root, from, to) {
  const args = ["diff", "--name-status", "-M", from];
  if (to !== WORKTREE) args.push(to);
  const out = git(root, args) || "";
  const files = [];
  for (const line of out.split("\n").filter(Boolean)) {
    const parts = line.split("\t");
    const s = parts[0][0];
    if (s === "R" || s === "C") files.push({ status: s, old: parts[1], path: parts[2] });
    else files.push({ status: s, old: s === "A" ? null : parts[1], path: parts[1] });
  }
  if (to === WORKTREE) {
    for (const p of (git(root, ["ls-files", "--others", "--exclude-standard"]) || "").split("\n").filter(Boolean)) {
      if (!files.some((f) => f.path === p)) files.push({ status: "A", old: null, path: p, untracked: true });
    }
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function readAt(root, ref, p) {
  if (!p) return null;
  if (ref === WORKTREE) {
    try {
      return fs.readFileSync(path.join(root, p), "utf8");
    } catch {
      return null;
    }
  }
  return git(root, ["show", `${ref}:${p}`]);
}

// Replace string contents with spaces (keeps quotes and offsets) so braces inside strings do not count.
export function blankStrings(src) {
  let out = "";
  let i = 0;
  while (i < src.length) {
    if (src.startsWith('"""', i)) {
      const end = src.indexOf('"""', i + 3);
      const stop = end < 0 ? src.length : end + 3;
      out += '"""' + src.slice(i + 3, end < 0 ? stop : end).replace(/[^\n]/g, " ") + (end < 0 ? "" : '"""');
      i = stop;
    } else if (src[i] === '"' || src[i] === "'") {
      const q = src[i];
      let j = i + 1;
      while (j < src.length && src[j] !== q && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      out += q + " ".repeat(Math.max(0, Math.min(j, src.length) - i - 1)) + (j < src.length && src[j] === q ? q : "");
      i = j < src.length && src[j] === q ? j + 1 : j;
    } else {
      out += src[i];
      i++;
    }
  }
  return out;
}

function matchBraces(s) {
  const m = new Map();
  const st = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "{") st.push(i);
    else if (s[i] === "}" && st.length) m.set(st.pop(), i);
  }
  return m;
}
const DECL_START = /^\s*(@|fun\b|val\b|var\b|class\b|interface\b|object\b|enum\b|data\b|sealed\b|abstract\b|open\b|private\b|public\b|internal\b|protected\b|override\b|companion\b|init\b|constructor\b|\}|$)/;

// Find where a declaration header ends: '{' (body), '=' (expression body) or nothing.
function headerEnd(s, start) {
  let paren = 0;
  let angle = 0;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (c === "(") paren++;
    else if (c === ")") paren--;
    else if (paren === 0 && c === "<") angle++;
    else if (paren === 0 && c === ">" && angle > 0 && s[i - 1] !== "-") angle--;
    else if (paren === 0 && angle === 0 && c === "{") return { kind: "block", at: i };
    else if (paren === 0 && angle === 0 && c === "=" && s[i + 1] !== "=" && s[i - 1] !== "!" && s[i - 1] !== "<" && s[i - 1] !== ">" && s[i - 1] !== "=") return { kind: "expr", at: i };
    else if (paren === 0 && c === "\n") {
      const nextLine = s.slice(i + 1).split("\n", 1)[0];
      const prev = s.slice(start, i).trimEnd();
      if (!/[,:(]$/.test(prev) && !/^\s*[:{=.)?]/.test(nextLine) && !/^\s*where\b/.test(nextLine) && DECL_START.test(nextLine)) return { kind: "none", at: i };
    }
  }
  return { kind: "none", at: s.length };
}

export function arity(params) {
  let depth = 0;
  let n = params.trim() ? 1 : 0;
  for (const c of params) {
    if ("(<[{".includes(c)) depth++;
    else if (")>]}".includes(c)) depth--;
    else if (c === "," && depth === 0) n++;
  }
  if (/,\s*$/.test(params)) n--;
  return n;
}
const norm = (t) => t.replace(/\s+/g, " ").trim();

// Functions in a Kotlin/Java file: owner type, name, arity, signature, annotations and body text.
export function parseFunctions(raw) {
  const s = blankStrings(stripComments(raw));
  const keep = stripComments(raw);
  const braces = matchBraces(s);
  const lineOf = (i) => s.slice(0, i).split("\n").length;
  const owners = [];
  const typeRe = /\b(class|interface|object|enum\s+class)\s+([A-Z]\w*)/g;
  for (const m of s.matchAll(typeRe)) {
    const h = headerEnd(s, m.index + m[0].length);
    if (h.kind === "block") owners.push({ name: m[2], start: h.at, end: braces.get(h.at) ?? s.length });
  }
  const ownerAt = (i) => {
    let best = null;
    for (const o of owners) if (o.start < i && i < o.end && (!best || o.start > best.start)) best = o;
    return best ? best.name : "";
  };
  const fns = [];
  const funRe = /(^|[\s;{}])fun\s+(?:<[^>]*>\s*)?(?:([\w.<>?, ]+?)\.)?(\w+)\s*\(/g;
  for (const m of s.matchAll(funRe)) {
    const at = m.index + m[1].length;
    const open = m.index + m[0].length - 1;
    let depth = 0;
    let close = open;
    for (let i = open; i < s.length; i++) {
      if (s[i] === "(") depth++;
      else if (s[i] === ")" && --depth === 0) {
        close = i;
        break;
      }
    }
    const h = headerEnd(s, close + 1);
    let bodyEnd = h.at;
    if (h.kind === "block") bodyEnd = (braces.get(h.at) ?? s.length) + 1;
    else if (h.kind === "expr") {
      const indent = (/^[ \t]*/.exec(s.slice(s.lastIndexOf("\n", at) + 1)) || [""])[0].length;
      let i = s.indexOf("\n", h.at);
      bodyEnd = s.length;
      while (i >= 0 && i < s.length) {
        const line = s.slice(i + 1).split("\n", 1)[0];
        if (line.trim() && (/^[ \t]*/.exec(line)[0].length <= indent || /^\s*\}/.test(line))) {
          bodyEnd = i;
          break;
        }
        i = s.indexOf("\n", i + 1);
      }
    }
    const lineStart = s.lastIndexOf("\n", at) + 1;
    const annLines = [];
    let p = lineStart - 1;
    while (p > 0) {
      const prevStart = s.lastIndexOf("\n", p - 1) + 1;
      const line = keep.slice(prevStart, p).trim();
      if (!line.startsWith("@")) break;
      annLines.unshift(line);
      p = prevStart - 1;
    }
    const sameLine = keep.slice(lineStart, at).trim();
    const annotations = [...annLines, ...(sameLine.match(/@\w+(\([^)]*\))?/g) || [])].map(norm);
    const sig = norm(keep.slice(lineStart, h.kind === "none" ? h.at : h.at).replace(/@\w+(\([^)]*\))?/g, ""));
    const owner = ownerAt(at);
    const name = m[3];
    const ar = arity(s.slice(open + 1, close));
    fns.push({ owner, name, arity: ar, key: `${owner}#${name}/${ar}`, sig, annotations, body: norm(keep.slice(h.at, bodyEnd)), line: lineOf(at), endLine: lineOf(Math.max(at, bodyEnd - 1)), receiver: m[2] || "" });
  }
  return fns;
}

// Compare functions of the old and new version of one file.
export function diffFunctions(oldRaw, newRaw) {
  const a = oldRaw ? parseFunctions(oldRaw) : [];
  const b = newRaw ? parseFunctions(newRaw) : [];
  const byKey = (list) => new Map(list.map((f) => [f.key, f]));
  const ak = byKey(a);
  const bk = byKey(b);
  const out = { touched: [], added: [], removed: [] };
  const matchedNew = new Set();
  for (const f of a) {
    let g = bk.get(f.key);
    let kinds = [];
    if (!g) {
      const same = b.filter((x) => x.owner === f.owner && x.name === f.name && !ak.has(x.key) && !matchedNew.has(x.key));
      if (same.length === 1) {
        g = same[0];
        kinds.push("signature");
      }
    }
    if (!g) {
      out.removed.push(f);
      continue;
    }
    matchedNew.add(g.key);
    if (!kinds.includes("signature") && g.sig !== f.sig) kinds.push("signature");
    if (g.annotations.join(" ") !== f.annotations.join(" ")) kinds.push("annotations");
    if (g.body !== f.body) kinds.push("body");
    if (kinds.length) out.touched.push({ old: f, new: g, kinds });
  }
  for (const g of b) if (!ak.has(g.key) && !matchedNew.has(g.key)) out.added.push(g);
  return out;
}

const ASSERT = /\b(assert\w*|assertThat|shouldBe|shouldNotBe|shouldThrow|verify|expect\w*|andExpect|isEqualTo|isTrue|isFalse|isNull|isNotNull|hasSize|contains\w*)\b/;
export function testDelta(oldRaw, newRaw) {
  const count = (t) => (t ? (stripComments(t).match(/@(Test|ParameterizedTest|RepeatedTest|TestFactory)\b/g) || []).length : 0);
  const lines = (t) => (t ? stripComments(t).split("\n").map(norm).filter((l) => ASSERT.test(l)) : []);
  const before = lines(oldRaw);
  const after = new Map();
  for (const l of lines(newRaw)) after.set(l, (after.get(l) || 0) + 1);
  const removedAsserts = [];
  for (const l of before) {
    if (after.get(l)) after.set(l, after.get(l) - 1);
    else removedAsserts.push(l);
  }
  return { testsBefore: count(oldRaw), testsAfter: count(newRaw), removedAsserts };
}

function keysOf(rel, raw) {
  if (!raw) return [];
  return (/\.ya?ml$/.test(rel) ? yamlKeys(raw) : propertiesKeys(raw)).map((k) => k.key);
}
const setDiff = (a, b) => a.filter((x) => !b.includes(x));

export function analyze(root, range, { depth = 2 } = {}) {
  const files = changedFiles(root, range.from, range.to);
  const changedSet = new Set(files.map((f) => f.path));
  const result = { range, files: [], oldTouched: [], removedFns: [], removedTypes: [], newCode: [], contracts: { endpointsAdded: [], endpointsRemoved: [], tablesTouched: [], migrations: [], configAdded: [], configRemoved: [], topicsAdded: [], topicsRemoved: [], schemas: [], build: [] }, tests: [], warnings: [] };
  for (const f of files) {
    const test = isTest(f.path);
    const layer = CODE.test(f.path) && !test ? parseCode(f.path, readAt(root, range.to, f.status === "D" ? null : f.path) || readAt(root, range.from, f.old) || "").layer : classifyFile(f.path);
    result.files.push({ ...f, layer: test ? "test" : layer, module: moduleOf(f.path), existing: f.status !== "A" });
    const oldRaw = f.status === "A" ? null : readAt(root, range.from, f.old);
    const newRaw = f.status === "D" ? null : readAt(root, range.to, f.path);
    if (test) {
      if (CODE.test(f.path)) {
        const d = testDelta(oldRaw, newRaw);
        if (f.status !== "A" && (f.status === "D" || d.testsAfter < d.testsBefore || d.removedAsserts.length)) result.tests.push({ file: f.path, status: f.status, ...d });
        else if (f.status === "A" || d.testsAfter > d.testsBefore) result.tests.push({ file: f.path, status: f.status, ...d, added: true });
      }
      continue;
    }
    if (CODE.test(f.path)) {
      const d = diffFunctions(oldRaw, newRaw);
      for (const t of d.touched) result.oldTouched.push({ file: f.path, ...t });
      for (const r of d.removed) result.removedFns.push({ file: f.path, fn: r });
      for (const g of d.added) result.newCode.push({ file: f.path, fn: g, newFile: f.status === "A" });
      const oc = oldRaw ? parseCode(f.old, oldRaw) : null;
      const nc = newRaw ? parseCode(f.path, newRaw) : null;
      const oEp = (oc?.endpoints || []).map((e) => `${e.method} ${e.path}`);
      const nEp = (nc?.endpoints || []).map((e) => `${e.method} ${e.path}`);
      for (const e of setDiff(nEp, oEp)) result.contracts.endpointsAdded.push({ endpoint: e, file: f.path });
      for (const e of setDiff(oEp, nEp)) result.contracts.endpointsRemoved.push({ endpoint: e, file: f.path });
      const tables = [...new Set([...(oc?.tables || []), ...(nc?.tables || [])])];
      if (tables.length && oldRaw !== newRaw) result.contracts.tablesTouched.push({ tables, file: f.path, status: f.status });
      for (const t of setDiff((oc?.topics || []), (nc?.topics || []))) result.contracts.topicsRemoved.push({ topic: t, file: f.path });
      for (const t of setDiff((nc?.topics || []), (oc?.topics || []))) result.contracts.topicsAdded.push({ topic: t, file: f.path });
      const oTypes = (oc?.types || []).map((t) => t.name);
      const nTypes = (nc?.types || []).map((t) => t.name);
      for (const t of setDiff(oTypes, nTypes)) result.removedTypes.push({ type: t, file: f.path });
      continue;
    }
    const cls = classifyFile(f.path);
    if (cls === "migration") result.contracts.migrations.push({ file: f.path, status: f.status });
    else if (cls === "config") {
      const ok = keysOf(f.old || f.path, oldRaw);
      const nk = keysOf(f.path, newRaw);
      for (const k of setDiff(nk, ok)) result.contracts.configAdded.push({ key: k, file: f.path });
      for (const k of setDiff(ok, nk)) result.contracts.configRemoved.push({ key: k, file: f.path });
    } else if (cls === "schema") result.contracts.schemas.push({ file: f.path, status: f.status });
    else if (cls === "build") result.contracts.build.push({ file: f.path, status: f.status });
  }
  if (result.contracts.tablesTouched.some((t) => t.status !== "A") && !result.contracts.migrations.length) result.warnings.push("Entity changed but no migration file in this change: check whether the schema needs one.");
  if (range.to !== WORKTREE && range.to !== "HEAD") result.warnings.push("Callers are scanned on the files on disk, not on the 'to' commit: check out that commit for exact callers.");
  if (range.to === "HEAD" && (git(root, ["status", "--porcelain"]) || "").trim()) result.warnings.push("Working tree has uncommitted changes that are not in this range but are on disk; callers reflect the disk.");

  // Callers of old code: who uses the touched / removed functions and types, and did this change update them?
  const index = indexProject(root);
  const seeds = new Set();
  const callerInfo = (seed, selfFile) => {
    const r = resolveSeed(index, seed);
    const callers = r.direct.length ? r.direct.map((d) => d.file.rel) : [];
    if (r.kind === "type") {
      for (const f of index.files) if (f.rel !== selfFile && !r.declared.includes(f) && f.text && new RegExp(`(?<![\\w$])${seed}(?![\\w$])`).test(f.text)) callers.push(f.rel);
    }
    const uniq = [...new Set(callers)].filter((c) => c !== selfFile);
    return { callers: uniq.filter((c) => !isTest(c)), testCallers: uniq.filter((c) => isTest(c)), notUpdated: uniq.filter((c) => !isTest(c) && !changedSet.has(c)) };
  };
  const seedFor = (fn) => (fn.owner && /^[A-Z]/.test(fn.owner) ? `${fn.owner}#${fn.name}` : `text:${fn.name}`);
  for (const t of result.oldTouched) {
    const seed = seedFor(t.new);
    seeds.add(seed);
    Object.assign(t, callerInfo(seed, t.file));
  }
  for (const r of result.removedFns) {
    const seed = seedFor(r.fn);
    seeds.add(seed);
    Object.assign(r, callerInfo(seed, r.file));
  }
  for (const r of result.removedTypes) Object.assign(r, callerInfo(r.type, r.file));
  for (const t of result.contracts.tablesTouched) for (const tb of t.tables) if (!tb.startsWith("(default)")) seeds.add(`table:${tb}`);
  for (const c of [...result.contracts.configAdded, ...result.contracts.configRemoved]) seeds.add(`config:${c.key}`);
  result.seeds = [...seeds];
  result.apiToTest = apiToTest(index, [...result.oldTouched.map((t) => ({ fn: t.new, file: t.file })), ...result.removedFns.map((r) => ({ fn: r.fn, file: r.file }))], { depth });
  result.scan = result.seeds.length ? trace(index, result.seeds, { depth }).summary : null;
  result.size = result.scan ? sizeOf(result.scan) : "S";
  return result;
}

// Endpoints to test: which REST/GraphQL handlers reach a touched function, how sure, and whether a test covers them.
// direct   = the handler body calls the function (or is the function)
// possible = the controller reaches it through another type; pick the handlers by reading
export function apiToTest(index, touched, { depth = 2 } = {}) {
  const eps = new Map();
  const tests = index.files.filter((f) => f.test);
  for (const { fn, file } of touched) {
    const seed = fn.owner && /^[A-Z]/.test(fn.owner) ? `${fn.owner}#${fn.name}` : `text:${fn.name}`;
    const tr = trace(index, [seed], { depth });
    for (const h of tr.hits) {
      const f = h.file;
      if (f.test || f.layer !== "controller" || !f.endpoints.length) continue;
      const handlers = parseFunctions(f.text);
      // depth 0: the controller declares the function, so calls inside it have no receiver
      const callRe = h.depth === 0 ? new RegExp(`(?<!fun\\s+)(?<![\\w$])${fn.name}\\s*\\(`) : new RegExp(`(\\.|::)${fn.name}\\b`);
      const callLines = f.text.split("\n").map((l, i) => (callRe.test(l) ? i + 1 : 0)).filter(Boolean);
      for (const ep of f.endpoints) {
        const handler = handlers.find((x) => x.line >= ep.line && x.line <= ep.line + 6);
        let certainty = "possible";
        if (handler && f.rel === file && handler.name === fn.name) certainty = "direct";
        else if (handler && callLines.some((l) => l >= handler.line && l <= handler.endLine)) certainty = "direct";
        else if (h.depth === 0 || (h.depth === 1 && callLines.length)) continue;
        const key = `${ep.method} ${ep.path}`;
        const via = `${fn.owner || "(top level)"}#${fn.name}`;
        const cur = eps.get(key);
        if (cur) {
          if (!cur.via.includes(via)) cur.via.push(via);
          if (certainty === "direct") cur.certainty = "direct";
          continue;
        }
        const ctrl = f.types[0]?.name || "";
        const prefix = ep.path.split("{")[0].replace(/\/$/, "");
        const tested = tests
          .filter((t) => (ep.method.startsWith("GRAPHQL") ? new RegExp(`\\b${ep.path}\\b`).test(t.text) && /graphql/i.test(t.text) : prefix.length > 1 && t.text.includes(`"${prefix}`)) || (ctrl && new RegExp(`\\b${ctrl}\\b`).test(t.text)))
          .map((t) => t.rel);
        eps.set(key, { endpoint: key, file: f.rel, line: ep.line, handler: handler?.name || "", certainty, via: [via], tested });
      }
    }
  }
  return [...eps.values()].sort((a, b) => (a.certainty === b.certainty ? a.endpoint.localeCompare(b.endpoint) : a.certainty === "direct" ? -1 : 1));
}

export function formatText(root, res) {
  const out = [];
  const L = (s = "") => out.push(s);
  const sec = (title, items) => {
    L();
    L(`## ${title} (${items.length})`);
    for (const i of items.length ? items : ["none"]) L(`- ${i}`);
  };
  L(`# Change review: ${root}`);
  L(`Compared: ${res.range.label}`);
  const newF = res.files.filter((f) => !f.existing).length;
  L(`Files: ${res.files.length} (${res.files.length - newF} existing, ${newF} new${res.files.some((f) => f.untracked) ? `, ${res.files.filter((f) => f.untracked).length} untracked` : ""})  Size: ${res.size}`);
  for (const w of res.warnings) L(`⚠ ${w}`);
  sec("Changed files", res.files.map((f) => `${f.status} [${f.layer}] ${f.old && f.old !== f.path ? `${f.old} → ` : ""}${f.path}${f.untracked ? " (untracked)" : ""}`));
  L();
  L(`## Old code touched (${res.oldTouched.length})`);
  if (!res.oldTouched.length) L("- none");
  for (const t of res.oldTouched) {
    L(`- ${t.new.owner || "(top level)"}#${t.new.name}  ${t.file}:${t.new.line}  changed: ${t.kinds.join(", ")}`);
    if (t.kinds.includes("signature")) L(`  before: ${t.old.sig}\n  after:  ${t.new.sig}`);
    if (t.kinds.includes("annotations")) L(`  annotations: [${t.old.annotations.join(" ")}] → [${t.new.annotations.join(" ")}]`);
    const entry = !t.callers.length && ["controller", "messaging", "job"].includes(res.files.find((f) => f.path === t.file)?.layer) ? " (entry point: see API to test)" : "";
    L(`  callers: ${t.callers.length}${entry}${t.notUpdated.length ? `, NOT updated in this change: ${t.notUpdated.join(", ")}` : ""}; tests that call it: ${t.testCallers.length ? t.testCallers.join(", ") : "none"}`);
  }
  sec("Removed functions (callers still on disk would break)", res.removedFns.map((r) => `${r.fn.owner || "(top level)"}#${r.fn.name}/${r.fn.arity} (${r.file}:${r.fn.line}) — callers left: ${r.callers.length ? r.callers.join(", ") : "none"}`));
  sec("Removed types", res.removedTypes.map((r) => `${r.type} (${r.file}) — still referenced by: ${r.callers.length ? r.callers.join(", ") : "none"}`));
  sec("New code", res.newCode.map((n) => `${n.fn.owner || "(top level)"}#${n.fn.name}  ${n.file}:${n.fn.line}${n.newFile ? " (new file)" : ""}`));
  const c = res.contracts;
  sec(
    "API to test (endpoints that reach old code this change touched)",
    (res.apiToTest || []).map((e) => `${e.certainty === "direct" ? "[direct]" : "[possible]"} ${e.endpoint}  (${e.file}:${e.line}${e.handler ? ` ${e.handler}()` : ""}) via ${e.via.join(", ")} — tests: ${e.tested.length ? e.tested.join(", ") : "NONE"}`),
  );
  sec("Endpoints added", c.endpointsAdded.map((e) => `${e.endpoint}  (${e.file})`));
  sec("Endpoints removed or changed path (breaking)", c.endpointsRemoved.map((e) => `${e.endpoint}  (${e.file})`));
  sec("Entities / tables touched", c.tablesTouched.map((t) => `${t.tables.join(", ")}  (${t.status} ${t.file})`));
  sec("Migrations", c.migrations.map((m) => `${m.status} ${m.file}`));
  sec("Schemas (GraphQL, Avro, Proto)", c.schemas.map((m) => `${m.status} ${m.file}`));
  sec("Config keys added (keys only)", c.configAdded.map((k) => `${k.key}  (${k.file})`));
  sec("Config keys removed (keys only)", c.configRemoved.map((k) => `${k.key}  (${k.file})`));
  sec("Topics added", c.topicsAdded.map((t) => `${t.topic}  (${t.file})`));
  sec("Topics removed", c.topicsRemoved.map((t) => `${t.topic}  (${t.file})`));
  sec("Build files", c.build.map((m) => `${m.status} ${m.file}`));
  const weakened = res.tests.filter((t) => !t.added);
  sec(
    "Tests weakened (deleted, fewer tests, or assertions removed)",
    weakened.map((t) => `${t.status} ${t.file}: @Test ${t.testsBefore} → ${t.testsAfter}${t.removedAsserts.length ? `; removed assertions: ${t.removedAsserts.slice(0, 5).map((a) => `\`${a}\``).join(", ")}${t.removedAsserts.length > 5 ? ` +${t.removedAsserts.length - 5} more` : ""}` : ""}`),
  );
  sec("Tests added", res.tests.filter((t) => t.added).map((t) => `${t.status} ${t.file}: @Test ${t.testsBefore} → ${t.testsAfter}`));
  if (res.scan) {
    sec("Seeds scanned for impact", res.seeds);
    sec("Endpoints reached by the change (through callers)", res.scan.endpoints.map((e) => `${e.method} ${e.path}  (${e.file}:${e.line})`));
    sec("Main types reached that no test references", res.scan.untested);
  }
  L();
  L("Limits: regex scan, not a compiler. Callers are found by name on the files on disk; reflection, string-built names and other repos are not seen. Confirm by reading.");
  return out.join("\n") + "\n";
}

export function parseArgs(argv) {
  const a = { root: "", mode: "auto", base: "", commit: "", depth: 2, json: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--mode") a.mode = argv[++i];
    else if (v === "--base") a.base = argv[++i];
    else if (v === "--commit") a.commit = argv[++i];
    else if (v === "--depth") a.depth = Number(argv[++i]);
    else if (v === "--json") a.json = true;
    else if (!a.root) a.root = v;
  }
  if (!Number.isFinite(a.depth) || a.depth < 0) a.depth = 2;
  return a;
}

const USAGE = "Usage: node change-review.mjs <repo> [--mode auto|branch|commit|wip|wip-only] [--base <ref>] [--commit <sha>|<from>..<to>] [--depth N] [--json]\n";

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
  const res = analyze(root, range, { depth: a.depth });
  if (a.json) {
    const slim = (f) => ({ owner: f.owner, name: f.name, arity: f.arity, sig: f.sig, annotations: f.annotations, line: f.line });
    out.write(
      JSON.stringify(
        {
          ...res,
          oldTouched: res.oldTouched.map((t) => ({ file: t.file, kinds: t.kinds, old: slim(t.old), new: slim(t.new), callers: t.callers, testCallers: t.testCallers, notUpdated: t.notUpdated })),
          removedFns: res.removedFns.map((r) => ({ file: r.file, fn: slim(r.fn), callers: r.callers })),
          newCode: res.newCode.map((n) => ({ file: n.file, fn: slim(n.fn), newFile: n.newFile })),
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
