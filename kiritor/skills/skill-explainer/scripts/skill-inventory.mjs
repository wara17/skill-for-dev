#!/usr/bin/env node
// Read-only inventory of a skill folder, used as the reading list for skill-explainer.
// Usage: node skill-inventory.mjs <skill-dir | path/to/SKILL.md> [<more skills>...] [--chain] [--json]
// Prints: frontmatter, files with line counts, which files the skill's markdown links to,
// paths it names that do not exist (broken), files nothing links to (unlinked), and the
// project files the skill reads or writes (handoff hints).
// With several skills it also prints how they connect: which skill names which, files one
// writes and another reads, and a suggested run order (--chain keeps the order given).
// Also importable: inventory(dir), link(results, {ordered}), formatText, formatLinks.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const IGNORE = new Set(["node_modules", ".git", "coverage", ".DS_Store"]);
const TEXT_EXT = new Set([".md", ".mdx", ".txt", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".json", ".yaml", ".yml", ".sh", ".py", ".css", ".html", ".mts", ".cts", ".toml", ".xml", ".kt", ".java", ".sql", ""]);
// Top-level folders whose paths, when named in markdown, must exist inside the skill.
export const OWN_DIRS = ["references", "scripts", "assets", "templates", "examples", "agents", "evals"];

export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let v = kv[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1).replace(/\\"/g, '"');
    }
    data[kv[1]] = v;
  }
  return { data, body: text.slice(m[0].length) };
}

export function walk(root) {
  const out = [];
  const rec = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (IGNORE.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) rec(full);
      else if (e.isFile()) out.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  rec(root);
  return out;
}

// Paths named in markdown: inside backticks or as link targets. Only those that start with
// one of OWN_DIRS (optionally prefixed by <skill>/ or ./) are treated as the skill's own files.
export function extractRefs(text) {
  const refs = new Set();
  const candidates = [];
  // fenced code blocks first (commands like `node <skill>/scripts/x.mjs`), then inline code
  const unfenced = text.replace(/^```[^\n]*\n([\s\S]*?)^```/gm, (_, code) => {
    candidates.push(code);
    return "";
  });
  for (const m of unfenced.matchAll(/`([^`\n]+)`/g)) candidates.push(m[1]);
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) candidates.push(m[1]);
  for (let c of candidates) {
    for (let tok of c.split(/\s+/)) {
      tok = tok.replace(/^<skill>\//, "").replace(/^\.\//, "").replace(/[),.;:]+$/, "");
      const top = tok.split("/")[0];
      // a bare "assets/" is a generic mention, not a path
      if (!OWN_DIRS.includes(top) || tok.length <= top.length + 1) continue;
      if (/[*{}<>]/.test(tok)) {
        // glob or placeholder: keep the fixed prefix as a folder reference
        const fixed = tok.split(/[*{}<>]/)[0].replace(/[^/]*$/, "");
        if (fixed.includes("/")) refs.add(fixed);
        continue;
      }
      refs.add(tok);
    }
  }
  return [...refs].sort();
}

// Project files a skill reads or writes, guessed per line from the verbs around the path.
// Hints only: the explainer confirms them by reading.
const FILE_RE = /(?<![\w/.{}<>*-])((?:\.?[\w{}<>*-]+\/)*[\w{}<>*.-]*[\w}>*]\.(?:md|json|ya?ml|txt|csv|html|xml|log|env))(?![\w/])/g;
const WRITE_WORDS = /\b(?:writes?|writing|written|creates?|creating|generates?|generating|produces?|producing|persist|saves?|stores?|updates?|updating|appends?|bump|overwrites?|outputs?|adds?|copy|copies)\b|เขียน|สร้าง|บันทึก|อัปเดต/gi;
const READ_WORDS = /\b(?:reads?|reading|re-read|checks?|checking|cross-reference|opens?|loads?|uses?|using|scans?|against|exists?|per|noted|follows?|see)\b|อ่าน|ตรวจ/gi;

// The verb nearest before the path wins ("read X, then write Y"); then the heading/table
// context; then the first verb after the path.
function verbFor(line, at, ctx = "") {
  const hits = [];
  for (const m of line.matchAll(WRITE_WORDS)) hits.push({ at: m.index, kind: "write" });
  for (const m of line.matchAll(READ_WORDS)) hits.push({ at: m.index, kind: "read" });
  const prev = hits.filter((h) => h.at < at).sort((a, b) => b.at - a.at)[0];
  const next = hits.filter((h) => h.at > at).sort((a, b) => a.at - b.at)[0];
  const fromCtx = ctx ? verbFor(ctx, ctx.length) : undefined;
  return prev?.kind ?? fromCtx ?? next?.kind;
}

export function normalizePath(p) {
  return p.replace(/^\.\//, "").replace(/\{[^}]*\}|<[^>]*>/g, "*").replace(/\*+/g, "*");
}

// "docs/codebase/CODEBASE.md" matches "CODEBASE.md"; "*" matches within one path segment.
export function samePath(a, b) {
  const re = (p) => new RegExp("(^|/)" + p.replace(/[.+?^$()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*") + "$");
  return re(a).test(b) || re(b).test(a);
}

// Text split into sentences, with wrapped lines and list items joined, so a verb on one
// line still counts for a path on the next. Each sentence carries its context: the last
// heading, plus the header row when it is a table row ("## 4. Write" over "| File |").
export function sentences(text) {
  const out = [];
  let heading = "";
  let tableHead = "";
  let prevTable = false;
  const chunks = [];
  let prevHeading = true;
  for (const line of text.split(/\r?\n/)) {
    const starts = prevHeading || /^\s*(?:$|[-*|#>]|\d+\.\s|```)/.test(line);
    if (starts || !chunks.length) chunks.push(line);
    else chunks[chunks.length - 1] += "\n" + line;
    prevHeading = /^#{1,6} /.test(line.trim());
  }
  for (const chunk of chunks) {
    const t = chunk.trim();
    const isHeading = /^#{1,6} /.test(t);
    if (isHeading) heading = t;
    const isRow = t.startsWith("|");
    if (isRow && !prevTable) tableHead = t;
    prevTable = isRow;
    const ctx = isRow ? `${heading} ${tableHead}` : heading;
    const joined = chunk.replace(/\s*\r?\n\s*/g, " ");
    for (const text of isHeading ? [joined] : joined.split(/(?<=[a-z)`"'][.!?:])\s+(?=[A-Z*`])/)) out.push({ text, ctx });
  }
  return out;
}

export function extractHandoffs(text) {
  const reads = new Set();
  const writes = new Set();
  const mentions = new Set();
  for (const { text: line, ctx } of sentences(text)) {
    for (const m of line.matchAll(FILE_RE)) {
      const raw = m[1].replace(/^<skill>\//, "");
      if (OWN_DIRS.includes(raw.split("/")[0]) || /(^|\/)SKILL\.md$/.test(raw) || /:\/\//.test(line.slice(Math.max(0, m.index - 12), m.index))) continue;
      const p = normalizePath(raw);
      // "CODEBASE.md's Testing section" / "per X" name a source to read
      const kind = /^'s\b/.test(line.slice(m.index + m[1].length)) ? "read" : verbFor(line, m.index, ctx);
      (kind === "write" ? writes : kind === "read" ? reads : mentions).add(p);
    }
  }
  for (const p of [...reads, ...writes]) mentions.delete(p);
  return { reads: [...reads].sort(), writes: [...writes].sort(), mentions: [...mentions].sort() };
}

const lineCount = (full) => {
  const t = fs.readFileSync(full, "utf8");
  return t.length === 0 ? 0 : t.split(/\r?\n/).length - (t.endsWith("\n") ? 1 : 0);
};

export function inventory(arg = ".") {
  let dir = path.resolve(arg);
  if (fs.existsSync(dir) && fs.statSync(dir).isFile()) dir = path.dirname(dir);
  const skillMd = path.join(dir, "SKILL.md");
  if (!fs.existsSync(skillMd)) return { dir, error: "SKILL.md not found" };

  const skillText = fs.readFileSync(skillMd, "utf8");
  const { data: frontmatter, body } = parseFrontmatter(skillText);
  const files = walk(dir).map((rel) => {
    const full = path.join(dir, rel);
    const text = TEXT_EXT.has(path.extname(rel).toLowerCase());
    return text ? { path: rel, lines: lineCount(full) } : { path: rel, bytes: fs.statSync(full).size };
  });
  const fileSet = new Set(files.map((f) => f.path));

  // Links from SKILL.md, then transitively from every linked markdown file.
  const linkedFrom = new Map(); // ref -> first file that named it
  const broken = [];
  const queue = ["SKILL.md"];
  const seen = new Set();
  const resolveRef = (ref) => {
    const clean = ref.replace(/\/$/, "");
    if (fileSet.has(clean)) return { kind: "file", path: clean };
    if (files.some((f) => f.path.startsWith(clean + "/"))) return { kind: "dir", path: clean + "/" };
    return null;
  };
  while (queue.length) {
    const cur = queue.shift();
    if (seen.has(cur)) continue;
    seen.add(cur);
    const text = fs.readFileSync(path.join(dir, cur), "utf8");
    for (const ref of extractRefs(text)) {
      const hit = resolveRef(ref);
      if (!hit) {
        if (!broken.some((b) => b.ref === ref)) broken.push({ ref, in: cur });
        continue;
      }
      if (!linkedFrom.has(hit.path)) linkedFrom.set(hit.path, cur);
      if (hit.kind === "file" && hit.path.endsWith(".md")) queue.push(hit.path);
    }
  }

  const isLinked = (p) => p === "SKILL.md" || linkedFrom.has(p) || [...linkedFrom.keys()].some((k) => k.endsWith("/") && p.startsWith(k));
  const unlinked = files.map((f) => f.path).filter((p) => !isLinked(p));
  const linked = [...linkedFrom.entries()].map(([p, from]) => ({ path: p, from })).sort((a, b) => a.path.localeCompare(b.path));

  const groups = {};
  for (const f of files) {
    const top = f.path.includes("/") ? f.path.split("/")[0] + "/" : "(root)";
    groups[top] = (groups[top] ?? 0) + 1;
  }

  return {
    dir,
    name: frontmatter.name ?? path.basename(dir),
    frontmatter,
    skillMdLines: lineCount(skillMd),
    bodyHeadings: [...body.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1]),
    files,
    groups,
    linked,
    broken,
    unlinked,
    handoffs: extractHandoffs(body),
    text: body,
  };
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Does `text` name skill `name`, directly or through a wildcard such as `codebase-summary-*`?
export function namesSkill(text, name) {
  const bare = name.replace(/^.*:/, "");
  if (new RegExp(`(^|[^\\w-])${escapeRe(bare)}(?![\\w-])`).test(text)) return true;
  for (const m of text.matchAll(/([a-z0-9][a-z0-9-]*-)\*/g)) if (bare.startsWith(m[1])) return true;
  return false;
}

// How several skills connect. ordered=true keeps the given order (a chain the user fixed);
// otherwise writers are placed before readers, ties keep the given order.
export function link(results, { ordered = false } = {}) {
  const ok = results.filter((r) => !r.error);
  const names = ok.map((r) => r.name);
  const calls = [];
  for (const a of ok) for (const b of ok) if (a !== b && namesSkill(a.text, b.name)) calls.push({ from: a.name, to: b.name });
  const handoffs = [];
  for (const a of ok)
    for (const b of ok) {
      if (a === b) continue;
      for (const w of a.handoffs.writes)
        for (const r of b.handoffs.reads) if (samePath(w, r)) handoffs.push({ from: a.name, to: b.name, wrote: w, read: r });
    }
  // Run-before edges: a writer runs before its reader; a skill named one-way by another is a
  // pre-step of it (dev-workflow names requirement-version-resolver → resolver first),
  // unless files flow the other way.
  const before = handoffs.map((h) => [h.from, h.to]);
  for (const c of calls) {
    const mutual = calls.some((d) => d.from === c.to && d.to === c.from);
    if (!mutual && !handoffs.some((h) => h.from === c.from && h.to === c.to)) before.push([c.to, c.from]);
  }
  let order = names;
  let cycle = false;
  if (!ordered) {
    const left = [...names];
    order = [];
    while (left.length) {
      const next = left.find((n) => !before.some(([a, b]) => b === n && left.includes(a)));
      if (!next) {
        cycle = true;
        order.push(...left);
        break;
      }
      order.push(next);
      left.splice(left.indexOf(next), 1);
    }
  }
  const pos = (n) => order.indexOf(n);
  const backwards = handoffs.filter((h) => pos(h.from) > pos(h.to));
  return { order, ordered, cycle, calls, handoffs, backwards };
}

export function formatLinks(l) {
  const L = ["# Links between skills", ""];
  L.push(`## ${l.ordered ? "Order (as given)" : "Suggested order (writers before readers, named pre-steps first)"}`, "", l.order.join(" → "));
  if (l.cycle) L.push("", "- ⚠️ files are passed in a cycle; order could not be derived");
  L.push("", "## Names another skill", "");
  for (const c of l.calls) L.push(`- ${c.from} names ${c.to}`);
  if (!l.calls.length) L.push("- none");
  L.push("", "## Handoff files (written by one, read by another)", "");
  for (const h of l.handoffs) L.push(`- ${h.from} writes \`${h.wrote}\` → ${h.to} reads \`${h.read}\``);
  if (!l.handoffs.length) L.push("- none found (check by reading: output may be passed in chat, not files)");
  L.push("", "## Read before written in this order", "");
  for (const b of l.backwards) L.push(`- ⚠️ ${b.to} reads \`${b.read}\` but ${b.from} (later) writes it`);
  if (!l.backwards.length) L.push("- none");
  return L.join("\n") + "\n";
}

export function formatText(r) {
  if (r.error) return `# Skill inventory\n\n${r.dir}: ${r.error}\n`;
  const L = [];
  L.push(`# Skill inventory: ${r.name}`, "", `Folder: ${r.dir}`, "");
  L.push("## Frontmatter", "");
  for (const [k, v] of Object.entries(r.frontmatter)) L.push(`- **${k}**: ${v}`);
  if (!r.frontmatter.description) L.push("- ⚠️ no `description`: the skill may never be picked automatically");
  if (!r.frontmatter["argument-hint"]) L.push("- (no `argument-hint`)");
  L.push("", `## SKILL.md (${r.skillMdLines} lines) sections`, "");
  for (const h of r.bodyHeadings) L.push(`- ${h}`);
  L.push("", `## Files (${r.files.length})`, "");
  L.push(Object.entries(r.groups).map(([g, n]) => `${g} ${n}`).join(" · "), "");
  const big = r.files.length > 40;
  for (const f of r.files) {
    if (big && f.path.split("/").length > 3 && !f.path.endsWith(".md")) continue;
    L.push(`- ${f.path} (${f.lines != null ? `${f.lines} lines` : `${f.bytes} bytes`})`);
  }
  if (big) L.push(`- …deep non-markdown files hidden (${r.files.length} total); see --json`);
  L.push("", "## Linked from the skill's markdown", "");
  for (const l of r.linked) L.push(`- ${l.path} ← ${l.from}`);
  if (!r.linked.length) L.push("- (none)");
  L.push("", "## Broken (named but missing)", "");
  for (const b of r.broken) L.push(`- ⚠️ ${b.ref} (in ${b.in})`);
  if (!r.broken.length) L.push("- none");
  L.push("", "## Unlinked (no markdown names them)", "");
  for (const u of r.unlinked) L.push(`- ${u}`);
  if (!r.unlinked.length) L.push("- none");
  L.push("", "## Project files it reads / writes (hints from verbs; confirm by reading)", "");
  const h = r.handoffs;
  L.push(`- reads: ${h.reads.join(", ") || "none"}`, `- writes: ${h.writes.join(", ") || "none"}`);
  if (h.mentions.length) L.push(`- named only: ${h.mentions.join(", ")}`);
  return L.join("\n") + "\n";
}

export function main(argv = process.argv.slice(2), out = process.stdout) {
  const json = argv.includes("--json");
  const targets = argv.filter((a) => !a.startsWith("--"));
  if (targets.length <= 1) {
    const r = inventory(targets[0] ?? ".");
    const { text, ...rest } = r;
    out.write(json ? JSON.stringify(rest, null, 2) + "\n" : formatText(r));
    return r.error ? 1 : 0;
  }
  const results = targets.map((t) => inventory(t));
  const links = link(results, { ordered: argv.includes("--chain") });
  if (json) out.write(JSON.stringify({ skills: results.map(({ text, ...rest }) => rest), links }, null, 2) + "\n");
  else out.write(results.map(formatText).join("\n---\n\n") + "\n---\n\n" + formatLinks(links));
  return results.some((r) => r.error) ? 1 : 0;
}

/* c8 ignore next 3 */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
