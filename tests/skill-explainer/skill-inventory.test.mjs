// Tests for skill-explainer/skills/skill-explainer/scripts/skill-inventory.mjs
// Run: node --test tests/skill-explainer/skill-inventory.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(here, "../../skill-explainer/skills/skill-explainer/scripts/skill-inventory.mjs");
const REPO = path.resolve(here, "../..");
// every plugin folder in this repo that has skills/<name>/SKILL.md
const repoSkills = () =>
  fs.readdirSync(REPO).flatMap((p) => {
    const d = path.join(REPO, p, "skills");
    return fs.existsSync(d) ? fs.readdirSync(d).map((n) => path.join(d, n)) : [];
  });
const { inventory, formatText, main, parseFrontmatter, extractRefs, walk } = await import(SCRIPT);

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

test("every skill in this repo has no broken or unlinked files", () => {
  const dirs = repoSkills();
  assert.ok(dirs.length >= 2);
  for (const dir of dirs) {
    const r = inventory(dir);
    assert.deepEqual(r.broken, [], `${dir} broken`);
    assert.deepEqual(r.unlinked, [], `${dir} unlinked`);
  }
});
