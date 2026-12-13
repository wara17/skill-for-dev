#!/usr/bin/env node
// Read-only inventory of a skill folder, used as the reading list for skill-explainer.
// Usage: node skill-inventory.mjs <skill-dir | path/to/SKILL.md> [--json]
// Prints: frontmatter, files with line counts, which files the skill's markdown links to,
// paths it names that do not exist (broken) and files nothing links to (unlinked).
// Also importable: inventory(dir) → result object, formatText(result) → markdown.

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

const lineCount = (full) => {
  const t = fs.readFileSync(full, "utf8");
  return t.length === 0 ? 0 : t.split(/\r?\n/).length - (t.endsWith("\n") ? 1 : 0);
};

export function inventory(arg = ".") {
  let dir = path.resolve(arg);
  if (fs.existsSync(dir) && fs.statSync(dir).isFile()) dir = path.dirname(dir);
  const skillMd = path.join(dir, "SKILL.md");
  if (!fs.existsSync(skillMd)) return { dir, error: "SKILL.md not found" };

  const { data: frontmatter, body } = parseFrontmatter(fs.readFileSync(skillMd, "utf8"));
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
  };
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
  return L.join("\n") + "\n";
}

export function main(argv = process.argv.slice(2), out = process.stdout) {
  const json = argv.includes("--json");
  const target = argv.find((a) => !a.startsWith("--")) ?? ".";
  const r = inventory(target);
  out.write(json ? JSON.stringify(r, null, 2) + "\n" : formatText(r));
  return r.error ? 1 : 0;
}

/* c8 ignore next 3 */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
