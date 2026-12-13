#!/usr/bin/env node
// Convert the starter-template tests (written for vitest) to Jest, in place.
// Usage: node vitest-to-jest.mjs <file-or-dir> [...more]   (only *.test.ts(x) files are touched)
// The templates avoid vitest-only APIs, so the conversion is a rename:
//   import {...} from "vitest" → removed (Jest globals, typed by @types/jest)
//   vi.* → jest.*, vi.importActual → jest.requireActual, @vitest-environment → @jest-environment
// Anything without a Jest equivalent is reported, never guessed.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const UNSUPPORTED = ["vi.hoisted", "vi.stubEnv", "vi.stubGlobal", "vi.unstubAllEnvs", "vi.unstubAllGlobals", "importOriginal", "vi.waitFor", "expect.poll"];
const TEST_FILE = /\.test\.(ts|tsx|js|jsx|mts|mjs)$/;

export function convertSource(src) {
  const warnings = UNSUPPORTED.filter((api) => src.includes(api)).map((api) => `${api} has no direct Jest equivalent: rewrite by hand`);
  const code = src
    .replace(/^import\s+(type\s+)?\{[^}]*\}\s+from\s+["']vitest["'];?[ \t]*\r?\n/gm, "")
    .replace(/@vitest-environment/g, "@jest-environment")
    .replace(/\bvi\.importActual\b/g, "jest.requireActual")
    .replace(/\bvi\.importMock\b/g, "jest.requireMock")
    .replace(/(?<![\w$.])vi\./g, "jest.");
  return { code, changed: code !== src, warnings };
}

export function listTestFiles(target) {
  if (!fs.statSync(target).isDirectory()) return TEST_FILE.test(target) ? [target] : [];
  return fs.readdirSync(target, { withFileTypes: true }).flatMap((e) =>
    e.name === "node_modules" ? [] : listTestFiles(path.join(target, e.name)),
  );
}

export function convertPaths(targets) {
  const report = [];
  for (const file of targets.flatMap(listTestFiles)) {
    const { code, changed, warnings } = convertSource(fs.readFileSync(file, "utf8"));
    if (changed) fs.writeFileSync(file, code);
    report.push({ file, changed, warnings });
  }
  return report;
}

export function main(argv = process.argv.slice(2), log = console.log) {
  if (argv.length === 0) {
    log("usage: vitest-to-jest.mjs <file-or-dir> [...more]");
    return 1;
  }
  const report = convertPaths(argv);
  for (const r of report) {
    log(`${r.changed ? "converted" : "unchanged"} ${r.file}`);
    for (const w of r.warnings) log(`  ⚠ ${w}`);
  }
  return report.some((r) => r.warnings.length) ? 2 : 0;
}

const invokedDirectly = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) process.exitCode = main();
