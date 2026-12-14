// Tests for kiritor/skills/skill-explainer/scripts/skill-inventory.mjs
// Run: node --test tests/kiritor/skill-inventory.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(here, "../../kiritor/skills/skill-explainer/scripts/skill-inventory.mjs");
const REPO_SKILLS = path.resolve(here, "../../kiritor/skills");
const { inventory, formatText, main, parseFrontmatter, extractRefs, walk, normalizePath, samePath, sentences, extractHandoffs, namesSkill, link, formatLinks } =
  await import(SCRIPT);

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inv-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};

test("parseFrontmatter reads quoted and plain values", () => {
  const { data, body } = parseFrontmatter('---\nname: x\ndescription: "say \\"hi\\""\nhint: \'a\'\n# comment\n---\nBody');
  assert.deepEqual(data, { name: "x", description: 'say "hi"', hint: "a" });
  assert.equal(body, "Body");
});

test("parseFrontmatter without frontmatter returns the whole text", () => {
  assert.deepEqual(parseFrontmatter("# Hi"), { data: {}, body: "# Hi" });
});

test("extractRefs finds inline, fenced, link and glob paths, ignores others", () => {
  const md = [
    "Read `references/a.md` and [b](references/b.md).",
    "```bash",
    "node <skill>/scripts/run.mjs <root>",
    "```",
    "Copy `assets/templates/**` and `./templates/x.ts`, also `assets/` alone.",
    "Write `docs/conventions/ui.md` and `references/<lib>.md`.",
    "Glob at top: `references/*.md`.",
  ].join("\n");
  assert.deepEqual(extractRefs(md), [
    "assets/templates/",
    "references/",
    "references/a.md",
    "references/b.md",
    "scripts/run.mjs",
    "templates/x.ts",
  ]);
});

test("walk skips ignored folders and sorts", () => {
  const dir = fixture({ "b.md": "", "a/x.md": "", "node_modules/z.js": "", ".git/HEAD": "" });
  assert.deepEqual(walk(dir), ["a/x.md", "b.md"]);
});

test("inventory reports linked, transitive, broken and unlinked files", () => {
  const dir = fixture({
    "SKILL.md": '---\nname: demo\ndescription: "d"\nargument-hint: "[x]"\n---\n## Step 1\nSee `references/a.md`, `references/missing.md`.\n### Sub\n`assets/tpl/`\n',
    "references/a.md": "Then `references/b.md`.\n",
    "references/b.md": "Loop back `references/a.md`.",
    "references/orphan.md": "",
    "assets/tpl/one.ts": "x\ny\n",
    "assets/logo.png": "\x89PNG",
    "empty.txt": "",
  });
  const r = inventory(dir);
  assert.equal(r.name, "demo");
  assert.equal(r.skillMdLines, 9);
  assert.deepEqual(r.bodyHeadings, ["Step 1", "Sub"]);
  assert.deepEqual(r.linked.map((l) => `${l.path}<-${l.from}`), [
    "assets/tpl/<-SKILL.md",
    "references/a.md<-SKILL.md",
    "references/b.md<-references/a.md",
  ]);
  assert.deepEqual(r.broken, [{ ref: "references/missing.md", in: "SKILL.md" }]);
  assert.deepEqual(r.unlinked, ["assets/logo.png", "empty.txt", "references/orphan.md"]);
  assert.deepEqual(r.files.find((f) => f.path === "assets/tpl/one.ts"), { path: "assets/tpl/one.ts", lines: 2 });
  assert.equal(r.files.find((f) => f.path === "empty.txt").lines, 0);
  assert.ok(r.files.find((f) => f.path === "assets/logo.png").bytes > 0);
  assert.deepEqual(r.groups, { "(root)": 2, "assets/": 2, "references/": 3 });

  const t = formatText(r);
  assert.match(t, /# Skill inventory: demo/);
  assert.match(t, /⚠️ references\/missing\.md \(in SKILL\.md\)/);
  assert.match(t, /- references\/orphan\.md/);
  assert.match(t, /assets\/logo\.png \(\d+ bytes\)/);
});

test("inventory accepts a path to SKILL.md and handles missing frontmatter", () => {
  const dir = fixture({ "SKILL.md": "# Plain\n" });
  const r = inventory(path.join(dir, "SKILL.md"));
  assert.equal(r.name, path.basename(dir));
  const t = formatText(r);
  assert.match(t, /no `description`/);
  assert.match(t, /no `argument-hint`/);
  assert.match(t, /## Linked[\s\S]*- \(none\)/);
  assert.match(t, /## Broken[\s\S]*- none/);
  assert.match(t, /## Unlinked[\s\S]*- none/);
});

test("inventory errors when there is no SKILL.md", () => {
  const dir = fixture({ "x.md": "" });
  const r = inventory(dir);
  assert.equal(r.error, "SKILL.md not found");
  assert.match(formatText(r), /SKILL\.md not found/);
  const out = sink();
  assert.equal(main([dir], out), 1);
  assert.match(out.text, /not found/);
});

test("large skills hide deep non-markdown files in text output", () => {
  const files = { "SKILL.md": "---\nname: big\n---\n`assets/t/`" };
  for (let i = 0; i < 45; i++) files[`assets/t/d/f${i}.ts`] = "x";
  const r = inventory(fixture(files));
  const t = formatText(r);
  assert.doesNotMatch(t, /f0\.ts/);
  assert.match(t, /deep non-markdown files hidden \(46 total\)/);
});

test("main prints JSON with --json and defaults to cwd", () => {
  const dir = fixture({ "SKILL.md": "---\nname: j\n---\n" });
  const out = sink();
  assert.equal(main([dir, "--json"], out), 0);
  assert.equal(JSON.parse(out.text).name, "j");
  const prev = process.cwd();
  process.chdir(dir);
  try {
    const o2 = sink();
    assert.equal(main([], o2), 0);
    assert.match(o2.text, /Skill inventory: j/);
  } finally {
    process.chdir(prev);
  }
});

test("CLI runs end to end", () => {
  const dir = fixture({ "SKILL.md": "---\nname: cli\n---\n" });
  assert.match(execFileSync("node", [SCRIPT, dir], { encoding: "utf8" }), /Skill inventory: cli/);
});

test("real kiritor skills have no broken or unlinked files", () => {
  for (const name of fs.readdirSync(REPO_SKILLS)) {
    const r = inventory(path.join(REPO_SKILLS, name));
    assert.deepEqual(r.broken, [], `${name} broken`);
    assert.deepEqual(r.unlinked, [], `${name} unlinked`);
  }
});

test("normalizePath and samePath handle placeholders, globs and folders", () => {
  assert.equal(normalizePath("./.task/{branch-or-ticket-slug}-ac.md"), ".task/*-ac.md");
  assert.equal(normalizePath("docs/<a>{b}.md"), "docs/*.md");
  assert.ok(samePath("CODEBASE.md", "docs/codebase/CODEBASE.md"));
  assert.ok(samePath("docs/codebase/CODEBASE.md", "CODEBASE.md"));
  assert.ok(samePath(".task/*-ac.md", ".task/fix-1-ac.md"));
  assert.ok(!samePath("ACODEBASE.md", "CODEBASE.md"));
  assert.ok(!samePath(".task/*.md", ".task/a/b.md"));
});

test("sentences join wrapped lines and carry heading and table context", () => {
  const s = sentences("## 4. Write\nSome text\nwraps here. Next one.\n\n| File | Content |\n|---|---|\n| `a.md` | x |\n- item");
  assert.deepEqual(s.map((x) => x.text), ["## 4. Write", "Some text wraps here.", "Next one.", "", "| File | Content |", "|---|---|", "| `a.md` | x |", "- item"]);
  assert.equal(s[6].ctx, "## 4. Write | File | Content |");
  assert.equal(s[1].ctx, "## 4. Write");
});

test("extractHandoffs classifies reads, writes and plain mentions", () => {
  const md = [
    "1. Persist: write the checklist to",
    "   `.task/{slug}-ac.md` as boxes.",
    "2. Cross-reference against `docs/codebase/CODEBASE.md`.",
    "3. Follow the command noted in CODEBASE.md's Testing section.",
    "4. Plan, per README.md and then append to `NOTES.md`.",
    "Layout: `docs/tree.md` ← overview",
    "",
    "See `references/x.md`, `<skill>/scripts/a.mjs`, SKILL.md and https://example.com/a.md.",
    "",
    "## Write",
    "| File | Content |",
    "|---|---|",
    "| `docs/out.md` | From the template |",
    "Then เขียน `th.md` และอ่าน `th-in.md`.",
  ].join("\n");
  assert.deepEqual(extractHandoffs(md), {
    reads: ["CODEBASE.md", "README.md", "docs/codebase/CODEBASE.md", "th-in.md"],
    writes: [".task/*-ac.md", "NOTES.md", "docs/out.md", "th.md"],
    mentions: ["docs/tree.md"],
  });
});

test("namesSkill matches whole names, plugin prefixes and wildcards", () => {
  assert.ok(namesSkill("run `requirement-version-resolver` first", "requirement-version-resolver"));
  assert.ok(namesSkill("use codebase-summary-* for the stack", "codebase-summary-kt"));
  assert.ok(namesSkill("then dev-workflow", "kiritor:dev-workflow"));
  assert.ok(!namesSkill("dev-workflow-th only", "dev-workflow"));
  assert.ok(!namesSkill("nothing here", "x"));
});

function chainFixture() {
  return {
    resolver: fixture({ "SKILL.md": "---\nname: resolver\n---\nFetch the page and print clean text.\n" }),
    summary: fixture({ "SKILL.md": "---\nname: summary-kt\n---\nScan the repo and write `docs/codebase/CODEBASE.md`.\nUsed by dev-flow.\n" }),
    dev: fixture({
      "SKILL.md": "---\nname: dev-flow\n---\nRun `resolver` first.\nRead `CODEBASE.md` (from summary-*) then write `.task/{slug}-ac.md`.\n",
    }),
  };
}

test("link finds calls and handoffs and derives an order", () => {
  const f = chainFixture();
  const rs = [inventory(f.dev), inventory(f.summary), inventory(f.resolver)];
  const l = link(rs);
  assert.deepEqual(l.order, ["summary-kt", "resolver", "dev-flow"]);
  assert.deepEqual(l.calls, [
    { from: "dev-flow", to: "summary-kt" },
    { from: "dev-flow", to: "resolver" },
    { from: "summary-kt", to: "dev-flow" },
  ]);
  assert.deepEqual(l.handoffs, [{ from: "summary-kt", to: "dev-flow", wrote: "docs/codebase/CODEBASE.md", read: "CODEBASE.md" }]);
  assert.deepEqual(l.backwards, []);
  assert.equal(l.cycle, false);
  const t = formatLinks(l);
  assert.match(t, /Suggested order[\s\S]*summary-kt → resolver → dev-flow/);
  assert.match(t, /summary-kt writes `docs\/codebase\/CODEBASE\.md` → dev-flow reads `CODEBASE\.md`/);
  assert.match(t, /## Read before written[\s\S]*- none/);
});

test("link keeps a fixed order and flags reads before writes", () => {
  const f = chainFixture();
  const l = link([inventory(f.dev), inventory(f.summary)], { ordered: true });
  assert.deepEqual(l.order, ["dev-flow", "summary-kt"]);
  assert.equal(l.backwards.length, 1);
  const t = formatLinks(l);
  assert.match(t, /Order \(as given\)/);
  assert.match(t, /⚠️ dev-flow reads `CODEBASE\.md` but summary-kt \(later\) writes it/);
});

test("link reports cycles, no links, and skips errors", () => {
  const a = fixture({ "SKILL.md": "---\nname: a\n---\nRead `x.md` and write `y.md`.\n" });
  const b = fixture({ "SKILL.md": "---\nname: b\n---\nRead `y.md` and write `x.md`.\n" });
  const l = link([inventory(a), inventory(b), inventory(fixture({}))]);
  assert.equal(l.cycle, true);
  assert.deepEqual(l.order, ["a", "b"]);
  assert.match(formatLinks(l), /cycle/);
  const none = formatLinks(link([inventory(fixture({ "SKILL.md": "---\nname: p\n---\n" })), inventory(fixture({ "SKILL.md": "---\nname: q\n---\n" }))]));
  assert.match(none, /## Names another skill\n\n- none/);
  assert.match(none, /none found/);
});

test("formatText lists handoff hints", () => {
  const t = formatText(inventory(chainFixture().dev));
  assert.match(t, /- reads: CODEBASE\.md/);
  assert.match(t, /- writes: \.task\/\*-ac\.md/);
  const t2 = formatText(inventory(fixture({ "SKILL.md": "---\nname: z\n---\nTree: `a.md`\n" })));
  assert.match(t2, /- reads: none\n- writes: none\n- named only: a\.md/);
});

test("main with several skills prints each inventory and the links, text and JSON", () => {
  const f = chainFixture();
  const out = sink();
  assert.equal(main([f.dev, f.summary, "--chain"], out), 0);
  assert.match(out.text, /Skill inventory: dev-flow[\s\S]*Skill inventory: summary-kt[\s\S]*# Links between skills[\s\S]*Order \(as given\)/);
  const j = sink();
  assert.equal(main([f.dev, f.summary, "--json"], j), 0);
  const parsed = JSON.parse(j.text);
  assert.deepEqual(parsed.skills.map((s) => s.name), ["dev-flow", "summary-kt"]);
  assert.equal(parsed.skills[0].text, undefined);
  assert.deepEqual(parsed.links.order, ["summary-kt", "dev-flow"]);
  const bad = sink();
  assert.equal(main([f.dev, fixture({})], bad), 1);
  const single = sink();
  main([f.dev, "--json"], single);
  assert.equal(JSON.parse(single.text).text, undefined);
});
