#!/usr/bin/env node
// Read-only bug tracing for Kotlin / Spring Boot, Next.js and Go repos, used by nocode-bug-trace.
// Usage: node bug-trace.mjs <repo> (--trace <file> | --text "<error>" | -) [--stack auto|kotlin|next|go]
//                           [--since <date>] [--until <date>] [--good <ref>] [--bad <ref>] [--frames N] [--json]
// Input: a stack trace, log excerpt or error message (JVM, Kotlin, Node, browser, Next dev overlay or server log, Go panic or go test output).
// Prints: the error chain and root cause; frames in this repo mapped to files and lines (framework frames
// counted, not listed); known error patterns with likely causes; where the message text is thrown in the
// code; code, enclosing function and git blame at each frame; commits that changed those lines and files;
// pickaxe hits for names in the message; suspect commits ranked with reasons; other callers of the failing
// function and entry points that reach it; tests that touch it; a git bisect command to run yourself.
// Never writes files, never checks out, never runs the app.
// Also importable: parseTrace, detectStack, mapFrames, blame, rankSuspects, analyze, formatText, main.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { git } from "./git-range.mjs";
import { matchPatterns } from "./patterns.mjs";
import { indexProject, resolveSeed } from "./ia-scan.mjs";
import { buildGraph, importersOf, entriesFrom, routeOf, routeRoots } from "./next-review.mjs";

const IGNORE = new Set(["node_modules", ".next", ".git", "build", "out", "dist", "target", ".gradle", "coverage", ".idea", ".turbo", ".vercel", "vendor"]);
const SRC = /\.(kt|kts|java|tsx?|jsx?|mjs|cjs|mts|cts|go)$/;
const JVM_FRAMEWORK = /^(java|javax|jakarta|jdk|sun|com\.sun|kotlin|kotlinx|org\.springframework|org\.hibernate|org\.apache|org\.postgresql|com\.mysql|com\.zaxxer|com\.fasterxml|io\.netty|reactor|io\.micrometer|io\.github\.resilience4j|feign|okhttp3|retrofit2|org\.junit|org\.mockito|io\.mockk|ch\.qos|org\.slf4j|net\.bytebuddy|org\.flywaydb|liquibase|org\.aspectj|io\.undertow|org\.eclipse\.jetty|io\.grpc|com\.google|org\.jboss|graphql|com\.netflix|io\.opentelemetry|io\.ktor)\./;
const JS_FRAMEWORK = /(^|\/)(node_modules|node:|internal\/|next\/dist|react-dom|react-server-dom|scheduler\/|webpack\/runtime|<anonymous>|\[native code\])/;
const GO_FRAMEWORK_FILE = /(^|\/)(usr\/local\/go|go\/src|pkg\/mod|vendor|_\/GOROOT)\/|^\$?GOROOT/;
const GO_FRAMEWORK_FN = /^(runtime|testing|reflect|sync|syscall|os|io|bufio|context|internal\/\w+|net(\/\w+)*|database\/sql|encoding\/\w+|fmt|strconv)\./;
const GO_FILE_LINE = /^(\S+\.go):(\d+)(?: \+0x[0-9a-f]+)?$/;
const uniq = (a) => [...new Set(a)];

// main.(*OrderService).Cancel(0x0, 0x2a) → { pkg: "main", fn: "Cancel" }; closures and goroutine wrappers drop to their function.
export function goFn(raw) {
  const call = raw.replace(/^created by\s+/, "").replace(/\s+in goroutine \d+$/, "").replace(/\([^()]*\)$/, "");
  const slash = call.lastIndexOf("/");
  const dir = slash >= 0 ? call.slice(0, slash + 1) : "";
  const rest = call.slice(slash + 1).replace(/\[[^\]]*\]/g, "");
  const dot = rest.indexOf(".");
  const pkg = dir + (dot >= 0 ? rest.slice(0, dot) : rest);
  const parts = (dot >= 0 ? rest.slice(dot + 1) : "").split(".").filter((x) => x && !/^(func\d+|gowrap\d+|\d+|deferwrap\d+)$/.test(x));
  return { pkg, fn: (parts.pop() || "").replace(/^\(\*?|\)$/g, ""), recv: (parts.pop() || "").replace(/^\(\*?|\)$/g, "") };
}

export function walk(root) {
  const out = [];
  const rec = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) rec(full);
      else if (SRC.test(e.name)) out.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  rec(root);
  return out.sort();
}

export function detectStack(root, text) {
  const jvm = /^\s*at\s+[\w$.]+\.[\w$<>]+\([\w$.]+\.(kt|java):\d+\)/m.test(text) || /\b(Exception|Error)\b.*\n\s*at [\w$.]+\(/.test(text) && /\.(kt|java):\d+\)/.test(text);
  const js = /\.(tsx?|jsx?|mjs|cjs):\d+:\d+/.test(text) || /webpack-internal|\.next\/|node_modules|digest/.test(text);
  if (/^goroutine \d+ \[|^\s*\S+\.go:\d+( \+0x[0-9a-f]+)?$|^(panic|fatal error): /m.test(text) && !jvm) return "go";
  if (jvm && !js) return "kotlin";
  if (js && !jvm) return "next";
  const has = (f) => fs.existsSync(path.join(root, f));
  const kt = has("build.gradle.kts") || has("build.gradle") || has("pom.xml");
  const nx = ["next.config.js", "next.config.mjs", "next.config.ts", "next.config.cjs"].some(has);
  if (has("go.mod") && !kt && !nx) return "go";
  if (kt && !nx) return "kotlin";
  if (nx && !kt) return "next";
  if (/\b[a-z]+(\.[a-z]+)+\.[A-Z]\w*(Exception|Error)\b/.test(text)) return "kotlin";
  if (/\b(TypeError|ReferenceError|SyntaxError|RangeError)\b/.test(text)) return "next";
  return "unknown";
}

// Errors (with causes) and frames from a JVM, JavaScript or Go stack trace or log.
export function parseTrace(text) {
  const errors = [];
  const frames = [];
  let digest = (/digest[:\s=]+['"]?([\w-]+)/i.exec(text) || [])[1] || "";
  let causeIdx = 0;
  let prev = "";
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^\s*(\[[^\]]*\]\s*)*(\d{4}-\d\d-\d\d[T ][\d:.,]+\S*\s+)?(ERROR|WARN|INFO|DEBUG)?\s*/, (m) => m.replace(/\S/g, " "));
    const t = line.trim();
    if (!t) continue;
    const before = prev;
    prev = t;
    let m;
    if ((m = GO_FILE_LINE.exec(t))) {
      const caller = /\)$/.test(before) && !GO_FILE_LINE.test(before) ? before : "";
      const g = caller ? goFn(caller) : { pkg: "", fn: "", recv: "" };
      frames.push({ raw: `${caller} ${t}`.trim(), lang: "go", cls: g.pkg, fn: g.fn, recv: g.recv, file: m[1], line: Number(m[2]), cause: causeIdx, framework: GO_FRAMEWORK_FILE.test(m[1]) || GO_FRAMEWORK_FN.test(caller.replace(/^created by\s+/, "")) });
      continue;
    }
    if ((m = /^(\S+_test\.go):(\d+):\s*(.*)$/.exec(t))) {
      frames.push({ raw: t, lang: "go", cls: "", fn: "", recv: "", file: m[1], line: Number(m[2]), cause: causeIdx, framework: false });
      if (!errors.length) errors.push({ type: "test failure", message: m[3].trim(), causedBy: false, suppressed: false });
      continue;
    }
    if ((m = /^(panic|fatal error):\s*(.*?)(?:\s*\[recovered\])?$/.exec(t))) {
      // A re-panic prints the original first ("panic: X [recovered]"), so the first one stays the root cause.
      errors.push({ type: m[1], message: m[2].trim(), causedBy: false, suppressed: false });
      continue;
    }
    if (/^goroutine \d+ \[/.test(t) || /^--- FAIL:/.test(t)) continue;
    if ((m = /^at\s+(?:[\w.-]+\/+)?([\w$.<>-]+)\.([\w$<>-]+)\(([^)]*)\)\s*(~?\[.*\])?$/.exec(t)) && !/:\d+:\d+\)?$/.test(t)) {
      const [, cls, fn, loc] = m;
      const fl = /^([\w$.-]+\.(?:kt|java|kts|scala|groovy)):(\d+)$/.exec(loc);
      frames.push({ raw: t, lang: "jvm", cls, fn, file: fl ? fl[1] : loc, line: fl ? Number(fl[2]) : 0, cause: causeIdx, framework: JVM_FRAMEWORK.test(cls) || /\$\$(EnhancerBySpringCGLIB|SpringCGLIB|FastClassBySpringCGLIB)|\$Proxy\d+|jdk\.proxy|CGLIB\$\$/.test(cls) });
      continue;
    }
    if ((m = /^at\s+(?:async\s+)?(?:(.*?)\s+\()?(.+?):(\d+):(\d+)\)?$/.exec(t))) {
      const loc = m[2].replace(/^\(/, "");
      frames.push({ raw: t, lang: "js", fn: m[1] || "", file: loc, line: Number(m[3]), col: Number(m[4]), cause: causeIdx, framework: JS_FRAMEWORK.test(loc) });
      continue;
    }
    if ((m = /^([\w$.<>]*)@(.+?):(\d+):(\d+)$/.exec(t))) {
      frames.push({ raw: t, lang: "js", fn: m[1], file: m[2], line: Number(m[3]), col: Number(m[4]), cause: causeIdx, framework: JS_FRAMEWORK.test(m[2]) });
      continue;
    }
    if ((m = /^([\w./@()[\]-]+\.[cm]?[jt]sx?)\s*\((\d+):(\d+)\)\s*(?:@\s*(\S+))?$/.exec(t))) {
      frames.push({ raw: t, lang: "js", fn: m[4] || "", file: m[1], line: Number(m[2]), col: Number(m[3]), cause: causeIdx, framework: JS_FRAMEWORK.test(m[1]) });
      continue;
    }
    const e = t.replace(/^[^\w"]*(Uncaught\s+(\(in promise\)\s+)?)?/, "");
    if ((m = /^(?:Exception in thread "[^"]*"\s+)?(Caused by:\s*|Suppressed:\s*)?((?:[a-z_$][\w$]*\.)+[A-Z][\w$]*|[A-Z][\w$]*(?:Exception|Error|Throwable)|Error)(?:\s*\[[^\]]*\])?(?::\s*(.*))?$/.exec(e))) {
      if (/^Error$/.test(m[2]) && !m[3]) continue;
      if (!/(Exception|Error|Throwable)/.test(m[2]) && !m[1]) continue;
      if (m[1] && /Caused/.test(m[1])) causeIdx = errors.length;
      else if (!errors.length) causeIdx = 0;
      errors.push({ type: m[2], message: (m[3] || "").trim(), causedBy: !!(m[1] && /Caused/.test(m[1])), suppressed: !!(m[1] && /Suppressed/.test(m[1])) });
      continue;
    }
  }
  if (!errors.length && text.trim()) errors.push({ type: "", message: text.trim().split("\n")[0].slice(0, 300), causedBy: false, suppressed: false });
  const causes = errors.filter((x) => !x.suppressed);
  const root = causes.filter((x) => x.causedBy).pop() || causes[0];
  return { errors, root, frames, digest };
}

// Map frames to files in this repo.
export function mapFrames(root, frames, files = walk(root)) {
  const byBase = new Map();
  for (const f of files) {
    const b = path.posix.basename(f);
    if (!byBase.has(b)) byBase.set(b, []);
    byBase.get(b).push(f);
  }
  const pkgOf = (rel) => (/^\s*package\s+([\w.]+)/m.exec(fs.readFileSync(path.join(root, rel), "utf8")) || [])[1] || "";
  const roots = routeRoots(new Set(files));
  for (const fr of frames) {
    fr.rel = "";
    fr.lineReliable = true;
    if (fr.lang === "jvm") {
      const outer = fr.cls.split("$")[0];
      const parts = outer.split(".");
      const pkg = parts.filter((p) => /^[a-z_]/.test(p)).join(".");
      const clsName = parts[parts.length - 1];
      const base = /\.(kt|java)$/.test(fr.file) ? fr.file : `${clsName.replace(/Kt$/, "")}.kt`;
      const cands = [...(byBase.get(base) || []), ...(base.endsWith(".kt") ? byBase.get(base.replace(/\.kt$/, ".java")) || [] : [])];
      const exact = cands.filter((c) => pkgOf(c) === pkg);
      const byPath = cands.filter((c) => c.includes(pkg.replace(/\./g, "/")));
      fr.rel = exact[0] || byPath[0] || (cands.length === 1 ? cands[0] : "");
      if (fr.rel && !exact.length && !byPath.length) fr.lineReliable = false;
      fr.fn = fr.fn.replace(/\$lambda\$\d+|\$\d+$/g, "").replace(/^access\$/, "").replace(/\$default$/, "");
      if (fr.fn === "invokeSuspend" || fr.fn === "invoke") {
        const lambdaOf = /\$([a-z]\w*)\$/.exec(fr.cls);
        if (lambdaOf) fr.fn = lambdaOf[1];
      }
    } else {
      let p = decodeURIComponent(fr.file).replace(/^webpack-internal:\/\/\/?/, "").replace(/^\((?:[\w-]+)\)\//, "").replace(/^file:\/\//, "").replace(/^\[project\]\//, "").replace(/\?.*$/, "").replace(/^\.\//, "");
      const absRoot = path.resolve(root).split(path.sep).join("/");
      if (p.startsWith(absRoot + "/")) p = p.slice(absRoot.length + 1);
      const compiled = /(^|\/)\.next\/(server|static)\//.exec(p);
      if (compiled) {
        const sub = p.slice(compiled.index + compiled[0].length).replace(/^(app|pages)\//, "$1/").replace(/^chunks\/.*/, "");
        const routeMatch = /^(app|pages)\/(.*?)(?:\/(page|route|layout))?\.js$/.exec(sub);
        if (routeMatch) {
          const want = "/" + routeMatch[2].replace(/(^|\/)index$/, "");
          const wantRoute = want === "/" ? "/" : want.replace(/\/$/, "");
          const kindWanted = routeMatch[3] === "route" || routeMatch[2].startsWith("api/") ? "route-handler" : routeMatch[3] === "layout" ? "layout" : "page";
          const hit = files.find((f) => {
            const r = routeOf(f, roots);
            return r && r.route === wantRoute && r.kind === kindWanted;
          });
          if (hit) {
            fr.rel = hit;
            fr.lineReliable = false;
          }
        }
        continue;
      }
      if (fr.framework) continue;
      if (files.includes(p)) fr.rel = p;
      else {
        const best = files.filter((f) => p.endsWith("/" + f) || p === f).sort((a, b) => b.length - a.length)[0];
        if (best) fr.rel = best;
        else {
          for (const n of [3, 2]) {
            const tail = "/" + p.split("/").slice(-n).join("/");
            const c = files.filter((f) => ("/" + f).endsWith(tail));
            if (c.length === 1) {
              fr.rel = c[0];
              fr.lineReliable = false;
              break;
            }
          }
        }
      }
    }
  }
  return frames;
}

const KEYWORDS = new Set(["if", "for", "while", "when", "switch", "catch", "return", "throw", "new", "else", "try", "synchronized", "super", "this", "require", "check"]);
// A declaration whose whole body is on its own line (`const f = (x) => x + 1`, `fun f() = 1`) cannot enclose a later line.
const oneLiner = (l) => (l.match(/\{/g) || []).length === (l.match(/\}/g) || []).length && /(=>|\)\s*(:\s*[\w<>?.]+\s*)?=)\s*\S/.test(l) && !/(=>|=|\{|\(|,)\s*$/.test(l);
export function enclosing(text, line) {
  const lines = text.split("\n");
  const res = [
    /\bfunc\s+(?:\([^)]*\)\s*)?(\w+)\s*[[(]/,
    /\bfun\s+(?:<[^>]*>\s*)?(?:[\w.?<>]+\.)?(\w+)\s*\(/,
    /\bfunction\s*\*?\s*(\w+)\s*\(/,
    /\b(?:const|let|var)\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|\w+\s*=>)/,
    /^(?!\s*(?:return|throw|new|else|await|yield|val|var|let|const)\b)\s*(?:public|private|protected|static|final|synchronized|abstract|\s)*[\w<>\[\],.? ]+\s+(\w+)\s*\([^;]*\)\s*(?:throws [\w., ]+)?\s*\{?\s*$/,
    /^\s*(?:async\s+)?(?!if\b|for\b|while\b|switch\b|catch\b|return\b)(\w+)\s*\([^)]*\)\s*(?::[^{]+)?\{\s*$/,
  ];
  for (let i = Math.min(line, lines.length) - 1; i >= 0; i--) {
    for (const re of res) {
      const m = re.exec(lines[i]);
      if (m && !KEYWORDS.has(m[1]) && !(i < line - 1 && oneLiner(lines[i]))) return { name: m[1], line: i + 1 };
    }
  }
  return { name: "", line: 0 };
}

export function blame(root, rel, line, ctx = 1, ref = "") {
  const from = Math.max(1, line - ctx);
  const args = ["blame", "--porcelain", "-L", `${from},${line + ctx}`];
  if (ref) args.push(ref);
  args.push("--", rel);
  const out = git(root, args);
  if (!out) return [];
  const res = [];
  const meta = new Map();
  let cur = null;
  for (const l of out.split("\n")) {
    const h = /^([0-9a-f]{40}) \d+ (\d+)/.exec(l);
    if (h) {
      cur = { sha: h[1], line: Number(h[2]) };
      if (!meta.has(h[1])) meta.set(h[1], {});
      continue;
    }
    if (!cur) continue;
    const mm = meta.get(cur.sha);
    if (l.startsWith("author ")) mm.author = l.slice(7);
    else if (l.startsWith("author-time ")) mm.date = new Date(Number(l.slice(12)) * 1000).toISOString().slice(0, 10);
    else if (l.startsWith("summary ")) mm.summary = l.slice(8);
    else if (l.startsWith("\t")) {
      res.push({ ...cur, code: l.slice(1), uncommitted: /^0+$/.test(cur.sha) });
      cur = null;
    }
  }
  return res.map((r) => ({ ...r, ...meta.get(r.sha), short: r.sha.slice(0, 7) }));
}

const LOGFMT = ["--format=%H%x09%ad%x09%an%x09%s", "--date=short"];
function parseLog(out) {
  return (out || "").split("\n").filter((l) => /^[0-9a-f]{40}\t/.test(l)).map((l) => {
    const [sha, date, author, ...s] = l.split("\t");
    return { sha, short: sha.slice(0, 7), date, author, summary: s.join("\t") };
  });
}
function rangeArgs(opts) {
  const a = [];
  if (opts.since) a.push(`--since=${opts.since}`);
  if (opts.until) a.push(`--until=${opts.until}`);
  return a;
}
const revSpec = (opts) => (opts.good ? `${opts.good}..${opts.bad || "HEAD"}` : opts.bad || "HEAD");

export function lineHistory(root, rel, line, opts = {}, n = 8) {
  return parseLog(git(root, ["log", "-L", `${line},${line}:${rel}`, "-s", ...LOGFMT, `-n${n}`, ...rangeArgs(opts), revSpec(opts)]));
}
export function fileHistory(root, rel, opts = {}, n = 8) {
  return parseLog(git(root, ["log", ...LOGFMT, `-n${n}`, ...rangeArgs(opts), revSpec(opts), "--", rel]));
}
export function pickaxe(root, token, opts = {}, n = 5, paths = []) {
  return parseLog(git(root, ["log", `-S${token}`, ...LOGFMT, `-n${n}`, ...rangeArgs(opts), revSpec(opts), ...(paths.length ? ["--", ...paths] : [])]));
}

// Literal parts of the message (ids and numbers removed) and identifiers worth searching for.
export function messageTokens(message) {
  const cleaned = (message || "")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "\u0000")
    .replace(/\b[0-9a-f]{16,}\b/gi, "\u0000")
    .replace(/\b\d+(\.\d+)?\b/g, "\u0000")
    .replace(/(["'`])(?:(?!\1).){0,80}\1/g, (q) => `\u0000${q}\u0000`);
  const literals = uniq(cleaned.split(/\u0000|[:;=\[\]{}()]+/).map((s) => s.trim()).filter((s) => s.length >= 8 && !/^["'`]/.test(s) && /[a-z]/i.test(s))).sort((a, b) => b.length - a.length).slice(0, 3);
  const quoted = [...(message || "").matchAll(/(["'`])([\w$.-]{3,60})\1/g)].map((m) => m[2]);
  const idents = uniq([...quoted, ...[...(message || "").matchAll(/\b([a-z]+[A-Z][\w]*|[A-Z][a-z]+[A-Z][\w]*)\b/g)].map((m) => m[1])]).slice(0, 5);
  return { literals, idents };
}

export function whereThrown(root, literals) {
  const hits = [];
  for (const lit of literals) {
    const out = git(root, ["grep", "-n", "-F", "-I", "-e", lit, "--", ".", ":!*.lock", ":!*lock.json", ":!*.min.js"]);
    for (const l of (out || "").split("\n").filter(Boolean).slice(0, 8)) {
      const m = /^(.+?):(\d+):(.*)$/.exec(l);
      if (m) hits.push({ literal: lit, file: m[1], line: Number(m[2]), code: m[3].trim().slice(0, 160) });
    }
  }
  return hits;
}

export function rankSuspects(ev, rootCommits = []) {
  const score = new Map();
  const add = (c, pts, why) => {
    if (!c || !c.sha || /^0+$/.test(c.sha)) return;
    const cur = score.get(c.sha) || { ...c, score: 0, why: [] };
    cur.score += pts;
    if (!cur.why.includes(why)) cur.why.push(why);
    score.set(c.sha, cur);
  };
  ev.frames.forEach((f, i) => {
    const w = i === 0 ? 5 : i === 1 ? 3 : 1;
    for (const b of f.blame || []) {
      if (b.line === f.line) add(b, w * 2, `last changed ${f.rel}:${f.line}, the failing line (frame ${i + 1})`);
      else add(b, 1, `last changed line ${b.line} next to ${f.rel}:${f.line}`);
    }
    (f.lineHistory || []).forEach((c, k) => add(c, k === 0 ? w : 1, `changed ${f.rel}:${f.line} (frame ${i + 1})`));
    for (const c of f.fileHistory || []) add(c, 1, `changed ${f.rel}`);
  });
  for (const p of ev.pickaxe) for (const c of p.commits) add(c, 2, `added/removed "${p.token}"`);
  for (const t of ev.thrown) for (const b of t.blame || []) add(b, 3, `last changed where the message is thrown (${t.file}:${t.line})`);
  for (const s of score.values()) if (rootCommits.includes(s.sha)) {
    s.score = Math.round(s.score / 2);
    s.why.push("first commit of the repo (everything was added here), score halved");
  }
  return [...score.values()].sort((a, b) => b.score - a.score || (b.date || "").localeCompare(a.date || "")).slice(0, 10);
}

export function analyze(root, text, opts = {}) {
  const parsed = parseTrace(text);
  const stack = opts.stack && opts.stack !== "auto" ? opts.stack : detectStack(root, text);
  const files = walk(root);
  mapFrames(root, parsed.frames, files);
  const inRepo = parsed.frames.filter((f) => f.rel);
  const seen = new Set();
  const top = [];
  for (const f of inRepo) {
    const key = `${f.rel}:${f.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    top.push(f);
    if (top.length >= (opts.frames || 5)) break;
  }
  for (const f of top) {
    let src = "";
    try {
      src = fs.readFileSync(path.join(root, f.rel), "utf8");
    } catch {
      /* deleted since: history still works */
    }
    const lines = src.split("\n");
    f.code = f.line ? (lines[f.line - 1] || "").trim() : "";
    f.context = f.line ? lines.slice(Math.max(0, f.line - 3), f.line + 2).map((c, i) => ({ line: Math.max(1, f.line - 2) + i, code: c })) : [];
    f.enclosing = enclosing(src, f.line || 1);
    f.blame = f.line && f.lineReliable ? blame(root, f.rel, f.line, 1) : [];
    f.lineHistory = f.line && f.lineReliable ? lineHistory(root, f.rel, f.line, opts) : [];
    f.fileHistory = fileHistory(root, f.rel, opts);
  }
  const rootErr = parsed.root || { type: "", message: "" };
  const head = [rootErr.type, rootErr.message, ...parsed.errors.map((e) => `${e.type}: ${e.message}`), text.split("\n").slice(0, 5).join("\n")].join("\n");
  const patterns = matchPatterns(head, stack).map((p) => ({ id: p.id, title: p.title, causes: p.causes, check: p.check }));
  const tok = messageTokens(rootErr.message);
  const thrown = whereThrown(root, tok.literals);
  for (const t of thrown.slice(0, 5)) t.blame = blame(root, t.file, t.line, 0);
  const pick = [];
  for (const token of uniq([...tok.idents, ...tok.literals.slice(0, 1)])) {
    const commits = pickaxe(root, token, opts, 5, uniq(top.map((f) => f.rel)));
    if (commits.length) pick.push({ token, commits, scope: top.length ? "files in the trace" : "whole repo" });
  }
  const ev = { frames: top, pickaxe: pick, thrown };
  const suspects = rankSuspects(ev, (git(root, ["rev-list", "--max-parents=0", "HEAD"]) || "").split("\n").filter(Boolean));
  // Who else uses the failing function, and which entry points reach it.
  const blast = { callers: [], entries: [], tests: [] };
  const first = top[0];
  if (first) {
    if (/\.(kt|java)$/.test(first.rel)) {
      const ix = indexProject(root);
      const owner = first.lang === "jvm" ? first.cls.split("$")[0].split(".").pop().replace(/Kt$/, "") : "";
      const fn = first.enclosing.name || first.fn;
      const seed = owner && /^[A-Z]/.test(owner) && fn ? `${owner}#${fn}` : owner || fn;
      if (seed) {
        const r = resolveSeed(ix, seed);
        blast.seed = seed;
        blast.callers = uniq(r.direct.map((d) => d.file.rel)).filter((x) => !ix.files.find((f) => f.rel === x)?.test);
        blast.tests = uniq([...r.direct.filter((d) => d.file.test).map((d) => d.file.rel), ...ix.files.filter((f) => f.test && owner && new RegExp(`\\b${owner}\\b`).test(f.text)).map((f) => f.rel)]);
        const eps = [];
        for (const c of blast.callers) {
          const f = ix.files.find((x) => x.rel === c);
          if (f?.layer === "controller" || f?.layer === "messaging" || f?.layer === "job") eps.push(...(f.endpoints.length ? f.endpoints.map((e) => `${e.method} ${e.path} (${c})`) : [`${f.layer} ${c}`]));
        }
        blast.entries = uniq(eps);
      }
    } else if (/\.go$/.test(first.rel)) {
      const name = first.enclosing.name || first.fn;
      blast.seed = `${first.rel}#${name || "?"}`;
      if (name) {
        const hits = (git(root, ["grep", "-n", "-E", `\\b${name}\\(`, "--", "*.go"]) || "").split("\n").filter(Boolean).map((l) => /^(.+?):(\d+):(.*)$/.exec(l)).filter((x) => x && !/^\s*func\b/.test(x[3]));
        const files = uniq(hits.map((h) => h[1]));
        blast.callers = files.filter((f) => !f.endsWith("_test.go"));
        const dir = path.posix.dirname(first.rel);
        const sameDirTests = walk(root).filter((f) => f.endsWith("_test.go") && path.posix.dirname(f) === dir && new RegExp(`\\b${name}\\b`).test(fs.readFileSync(path.join(root, f), "utf8")));
        blast.tests = uniq([...files.filter((f) => f.endsWith("_test.go")), ...sameDirTests]);
        blast.entries = uniq([first.rel, ...blast.callers].filter((f) => fs.existsSync(path.join(root, f)) && /http\.ResponseWriter|\*gin\.Context|echo\.Context|\*fiber\.Ctx|\bcontext\.Context, \w+ \*\w+(Request|Req)\b|sarama\.|kafka\.Message|cron\./.test(fs.readFileSync(path.join(root, f), "utf8"))).map((f) => `handler/consumer file ${f}`));
      }
    } else if (/\.[cm]?[jt]sx?$/.test(first.rel)) {
      const graph = buildGraph(root);
      const name = first.enclosing.name || first.fn.split(".").pop();
      const exported = graph.mods.get(first.rel)?.decls.find((d) => d.name === name && d.exported) ? name : graph.mods.get(first.rel)?.decls.find((d) => d.exported && d.isDefault && d.line <= first.line && d.endLine >= first.line) ? "default" : "";
      blast.seed = `${first.rel}#${name || "?"}`;
      const imps = importersOf(graph, first.rel, exported || undefined);
      blast.callers = imps.filter((x) => graph.mods.get(x)?.kind !== "test");
      blast.tests = imps.filter((x) => graph.mods.get(x)?.kind === "test");
      blast.entries = [...entriesFrom(graph, [first.rel]).keys()].map((e) => {
        const m = graph.mods.get(e);
        return `${m.kind} ${m.route?.route || ""} (${e})`.replace("  ", " ");
      });
    }
  }
  const bisect = opts.good ? [`git bisect start ${opts.bad || "HEAD"} ${opts.good}`, "git bisect run <command that exits non-zero when the bug happens>", "git bisect reset"] : [];
  return { stack, errors: parsed.errors, root: rootErr, digest: parsed.digest, framesTotal: parsed.frames.length, frameworkFrames: parsed.frames.filter((f) => f.framework).length, unmapped: parsed.frames.filter((f) => !f.rel && !f.framework).map((f) => f.raw).slice(0, 10), frames: top, patterns, tokens: tok, thrown, pickaxe: pick, suspects, blast, bisect, opts: { since: opts.since || "", until: opts.until || "", good: opts.good || "", bad: opts.bad || "" } };
}

export function formatText(root, r) {
  const out = [];
  const L = (s = "") => out.push(s);
  const sec = (title, items) => {
    L();
    L(`## ${title} (${items.length})`);
    for (const i of items.length ? items : ["none"]) L(`- ${i}`);
  };
  L(`# Bug trace: ${root}`);
  L(`Stack: ${r.stack}  Frames: ${r.framesTotal} (${r.frames.length} in this repo shown, ${r.frameworkFrames} framework)${r.digest ? `  Digest: ${r.digest}` : ""}`);
  const win = [r.opts.since && `since ${r.opts.since}`, r.opts.until && `until ${r.opts.until}`, r.opts.good && `between ${r.opts.good} and ${r.opts.bad || "HEAD"}`].filter(Boolean).join(", ");
  if (win) L(`History window: ${win}`);
  L();
  L(`## Error`);
  L(`- Root cause: ${r.root.type || "(no type)"}${r.root.message ? `: ${r.root.message}` : ""}`);
  for (const e of r.errors) if (e !== r.root) L(`  ${e.causedBy ? "caused" : e.suppressed ? "suppressed" : "wrapped"}: ${e.type}${e.message ? `: ${e.message}` : ""}`);
  if (r.digest) L("- Production digest: find the server log line with this digest for the real stack.");
  sec("Known patterns", r.patterns.map((p) => `${p.title} [${p.id}] — likely: ${p.causes.join("; ")}. Check: ${p.check}`));
  L();
  L(`## Frames in this repo (${r.frames.length})`);
  if (!r.frames.length) L("- none: no frame maps to a file here (framework-only trace, minified build, or another repo)");
  r.frames.forEach((f, i) => {
    L(`### ${i + 1}. ${f.rel}:${f.line || "?"}${f.enclosing.name ? ` in ${f.enclosing.name}()` : f.fn ? ` in ${f.fn}()` : ""}${f.lineReliable ? "" : "  ⚠ line not reliable (compiled or guessed file)"}`);
    for (const c of f.context) L(`    ${c.line === f.line ? ">" : " "} ${String(c.line).padStart(4)} | ${c.code}`);
    for (const b of f.blame) L(`  blame ${b.line}: ${b.uncommitted ? "not committed yet" : `${b.short} ${b.date} ${b.author} — ${b.summary}`}`);
    if (f.lineHistory.length) L(`  line history: ${f.lineHistory.map((c) => `${c.short} ${c.date} ${c.summary}`).join(" | ")}`);
    if (f.fileHistory.length) L(`  file history: ${f.fileHistory.slice(0, 5).map((c) => `${c.short} ${c.date} ${c.summary}`).join(" | ")}`);
  });
  sec("Unmapped app frames (not found in this repo)", r.unmapped);
  sec("Where the message is thrown or written", r.thrown.map((t) => `${t.file}:${t.line} — \`${t.code}\`${t.blame?.[0] ? ` (last changed ${t.blame[0].short} ${t.blame[0].date} ${t.blame[0].summary})` : ""}`));
  sec("Commits that added or removed names from the message", r.pickaxe.map((p) => `"${p.token}" (${p.scope}): ${p.commits.map((c) => `${c.short} ${c.date} ${c.summary}`).join(" | ")}`));
  sec("Suspect commits (ranked)", r.suspects.map((s, i) => `${i + 1}. ${s.short} ${s.date} ${s.author} — ${s.summary}  [score ${s.score}] because: ${s.why.slice(0, 4).join("; ")}${s.why.length > 4 ? ` +${s.why.length - 4} more` : ""}`));
  L();
  L(`## Same code path${r.blast.seed ? ` (${r.blast.seed})` : ""}${r.stack === "go" ? " — Go: found by name with git grep, not type-checked" : ""}`);
  L(`- other callers: ${r.blast.callers.length ? r.blast.callers.join(", ") : "none found"}`);
  L(`- entry points reaching it: ${r.blast.entries.length ? r.blast.entries.join(", ") : "none found"}`);
  L(`- tests touching it: ${r.blast.tests.length ? r.blast.tests.join(", ") : "NONE"}`);
  if (r.bisect.length) {
    L();
    L("## Bisect (run it yourself; it checks out commits)");
    for (const c of r.bisect) L(`    ${c}`);
  }
  L();
  L("Limits: regex parsing; frames from minified/compiled code or other repos cannot be mapped; history is only what this clone has (shallow clones cut it). Confirm by reading the code and the commits.");
  return out.join("\n") + "\n";
}

export function parseArgs(argv) {
  const a = { root: "", trace: "", text: "", stdin: false, stack: "auto", since: "", until: "", good: "", bad: "", frames: 5, json: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--trace") a.trace = argv[++i];
    else if (v === "--text") a.text = argv[++i];
    else if (v === "-") a.stdin = true;
    else if (v === "--stack") a.stack = argv[++i];
    else if (v === "--since") a.since = argv[++i];
    else if (v === "--until") a.until = argv[++i];
    else if (v === "--good") a.good = argv[++i];
    else if (v === "--bad") a.bad = argv[++i];
    else if (v === "--frames") a.frames = Number(argv[++i]) || 5;
    else if (v === "--json") a.json = true;
    else if (!a.root) a.root = v;
  }
  return a;
}

const USAGE = "Usage: node bug-trace.mjs <repo> (--trace <file> | --text \"<error>\" | -) [--stack auto|kotlin|next|go] [--since <date>] [--until <date>] [--good <ref>] [--bad <ref>] [--frames N] [--json]\n";

export function main(argv = process.argv.slice(2), out = process.stdout, readStdin = () => fs.readFileSync(0, "utf8")) {
  const a = parseArgs(argv);
  if (!a.root || (!a.trace && !a.text && !a.stdin)) {
    out.write(USAGE);
    return 2;
  }
  const root = path.resolve(a.root);
  if (git(root, ["rev-parse", "--git-dir"]) === null) {
    out.write(`Not a git repository: ${root}\n`);
    return 2;
  }
  let text = a.text;
  if (a.trace) {
    if (!fs.existsSync(a.trace)) {
      out.write(`Trace file not found: ${a.trace}\n`);
      return 2;
    }
    text = fs.readFileSync(a.trace, "utf8");
  } else if (a.stdin) text = readStdin();
  if (!text.trim()) {
    out.write("Empty error text.\n");
    return 2;
  }
  for (const ref of [a.good, a.bad].filter(Boolean)) {
    if (!git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])) {
      out.write(`Unknown ref: ${ref}\n`);
      return 2;
    }
  }
  const r = analyze(root, text, a);
  out.write(a.json ? JSON.stringify(r, null, 2) + "\n" : formatText(root, r));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
