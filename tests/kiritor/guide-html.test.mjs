// Tests for kiritor/skills/skill-explainer/scripts/guide-html.mjs
// Run: node --test tests/kiritor/guide-html.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(here, "../../kiritor/skills/skill-explainer/scripts/guide-html.mjs");
const EXAMPLES = path.resolve(here, "../../kiritor/examples/skill-explainer");
const { escapeHtml, safeHref, inline, slugify, splitRow, render, toPage, main } = await import(SCRIPT);

const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ghtml-"));

test("escapeHtml and safeHref", () => {
  assert.equal(escapeHtml(`<a href="x">&</a>`), "&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;");
  assert.equal(safeHref("javascript:alert(1)"), null);
  assert.equal(safeHref("data:text/html,x"), null);
  assert.equal(safeHref(" https://x.y/a "), "https://x.y/a");
  assert.equal(safeHref("mailto:a@b.c"), "mailto:a@b.c");
  assert.equal(safeHref("../README.md#top"), "../README.md#top");
});

test("inline formats code, bold and links, and escapes everything else", () => {
  assert.equal(inline("run `a < b` now"), "run <code>a &lt; b</code> now");
  assert.equal(inline("**main is `dev-workflow` here**"), "<strong>main is <code>dev-workflow</code> here</strong>");
  assert.equal(inline("``x ` y``"), "<code>x ` y</code>");
  assert.equal(inline("`**not bold**`"), "<code>**not bold**</code>");
  assert.equal(inline("[doc](a.md?x=1&y=2) and [bad](javascript:x)"), '<a href="a.md?x=1&amp;y=2">doc</a> and bad');
  assert.equal(inline("<script>"), "&lt;script&gt;");
  assert.equal(inline("` `"), "<code> </code>");
});

test("slugify keeps Thai, drops punctuation and de-duplicates", () => {
  const used = new Set();
  assert.equal(slugify("2. ไฟล์ที่ส่งต่อกัน", used), "2-ไฟล์ที่ส่งต่อกัน");
  assert.equal(slugify("2. ไฟล์ที่ส่งต่อกัน", used), "2-ไฟล์ที่ส่งต่อกัน-2");
  assert.equal(slugify("<code>x</code> Y!", used), "x-y");
  assert.equal(slugify("!!!", used), "section");
});

test("splitRow respects code spans and escaped pipes", () => {
  assert.deepEqual(splitRow("| a | `b | c` | d \\| e |"), ["a", "`b | c`", "d | e"]);
  assert.deepEqual(splitRow("a | b"), ["a", "b"]);
});

test("render handles headings, toc, fences, quotes, tables, lists and paragraphs", () => {
  const md = [
    "# Title `x`",
    "",
    "> line one",
    "> line **two**",
    "",
    "## 1. Intro",
    "Para line",
    "continues.",
    "",
    "```bash",
    "echo <hi>",
    "```",
    "~~~",
    "plain",
    "~~~",
    "### Sub ###",
    "| a | b | c |",
    "|:---|---:|:---:|",
    "| ⚠️ x | `y` |",
    "| ok | 1 | 2 |",
    "- [ ] todo",
    "- [x] done",
    "  - nested",
    "    wrapped",
    "1. first",
    "---",
    "| lone pipe",
    "## 1. Intro",
  ].join("\n");
  const r = render(md);
  assert.equal(r.title, "Title x");
  assert.deepEqual(r.toc.map((t) => t.id), ["1-intro", "1-intro-2"]);
  const h = r.html;
  assert.match(h, /<h1>Title <code>x<\/code><\/h1>/);
  assert.match(h, /<blockquote><p>line one<br>line <strong>two<\/strong><\/p><\/blockquote>/);
  assert.match(h, /<p>Para line continues\.<\/p>/);
  assert.match(h, /<pre data-lang="bash"><code>echo &lt;hi&gt;<\/code><\/pre>/);
  assert.match(h, /<pre><code>plain<\/code><\/pre>/);
  assert.match(h, /<h3 id="sub">Sub<\/h3>/);
  assert.match(h, /<th style="text-align:right">b<\/th><th style="text-align:center">c<\/th>/);
  assert.match(h, /<tr class="warn"><td>⚠️ x<\/td><td style="text-align:right"><code>y<\/code><\/td><td style="text-align:center"><\/td><\/tr>/);
  assert.match(h, /<li class="task"><input type="checkbox" disabled> todo<\/li>/);
  assert.match(h, /<li class="task"><input type="checkbox" disabled checked> done<ul><li>nested wrapped<\/li><\/ul><\/li>/);
  assert.match(h, /<ol><li>first<\/li><\/ol>/);
  assert.match(h, /<hr>/);
  assert.match(h, /<p>\| lone pipe<\/p>/);
  assert.equal(render("\r\n\r\n").html, "");
});

test("lists: dedent back to a lower level and a list after a fence", () => {
  const h = render("  - deep\n- top\n```\n- not list\n```").html;
  assert.match(h, /<ul><li>deep<\/li><\/ul><ul><li>top<\/li><\/ul>/);
  assert.match(h, /<pre><code>- not list<\/code><\/pre>/);
});

test("toPage builds a full page with nav, hero, sections and no title fallback", () => {
  const page = toPage("# Guide\n\n> meta\n\n## One\ntext\n## Two\nmore", { source: "g.md" });
  assert.match(page, /^<!DOCTYPE html>/);
  assert.match(page, /<title>Guide<\/title>/);
  assert.match(page, /<nav><p class="label">สารบัญ<\/p><a href="#one">One<\/a><a href="#two">Two<\/a><\/nav>/);
  assert.match(page, /<header class="hero"><h1>Guide<\/h1>\n<blockquote>/);
  assert.equal((page.match(/<section>/g) || []).length, 2);
  assert.match(page, /skill-explainer · g\.md/);
  const bare = toPage("text only");
  assert.match(bare, /<title>Skill guide<\/title>/);
  assert.match(bare, /<nav><\/nav>/);
  assert.doesNotMatch(bare, /skill-explainer · /);
});

test("main writes next to the guide, refuses to overwrite without --force", () => {
  const dir = tmp();
  const md = path.join(dir, "GUIDE.md");
  fs.writeFileSync(md, "# G\n## A\nx\n");
  const out = sink();
  const err = sink();
  assert.equal(main([md], out, err), 0);
  assert.ok(fs.existsSync(path.join(dir, "GUIDE.html")));
  assert.match(out.text, /wrote .*GUIDE\.html/);
  assert.equal(main([md], out, err), 2);
  assert.match(err.text, /exists: .*--force/);
  assert.equal(main([md, "--force"], out, err), 0);
  const custom = path.join(dir, "x.html");
  assert.equal(main([md, custom], out, err), 0);
  assert.ok(fs.existsSync(custom));
});

test("main reports usage and missing files", () => {
  const err = sink();
  assert.equal(main([], sink(), err), 1);
  assert.match(err.text, /usage/);
  assert.equal(main(["/nope/x.md"], sink(), err), 1);
  assert.match(err.text, /not found/);
});

test("CLI runs end to end", () => {
  const dir = tmp();
  const md = path.join(dir, "a.md");
  fs.writeFileSync(md, "# A\n");
  assert.match(execFileSync("node", [SCRIPT, md], { encoding: "utf8" }), /wrote/);
});

test("example HTML files are up to date with their markdown", () => {
  for (const f of fs.readdirSync(EXAMPLES).filter((f) => f.endsWith(".md"))) {
    const html = path.join(EXAMPLES, f.replace(/\.md$/, ".html"));
    assert.ok(fs.existsSync(html), `${f} has no .html`);
    const expected = toPage(fs.readFileSync(path.join(EXAMPLES, f), "utf8"), { source: f });
    assert.equal(fs.readFileSync(html, "utf8"), expected, `${f}.html is stale: rerun guide-html.mjs --force`);
  }
});
