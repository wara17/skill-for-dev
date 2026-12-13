// Tests for kiritor/skills/next-js-starto/scripts/vitest-to-jest.mjs
// Run: node --test tests/kiritor/vitest-to-jest.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(here, "../../kiritor/skills/next-js-starto/scripts/vitest-to-jest.mjs");
const TEMPLATES = path.resolve(here, "../../kiritor/skills/next-js-starto/assets/templates");
const { convertSource, convertPaths, listTestFiles, main } = await import(SCRIPT);

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v2j-"));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return dir;
}

test("renames vitest APIs to Jest and drops the vitest import", () => {
  const src = [
    "/** @vitest-environment node */",
    'import { beforeEach, describe, expect, it, vi } from "vitest";',
    'import type { Mock } from "vitest";',
    'const mockGet = vi.fn();',
    'vi.mock("./x", () => ({ get: () => mockGet() }));',
    'const real = await vi.importActual("./y"); const m = await vi.importMock("./z");',
    "const obj = { vi: 1 }; obj.vi.x; const tvi = 2;",
  ].join("\n");
  const { code, changed, warnings } = convertSource(src);
  assert.equal(changed, true);
  assert.deepEqual(warnings, []);
  assert.equal(code, [
    "/** @jest-environment node */",
    "const mockGet = jest.fn();",
    'jest.mock("./x", () => ({ get: () => mockGet() }));',
    'const real = await jest.requireActual("./y"); const m = await jest.requireMock("./z");',
    "const obj = { vi: 1 }; obj.vi.x; const tvi = 2;",
  ].join("\n"));
});

test("reports vitest-only APIs instead of guessing", () => {
  const { warnings } = convertSource('const a = vi.hoisted(() => 1); vi.stubEnv("A", "1"); vi.stubGlobal("fetch", f);');
  assert.deepEqual(warnings, [
    "vi.hoisted has no direct Jest equivalent: rewrite by hand",
    "vi.stubEnv has no direct Jest equivalent: rewrite by hand",
    "vi.stubGlobal has no direct Jest equivalent: rewrite by hand",
  ]);
});

test("code without vitest is unchanged", () => {
  assert.deepEqual(convertSource("expect(1).toBe(1);"), { code: "expect(1).toBe(1);", changed: false, warnings: [] });
});

test("listTestFiles walks folders, skips node_modules and non-test files", () => {
  const dir = fixture({ "src/a.test.ts": "", "src/b.ts": "", "src/c/d.test.tsx": "", "node_modules/x/e.test.ts": "" });
  assert.deepEqual(listTestFiles(dir).map((f) => path.relative(dir, f)).sort(), ["src/a.test.ts", "src/c/d.test.tsx"]);
  assert.deepEqual(listTestFiles(path.join(dir, "src/b.ts")), []);
  assert.deepEqual(listTestFiles(path.join(dir, "src/a.test.ts")), [path.join(dir, "src/a.test.ts")]);
});

test("convertPaths rewrites files in place and reports each", () => {
  const dir = fixture({ "a.test.ts": 'import { vi } from "vitest";\nvi.fn();\n', "b.test.ts": "expect(1).toBe(1);\n" });
  const report = convertPaths([dir]);
  assert.deepEqual(report.map((r) => [path.basename(r.file), r.changed]).sort(), [["a.test.ts", true], ["b.test.ts", false]]);
  assert.equal(fs.readFileSync(path.join(dir, "a.test.ts"), "utf8"), "jest.fn();\n");
});

test("main: usage, success and warning exit codes", () => {
  const logs = [];
  assert.equal(main([], (x) => logs.push(x)), 1);
  assert.match(logs[0], /usage/);

  const ok = fixture({ "a.test.ts": "vi.fn();" , "b.test.ts": "x" });
  logs.length = 0;
  assert.equal(main([ok], (x) => logs.push(x)), 0);
  assert.ok(logs.some((l) => l.startsWith("converted")) && logs.some((l) => l.startsWith("unchanged")));

  const bad = fixture({ "a.test.ts": "vi.stubEnv('A','1');" });
  logs.length = 0;
  assert.equal(main([bad], (x) => logs.push(x)), 2);
  assert.ok(logs.some((l) => l.includes("⚠ vi.stubEnv")));
});

test("CLI runs and sets the exit code", () => {
  const dir = fixture({ "a.test.ts": "vi.fn();" });
  assert.match(execFileSync("node", [SCRIPT, dir], { encoding: "utf8" }), /converted/);
  assert.throws(() => execFileSync("node", [SCRIPT], { stdio: "pipe" }), (e) => e.status === 1);
});

test("every starter template test converts without warnings", () => {
  const files = listTestFiles(TEMPLATES);
  assert.ok(files.length >= 20);
  for (const f of files) {
    const { warnings, code } = convertSource(fs.readFileSync(f, "utf8"));
    assert.deepEqual(warnings, [], f);
    assert.doesNotMatch(code, /vitest"|\bvi\./, f);
  }
});
