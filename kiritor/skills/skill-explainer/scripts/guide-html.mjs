#!/usr/bin/env node
// Turn a guide written by skill-explainer (markdown) into one self-contained HTML page:
// side table of contents, readable tables, copy buttons on code blocks, light and dark themes.
// No dependencies, no network: fonts are system fonts, CSS and JS are inline.
// Usage: node guide-html.mjs <guide.md> [out.html] [--force]
//   out.html defaults to the guide's path with .html. An existing file is never replaced
//   unless --force is given (exit code 2 tells the caller to ask the user first).
// Supports the markdown the guide templates use: headings, paragraphs, lists (nested,
// task boxes), tables, fenced code, blockquotes, horizontal rules, **bold**, `code`, links.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Links: http(s), mailto, anchors and relative paths only (no javascript: and the like).
export function safeHref(url) {
  const u = url.trim();
  if (/^[a-z][\w+.-]*:/i.test(u) && !/^(https?|mailto):/i.test(u)) return null;
  return u;
}

// Code spans are swapped for placeholders first, so **bold `code` text** and links around
// code still work, and nothing inside code is formatted.
export function inline(text) {
  const codes = [];
  const held = text.replace(/(`+)(.+?)\1(?!`)/g, (_, __, code) => {
    codes.push(`<code>${escapeHtml(code.trim() || code)}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  let h = escapeHtml(held);
  h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
    const href = safeHref(url.replace(/&amp;/g, "&"));
    return href === null ? label : `<a href="${escapeHtml(href)}">${label}</a>`;
  });
  return h.replace(/\u0000(\d+)\u0000/g, (_, n) => codes[n]);
}

export function slugify(text, used) {
  let base =
    text
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/[^\p{L}\p{N}\p{M}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-") || "section";
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}

// Split a table row on | that are not inside `code` and not escaped.
export function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (c === "`") {
      inCode = !inCode;
      cur += c;
    } else if (c === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

function renderList(items) {
  // items: {indent, ordered, text}; nest by indent
  const out = [];
  const build = (start, indent) => {
    const ordered = items[start].ordered;
    let html = ordered ? "<ol>" : "<ul>";
    let i = start;
    while (i < items.length && items[i].indent >= indent && !(items[i].indent === indent && items[i].ordered !== ordered)) {
      const it = items[i];
      let body = it.text;
      let cls = "";
      const task = /^\[([ xX])\]\s+(.*)$/.exec(body);
      if (task) {
        cls = ' class="task"';
        body = `<input type="checkbox" disabled${task[1] === " " ? "" : " checked"}> ${inline(task[2])}`;
      } else body = inline(body);
      i++;
      if (i < items.length && items[i].indent > it.indent) {
        const [sub, next] = build(i, items[i].indent);
        body += sub;
        i = next;
      }
      html += `<li${cls}>${body}</li>`;
    }
    html += ordered ? "</ol>" : "</ul>";
    return [html, i];
  };
  let i = 0;
  while (i < items.length) {
    const [html, next] = build(i, items[i].indent);
    out.push(html);
    i = next;
  }
  return out.join("");
}

// Markdown → { html, title, toc }. `breaks` joins paragraph lines with <br> (used in quotes).
export function render(md, { breaks = false, used = new Set(), toc = [] } = {}) {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let title = null;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^\s*(`{3,}|~{3,})\s*([\w+-]*)/.exec(line);
    if (fence) {
      const close = fence[1];
      const body = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(close)) body.push(lines[i++]);
      i++;
      const lang = fence[2] ? ` data-lang="${escapeHtml(fence[2])}"` : "";
      out.push(`<pre${lang}><code>${escapeHtml(body.join("\n"))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      const level = h[1].length;
      const content = inline(h[2]);
      if (level === 1 && title === null) {
        title = h[2].replace(/`/g, "");
        out.push(`<h1>${content}</h1>`);
      } else {
        const id = slugify(content, used);
        if (level === 2) toc.push({ id, html: content });
        out.push(`<h${level} id="${id}">${content}</h${level}>`);
      }
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push("<hr>");
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(`<blockquote>${render(body.join("\n"), { breaks: true, used, toc: [] }).html}</blockquote>`);
      continue;
    }
    if (line.trim().startsWith("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = splitRow(line);
      const align = splitRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : ""));
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(splitRow(lines[i++]));
      const cell = (tag, c, k) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ""}>${inline(c)}</${tag}>`;
      let t = `<div class="table"><table><thead><tr>${head.map((c, k) => cell("th", c, k)).join("")}</tr></thead><tbody>`;
      for (const r of rows) {
        const warn = r.some((c) => c.includes("⚠️") || c.includes("🔴")) ? ' class="warn"' : "";
        t += `<tr${warn}>${head.map((_, k) => cell("td", r[k] ?? "", k)).join("")}</tr>`;
      }
      out.push(t + "</tbody></table></div>");
      continue;
    }
    if (LIST_RE.test(line)) {
      const items = [];
      while (i < lines.length) {
        const m = LIST_RE.exec(lines[i]);
        if (m) {
          items.push({ indent: m[1].length, ordered: /\d/.test(m[2]), text: m[3] });
          i++;
        } else if (lines[i].trim() && /^\s+/.test(lines[i]) && !/^\s*(`{3,}|~{3,})/.test(lines[i])) {
          items[items.length - 1].text += " " + lines[i].trim();
          i++;
        } else break;
      }
      out.push(renderList(items));
      continue;
    }
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*(`{3,}|~{3,}|#{1,6}\s|>|\|)/.test(lines[i]) &&
      !LIST_RE.test(lines[i])
    )
      para.push(lines[i++].trim());
    if (!para.length) para.push(lines[i++].trim()); // a lone "|" line that is not a table
    out.push(`<p>${para.map(inline).join(breaks ? "<br>" : " ")}</p>`);
  }
  return { html: out.join("\n"), title, toc };
}

const CSS = `
:root{--bg:#f7f7f5;--card:#fff;--text:#1f2328;--muted:#5f6670;--line:#e4e4e0;--accent:#4f46e5;--accent-soft:#eef0ff;--code:#f1f1ee;--warn:#fff7e6;--warn-line:#f0c36d;--pre:#16181d;--pre-text:#e6e6e6}
@media (prefers-color-scheme:dark){:root{--bg:#121316;--card:#1a1c20;--text:#e6e6e3;--muted:#9aa0a8;--line:#2c2f35;--accent:#8b85ff;--accent-soft:#25244a;--code:#25272c;--warn:#2e2614;--warn-line:#8a6a2a;--pre:#0d0e11;--pre-text:#e6e6e6}}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans Thai","Sarabun","Leelawadee UI",Tahoma,sans-serif;-webkit-font-smoothing:antialiased}
.layout{display:grid;grid-template-columns:260px minmax(0,1fr);gap:32px;max-width:1240px;margin:0 auto;padding:32px 24px 80px}
nav{position:sticky;top:24px;align-self:start;max-height:calc(100vh - 48px);overflow:auto;font-size:14px}
nav .label{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 8px 12px}
nav a{display:block;padding:6px 12px;border-radius:8px;color:var(--muted);text-decoration:none;line-height:1.4;border-left:2px solid transparent}
nav a:hover{background:var(--card);color:var(--text)}
nav a.active{color:var(--accent);background:var(--accent-soft);border-left-color:var(--accent);font-weight:600}
main{min-width:0}
header.hero{padding:8px 4px 20px}
h1{font-size:30px;line-height:1.3;margin:0 0 12px;letter-spacing:-.01em}
h1 code{font-size:.85em}
.hero blockquote{margin:0;padding:12px 16px;border-left:3px solid var(--accent);background:var(--accent-soft);border-radius:0 10px 10px 0;color:var(--text);font-size:14px}
section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:8px 28px 20px;margin:0 0 18px;box-shadow:0 1px 2px rgba(0,0,0,.03)}
h2{font-size:21px;margin:18px 0 12px;padding-bottom:10px;border-bottom:1px solid var(--line)}
h3{font-size:17px;margin:22px 0 8px}
h4,h5,h6{font-size:15px;margin:18px 0 6px}
p{margin:10px 0}
a{color:var(--accent)}
code{font:13.5px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--code);padding:.12em .4em;border-radius:5px;word-break:break-word}
pre{position:relative;background:var(--pre);color:var(--pre-text);border-radius:10px;padding:16px 18px;overflow:auto;margin:12px 0}
pre code{background:none;padding:0;color:inherit;font-size:13px;white-space:pre;word-break:normal}
pre[data-lang]::before{content:attr(data-lang);position:absolute;top:6px;left:12px;font:11px ui-monospace,monospace;color:#8b8f98;text-transform:uppercase}
pre[data-lang]{padding-top:28px}
.copy{position:absolute;top:8px;right:8px;border:1px solid #3a3d44;background:#23262c;color:#cfd2d8;border-radius:6px;font:12px inherit;padding:3px 10px;cursor:pointer;opacity:.75}
.copy:hover{opacity:1}
.table{overflow-x:auto;margin:12px 0;border:1px solid var(--line);border-radius:10px}
table{border-collapse:collapse;width:100%;font-size:14.5px}
th,td{padding:9px 12px;text-align:left;vertical-align:top;border-bottom:1px solid var(--line)}
th{background:var(--code);font-weight:600;white-space:nowrap}
tbody tr:last-child td{border-bottom:0}
tbody tr:nth-child(even){background:color-mix(in srgb,var(--code) 40%,transparent)}
tr.warn td{background:var(--warn)}
tr.warn td:first-child{box-shadow:inset 3px 0 0 var(--warn-line)}
ul,ol{padding-left:24px;margin:8px 0}
li{margin:4px 0}
li.task{list-style:none;margin-left:-22px}
li.task input{margin-right:6px;transform:translateY(1px)}
blockquote{margin:12px 0;padding:8px 14px;border-left:3px solid var(--line);color:var(--muted)}
hr{border:0;border-top:1px solid var(--line);margin:20px 0}
footer{color:var(--muted);font-size:13px;text-align:center;margin-top:28px}
@media (max-width:900px){.layout{grid-template-columns:1fr;padding:16px 12px 60px}nav{position:static;max-height:none;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px}section{padding:4px 16px 14px}h1{font-size:24px}}
@media print{nav,.copy{display:none}.layout{display:block;padding:0}section{box-shadow:none;break-inside:avoid-page}body{background:#fff}}
`;

const JS = `
document.querySelectorAll("pre").forEach(function(pre){var b=document.createElement("button");b.className="copy";b.type="button";b.textContent="Copy";b.onclick=function(){var t=pre.querySelector("code").innerText;(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){b.textContent="Copied";setTimeout(function(){b.textContent="Copy"},1200)},function(){var r=document.createRange();r.selectNodeContents(pre);var s=getSelection();s.removeAllRanges();s.addRange(r)})};pre.appendChild(b)});
var links=[].slice.call(document.querySelectorAll("nav a"));if("IntersectionObserver" in window&&links.length){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){links.forEach(function(a){a.classList.toggle("active",a.getAttribute("href")==="#"+e.target.id)})}})},{rootMargin:"0px 0px -70% 0px"});document.querySelectorAll("h2[id]").forEach(function(h){io.observe(h)})}
`;

// Wrap each h2 and what follows it in a <section> card; what comes before the first h2 is the hero.
export function toPage(md, { source = "" } = {}) {
  const { html, title, toc } = render(md);
  const chunks = html.split(/\n(?=<h2 )/);
  let hero = "";
  const sections = [];
  for (const c of chunks) {
    if (c.startsWith("<h2 ")) sections.push(c);
    else hero += c;
  }
  const nav = toc.length
    ? `<nav><p class="label">สารบัญ</p>${toc.map((t) => `<a href="#${t.id}">${t.html}</a>`).join("")}</nav>`
    : "<nav></nav>";
  const pageTitle = escapeHtml(title ?? "Skill guide");
  return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pageTitle}</title>
<style>${CSS}</style>
</head>
<body>
<div class="layout">
${nav}
<main>
<header class="hero">${hero}</header>
${sections.map((s) => `<section>${s}</section>`).join("\n")}
<footer>skill-explainer${source ? ` · ${escapeHtml(source)}` : ""}</footer>
</main>
</div>
<script>${JS}</script>
</body>
</html>
`;
}

export function main(argv = process.argv.slice(2), out = process.stdout, err = process.stderr) {
  const force = argv.includes("--force");
  const [src, dest] = argv.filter((a) => !a.startsWith("--"));
  if (!src) {
    err.write("usage: guide-html.mjs <guide.md> [out.html] [--force]\n");
    return 1;
  }
  if (!fs.existsSync(src)) {
    err.write(`not found: ${src}\n`);
    return 1;
  }
  const target = dest ?? src.replace(/\.(md|markdown)$/i, "") + ".html";
  if (fs.existsSync(target) && !force) {
    err.write(`exists: ${target} (ask the user, then rerun with --force)\n`);
    return 2;
  }
  fs.writeFileSync(target, toPage(fs.readFileSync(src, "utf8"), { source: path.basename(src) }));
  out.write(`wrote ${target}\n`);
  return 0;
}

/* c8 ignore next 3 */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
