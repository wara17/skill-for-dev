// Regression tests for kiritor/skills/next-js-starto/scripts/detect-stack.mjs
// Run: node --test tests/kiritor/detect-stack.test.mjs
// Coverage gate (>=95%, currently 100%): see kiritor/TESTING.md section "Unit tests + coverage"
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(here, "../../kiritor/skills/next-js-starto/scripts/detect-stack.mjs");

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "starto-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content));
  }
  return dir;
}
const { detectStack, formatText, main, stripJsonComments } = await import(SCRIPT);
const scan = (dir, opts) => detectStack(dir, opts);
const cli = (...args) => execFileSync("node", [SCRIPT, ...args], { encoding: "utf8" });
const pkg = (deps, extra = {}) => ({ name: "t", dependencies: deps, ...extra });

test("empty folder is a new project", () => {
  const r = scan(fixture({ ".keep": "" }));
  assert.equal(r.emptyProject, true);
});

test("fresh App Router scaffold", () => {
  const r = scan(fixture({ "package.json": pkg({ next: "16.5.1", react: "19.3.1" }), "src/app/page.tsx": "export default function P(){return null}", "next.config.ts": "export default { cacheComponents: true }" }));
  assert.equal(r.structure.router, "app");
  assert.equal(r.structure.cacheComponents, true);
  assert.deepEqual(r.mfe.roles, []);
});

test("Pages Router only and both routers", () => {
  assert.equal(scan(fixture({ "package.json": pkg({ next: "15.3.0" }), "pages/index.tsx": "x" })).structure.router, "pages");
  assert.equal(scan(fixture({ "package.json": pkg({ next: "16.0.0" }), "app/page.tsx": "x", "pages/old.tsx": "x" })).structure.router, "both (mid-migration)");
});

test("middleware.ts flagged only on Next 16+", () => {
  assert.equal(scan(fixture({ "package.json": pkg({ next: "^15.3.0" }), "src/middleware.ts": "x", "src/app/page.tsx": "x" })).risks.middlewareOnNext16, false);
  assert.equal(scan(fixture({ "package.json": pkg({ next: "^16.1.0" }), "src/middleware.ts": "x", "src/app/page.tsx": "x" })).risks.middlewareOnNext16, true);
});

test("shadcn + tailwind detected, no antd", () => {
  const r = scan(fixture({ "package.json": pkg({ next: "16.5.1", tailwindcss: "^4", "@radix-ui/react-slot": "^1" }), "components.json": "{}", "src/app/page.tsx": "x" }));
  assert.equal(r.ui.shadcn, true);
  assert.equal(r.ui.antd, null);
});

test("messy antd project: all risks found", () => {
  const r = scan(fixture({
    "package.json": pkg({ next: "^16.1.0", antd: "^5.22.0", axios: "^1" }),
    "next.config.mjs": "export default { cacheComponents: true }",
    "src/lib/api.ts": 'import axios from "axios"; export const api = axios.create({}); api.interceptors.request.use((c)=>{c.headers.Authorization = localStorage.getItem("token"); return c;});',
    "src/services/http.ts": 'import axios from "axios"; export const h = axios.create({}); export const s = (t) => localStorage.setItem("token", t);',
    "src/app/users/page.tsx": '"use client";\nimport { useEffect } from "react"; import { Table, message } from "antd"; import { api } from "@/lib/api";\nexport default function U(){ useEffect(() => { api.get("/u").catch(() => message.error("x")); }, []); return <Table/>; }',
    "src/app/orders/page.tsx": 'import { Button } from "@/ui"; export default function O(){ return <Button/>; }',
    ".env.local": "NEXT_PUBLIC_API_SECRET=abc\n",
  }));
  assert.equal(r.risks.multipleAxiosInstances, true);
  assert.equal(r.risks.tokenInWebStorage.length, 2);
  assert.equal(r.risks.mixedAntdImportStyle, true);
  assert.equal(r.risks.antdWithCacheComponents, true);
  assert.equal(r.data.fetchInUseEffectCount, 1);
  assert.equal(r.ui.antd.staticMessageCalls.length, 1);
  assert.deepEqual(r.risks.publicEnvLooksSecret, [".env.local: NEXT_PUBLIC_API_SECRET"]);
});

test("never prints secret values", () => {
  const dir = fixture({ "package.json": pkg({ next: "16.5.1" }), ".env": "NEXT_PUBLIC_STRIPE_SECRET_KEY=sk_live_SUPERSECRET\nAPI_TOKEN=tok_HIDDEN\n" });
  const out = cli(dir) + cli(dir, "--json");
  assert.ok(!out.includes("SUPERSECRET") && !out.includes("tok_HIDDEN"));
  assert.ok(out.includes("NEXT_PUBLIC_STRIPE_SECRET_KEY"));
});

test("monorepo lists Next apps", () => {
  const r = scan(fixture({ "package.json": { name: "mono", private: true, workspaces: ["apps/*"] }, "apps/web/package.json": pkg({ next: "16.5.1" }), "apps/docs/package.json": pkg({ next: "16.5.1" }), "apps/api/package.json": pkg({ express: "5" }) }));
  assert.equal(r.monorepo.isMonorepo, true);
  assert.deepEqual(r.monorepo.nextApps.map((a) => a.path).sort(), ["apps/docs", "apps/web"]);
});

test("MFE multi-zones host", () => {
  const r = scan(fixture({ "package.json": pkg({ next: "16.5.1" }), "src/app/page.tsx": "x", "next.config.ts": 'export default { async rewrites(){ return [{ source: "/billing", destination: `${process.env.BILLING_URL}/billing` }]; } }' }));
  assert.ok(r.mfe.roles.some((x) => x.startsWith("multi-zones host")));
});

test("MFE iframe host and child, with risks", () => {
  const host = scan(fixture({ "package.json": pkg({ next: "16.5.1" }), "src/app/b/page.tsx": '"use client";\nexport default function B(){ window.addEventListener("message", (e) => console.log(e.data)); return <iframe src="/mfe/b" />; }' }));
  assert.ok(host.mfe.roles.some((x) => x.startsWith("iframe host")));
  assert.equal(host.risks.messageListenerWithoutOriginCheck.length, 1);

  const child = scan(fixture({ "package.json": pkg({ next: "16.5.1" }), "next.config.ts": 'export default { basePath: "/mfe/b" }', "src/app/page.tsx": '"use client";\nexport default function P(){ return <button onClick={() => window.parent.postMessage({ t: 1 }, "*")} />; }' }));
  assert.ok(child.mfe.roles.some((x) => x.startsWith("iframe child")));
  assert.equal(child.mfe.basePath, "/mfe/b");
  assert.equal(child.risks.postMessageWildcard.length, 1);
  assert.equal(child.risks.iframeChildWithoutFrameAncestors, true);

  const safeChild = scan(fixture({ "package.json": pkg({ next: "16.5.1" }), "next.config.ts": "export default { headers: async () => [{ source: '/:p*', headers: [{ key: 'Content-Security-Policy', value: \"frame-ancestors 'self'\" }] }] }", "src/app/page.tsx": '"use client";\nexport default function P(){ return <button onClick={() => window.parent.postMessage({ t: 1 }, window.location.origin)} />; }' }));
  assert.equal(safeChild.risks.postMessageWildcard.length, 0);
  assert.equal(safeChild.risks.iframeChildWithoutFrameAncestors, false);
});

test("CLI prints JSON and text, default root is cwd", () => {
  const dir = fixture({ "package.json": pkg({ next: "16.5.1" }) });
  assert.equal(JSON.parse(cli(dir, "--json")).project.name, "t");
  const text = execFileSync("node", [SCRIPT], { encoding: "utf8", cwd: dir });
  assert.match(text, /^# Stack scan: t/);
});

test("main() logs JSON or text through the given logger", () => {
  const dir = fixture({ "package.json": pkg({ next: "16.5.1" }) });
  const logs = [];
  const r = main([dir, "--json"], (x) => logs.push(x));
  assert.equal(JSON.parse(logs[0]).root, r.root);
  main([dir], (x) => logs.push(x));
  assert.match(logs[1], /# Stack scan: t/);
});

test("empty project text and missing root", () => {
  const empty = scan(fixture({ ".hidden": "", "readme.txt": "x" }));
  assert.deepEqual(empty.files, ["readme.txt"]);
  assert.match(formatText(empty), /NOT FOUND[\s\S]*readme\.txt/);
  const none = scan(fixture({ ".hidden": "" }));
  assert.match(formatText(none), /top-level entries: \(none\)/);
  const missing = scan(path.join(os.tmpdir(), "starto-does-not-exist-" + Date.now()));
  assert.equal(missing.emptyProject, true);
  assert.deepEqual(missing.files, []);
});

test("broken package.json counts as empty project", () => {
  assert.equal(scan(fixture({ "package.json": "{ not json" })).emptyProject, true);
});

test("tsconfig with comments and trailing commas is parsed", () => {
  const tsconfig = '{\n // comment\n "compilerOptions": { /* c */ "strict": true, "paths": { "@/*": ["./src/*"], }, },\n}';
  const r = scan(fixture({ "package.json": pkg({ next: "16.5.1", typescript: "^5" }), "tsconfig.json": tsconfig }));
  assert.equal(r.project.tsStrict, true);
  assert.deepEqual(r.project.pathAlias, ["@/*"]);
  assert.equal(stripJsonComments('{"u":"http://x"}'), '{"u":"http://x"}');
});

test("minimal package.json: unnamed, no deps, no tsconfig", () => {
  const r = scan(fixture({ "package.json": "{}" }));
  assert.equal(r.project.name, null);
  assert.equal(r.project.packageManager, "unknown");
  assert.equal(r.project.tsStrict, null);
  assert.deepEqual(r.project.pathAlias, []);
  assert.equal(r.structure.router, "none");
  const text = formatText(r);
  assert.match(text, /# Stack scan: \(unnamed\)/);
  assert.match(text, /src\/: no/);
  assert.match(text, /monorepo: no/);
  assert.match(text, /micro-frontend: none detected/);
  assert.doesNotMatch(text, /antd \d/);
});

test("package manager from lockfile", () => {
  for (const [file, pm] of [["pnpm-lock.yaml", "pnpm"], ["yarn.lock", "yarn"], ["bun.lock", "bun"], ["package-lock.json", "npm"]]) {
    assert.equal(scan(fixture({ "package.json": pkg({}), [file]: "" })).project.packageManager, pm);
  }
});

test("tooling, forms, state, auth, testing, AI files", () => {
  const r = scan(fixture({
    "package.json": pkg({ next: "16.5.1", "react-hook-form": "7", zod: "4", zustand: "5", "iron-session": "8", vitest: "5", "@biomejs/biome": "2" }, { scripts: { dev: "next dev" } }),
    "eslint.config.mjs": "", ".prettierrc": "{}", "AGENTS.md": "x", "CLAUDE.md": "@AGENTS.md",
    "src/lib/s.ts": 'import "server-only";\nexport function cn(...a){return a.join(" ")}\nconst S = z.object({}); const T = z.object({});',
    "src/app/api/x/route.ts": "export async function GET(){}",
    "src/app/a.ts": '"use server";\nexport async function act(){}',
  }));
  assert.deepEqual(r.forms, ["react-hook-form"]);
  assert.deepEqual(r.validation, ["zod"]);
  assert.deepEqual(r.clientState, ["zustand"]);
  assert.deepEqual(r.auth.libraries, ["iron-session"]);
  assert.equal(r.auth.usesServerOnly, true);
  assert.deepEqual(r.testing, ["vitest"]);
  assert.equal(r.tooling.eslintConfig, "eslint.config.mjs");
  assert.equal(r.tooling.prettier, true);
  assert.equal(r.tooling.biome, true);
  assert.deepEqual(r.aiFiles, ["AGENTS.md", "CLAUDE.md"]);
  assert.equal(r.zodObjectCount, 2);
  assert.deepEqual(r.ui.cnUtil, ["src/lib/s.ts"]);
  assert.deepEqual(r.data.routeHandlers, ["src/app/api/x/route.ts"]);
  assert.deepEqual(r.data.serverActionFiles, ["src/app/a.ts"]);
  assert.deepEqual(r.project.scripts, ["dev"]);
  assert.deepEqual(r.structure.srcFolders.sort(), ["app", "lib"]);
});

test("antd with provider, registry, App.useApp and TanStack", () => {
  const r = scan(fixture({
    "package.json": pkg({ next: "16.5.1", antd: "6.7.3", "@ant-design/nextjs-registry": "1.3.0", "@tanstack/react-query": "^5" }),
    "src/ui/antd/AntdProvider.tsx": '"use client";\nimport { App, ConfigProvider } from "antd"; import { AntdRegistry } from "@ant-design/nextjs-registry";\nexport function P({children}){ return <AntdRegistry><ConfigProvider><App>{children}</App></ConfigProvider></AntdRegistry>; }',
    "src/lib/query/QueryProvider.tsx": '"use client";\nexport function Q({c}){ return <QueryClientProvider client={x}>{c}</QueryClientProvider>; }',
    "src/features/a/A.tsx": '"use client";\nimport { App } from "antd"; export function A(){ const { message } = App.useApp(); message.success("ok"); return null; }',
  }));
  assert.equal(r.ui.antd.nextjsRegistry, "1.3.0");
  assert.deepEqual(r.ui.antd.configProvider, ["src/ui/antd/AntdProvider.tsx"]);
  assert.deepEqual(r.ui.antd.antdRegistry, ["src/ui/antd/AntdProvider.tsx"]);
  assert.equal(r.ui.antd.usesAppUseApp, true);
  assert.equal(r.ui.antd.directImportFiles, 1);
  assert.deepEqual(r.ui.antd.staticMessageCalls, []);
  assert.equal(r.data.tanstackVersion, "^5");
  assert.deepEqual(r.data.queryClientProvider, ["src/lib/query/QueryProvider.tsx"]);
  assert.equal(r.data.useClientFiles, 3);
  assert.match(formatText(r), /antd 6\.7\.3, registry 1\.3\.0/);
});

test("long lists are shortened", () => {
  const files = { "package.json": pkg({ next: "16.5.1" }) };
  for (let i = 0; i < 7; i++) files[`src/c${i}.tsx`] = '"use client";\nimport {useEffect} from "react"; export function C(){ useEffect(() => { fetch("/x"); }, []); return null; }';
  const r = scan(fixture(files));
  assert.equal(r.data.fetchInUseEffectCount, 7);
  assert.equal(r.data.fetchInUseEffect.length, 6);
  assert.equal(r.data.fetchInUseEffect[5], "…(+2)");
});

test("maxFiles caps the walk and ignored folders are skipped", () => {
  const files = { "package.json": pkg({ next: "16.5.1" }), "node_modules/x/i.js": "x", "coverage/a.js": "x", "notes.md": "x" };
  for (let i = 0; i < 4; i++) files[`src/d${i}/f.ts`] = "x";
  const dir = fixture(files);
  assert.equal(scan(dir).project.sourceFiles, 4);
  assert.ok(scan(dir, { maxFiles: 1 }).project.sourceFiles <= 2);
});

test("unreadable folders are skipped", () => {
  const dir = fixture({ "package.json": pkg({}), "src/locked/a.ts": "x", "src/b.ts": "x" });
  const real = fs.readdirSync;
  const m = mock.method(fs, "readdirSync", (p, ...rest) => {
    if (String(p).endsWith("locked")) throw Object.assign(new Error("EACCES"), { code: "EACCES" });
    return real.call(fs, p, ...rest);
  });
  try { assert.equal(scan(dir).project.sourceFiles, 1); } finally { m.mock.restore(); }
});

test("next.config that cannot be read is treated as empty", () => {
  const r = scan(fixture({ "package.json": pkg({ antd: "6" }), "next.config.ts/.keep": "" }));
  assert.equal(r.structure.nextConfig, "next.config.ts");
  assert.equal(r.structure.cacheComponents, false);
  assert.equal(r.risks.antdWithCacheComponents, false);
});

test("a source file that cannot be read (broken symlink) does not stop the scan", () => {
  const dir = fixture({ "package.json": pkg({}), "src/ok.ts": '"use client";' });
  fs.symlinkSync(path.join(dir, "missing.ts"), path.join(dir, "src/dangling.ts"));
  const r = scan(dir);
  assert.equal(r.project.sourceFiles, 2);
  assert.equal(r.data.useClientFiles, 1);
});

test("monorepo variants: workspaces.packages, marker files, missing package.json", () => {
  const a = scan(fixture({ "package.json": { name: "m", workspaces: { packages: ["packages/*"] } }, "packages/ui/package.json": { name: "ui", devDependencies: { next: "16.5.1" } }, "packages/README.md": "x", "packages/empty/.keep": "" }));
  assert.deepEqual(a.monorepo.workspaces, ["packages/*"]);
  assert.deepEqual(a.monorepo.nextApps, [{ path: "packages/ui", next: "16.5.1", name: "ui" }]);
  assert.match(formatText(a), /monorepo: yes, Next apps: packages\/ui \(next 16\.5\.1\)/);

  const b = scan(fixture({ "package.json": { name: "m" }, "turbo.json": "{}", "apps/web/package.json": { dependencies: { next: "16" } } }));
  assert.deepEqual(b.monorepo.nextApps, [{ path: "apps/web", next: "16", name: "web" }]);

  const c = scan(fixture({ "package.json": { name: "m" }, "pnpm-workspace.yaml": "" }));
  assert.equal(c.monorepo.isMonorepo, true);
  assert.match(formatText(c), /none found under apps\/ packages\//);
});

test("MFE: zone with assetPrefix + Server Actions needs allowedOrigins; federation and single-spa", () => {
  const zone = scan(fixture({ "package.json": pkg({ next: "16.5.1", "@module-federation/nextjs-mf": "8", "single-spa": "6" }), "next.config.js": 'module.exports = { assetPrefix: "/b-static", basePath: "/b" }', "src/app/a.ts": '"use server";\nexport async function a(){}' }));
  assert.equal(zone.mfe.assetPrefix, true);
  assert.equal(zone.risks.multiZonesWithoutAllowedOrigins, true);
  assert.deepEqual(zone.mfe.roles, ["multi-zones zone (assetPrefix)", "module federation", "single-spa"]);
  assert.match(formatText(zone), /basePath \/b/);

  const ok = scan(fixture({ "package.json": pkg({ next: "16.5.1" }), "next.config.ts": 'export default { assetPrefix: "/x", experimental: { serverActions: { allowedOrigins: ["a.com"] } } }', "src/app/a.ts": '"use server";' }));
  assert.equal(ok.risks.multiZonesWithoutAllowedOrigins, false);
});

test("frame headers found in proxy.ts / middleware.ts", () => {
  for (const f of ["src/proxy.ts", "proxy.ts", "src/middleware.ts", "middleware.ts"]) {
    const r = scan(fixture({ "package.json": pkg({ next: "^15" }), [f]: "res.headers.set('X-Frame-Options', 'SAMEORIGIN')" }));
    assert.equal(r.mfe.frameHeaders, true, f);
  }
  assert.equal(scan(fixture({ "package.json": pkg({ next: "16" }), "src/proxy.ts": "x" })).structure.proxyFile, "src/proxy.ts");
});

test("text report contains every section", () => {
  const dir = fixture({
    "package.json": pkg({ next: "^16.1.0", react: "19", typescript: "5", antd: "6", axios: "1" }),
    "components.json": "{}",
    "next.config.ts": 'export default { cacheComponents: true, basePath: "/z" }',
    "src/middleware.ts": "x",
    "src/app/page.tsx": '"use client";\nimport { message } from "antd"; export default function P(){ message.error("x"); window.top.postMessage(1, "*"); return <iframe/>; }',
  });
  const text = formatText(scan(dir));
  for (const s of ["## Risks", "pm: unknown", "+ shadcn (components.json)", "iframe host", "iframe child", "basePath /z", "middleware file on Next 16+: true", "antd with cacheComponents on (build breaks): true", 'postMessage with "*" target: src/app/page.tsx', "static message/modal calls: src/app/page.tsx"]) {
    assert.ok(text.includes(s), s);
  }
});

test("unit test runner: none, vitest, jest, both; e2e tools do not count", () => {
  const none = scan(fixture({ "package.json": pkg({ next: "16", "@playwright/test": "1", cypress: "13" }), "e2e/home.spec.ts": "x" }));
  assert.deepEqual(none.testRunner, { unit: null, config: null, coverageGate: false, e2e: ["@playwright/test", "cypress"], testFiles: 1 });
  assert.match(formatText(none), /unit test runner: none → ask: vitest \(recommended\) or jest · coverage gate set: false · test files: 1 · e2e: @playwright\/test, cypress/);

  const vitest = scan(fixture({ "package.json": pkg({ vitest: "5" }), "vitest.config.mts": "export default { test: { coverage: { thresholds: { lines: 95 } } } }", "src/a.test.ts": "x" }));
  assert.deepEqual([vitest.testRunner.unit, vitest.testRunner.config, vitest.testRunner.coverageGate], ["vitest", "vitest.config.mts", true]);
  assert.match(formatText(vitest), /unit test runner: vitest \(vitest\.config\.mts\) · coverage gate set: true/);

  const vitestConfigOnly = scan(fixture({ "package.json": pkg({}), "vitest.config.ts": "export default {}" }));
  assert.deepEqual([vitestConfigOnly.testRunner.unit, vitestConfigOnly.testRunner.coverageGate], ["vitest", false]);

  const jestPkg = scan(fixture({ "package.json": pkg({}, { jest: { coverageThreshold: { global: { lines: 80 } } } }) }));
  assert.deepEqual([jestPkg.testRunner.unit, jestPkg.testRunner.config, jestPkg.testRunner.coverageGate], ["jest", "package.json#jest", true]);

  const jestFile = scan(fixture({ "package.json": pkg({}), "jest.config.js": "module.exports = {}" }));
  assert.deepEqual([jestFile.testRunner.unit, jestFile.testRunner.config], ["jest", "jest.config.js"]);

  const jestDep = scan(fixture({ "package.json": pkg({ jest: "30" }) }));
  assert.deepEqual([jestDep.testRunner.unit, jestDep.testRunner.config], ["jest", null]);

  const both = scan(fixture({ "package.json": pkg({ jest: "30", vitest: "5" }) }));
  assert.equal(both.testRunner.unit, "both");
});

test("versions: installed version from the lockfile wins over the range; gates per era", () => {
  const lock = { packages: { "node_modules/next": { version: "14.2.5" }, "node_modules/react": { version: "18.3.1" } } };
  const r = scan(fixture({ "package.json": pkg({ next: "^14.0.0", react: "^18.2.0" }, { engines: { node: ">=18.17" } }), "package-lock.json": JSON.stringify(lock), ".nvmrc": "v20\n", "app/page.tsx": "x" }));
  assert.equal(r.versions.next.installed, "14.2.5");
  assert.equal(r.versions.next.from, "package-lock.json");
  assert.equal(r.versions.era, "early App Router (13.4–14: fetch cached by default, sync params)");
  const open = (id) => r.versions.gates.find((g) => g.id === id).open;
  assert.equal(open("server-actions"), true);
  assert.equal(open("async-request-apis"), false);
  assert.equal(open("fetch-uncached"), false);
  assert.deepEqual(r.versions.reactGates.map((g) => g.open), [false, false, true]);
  assert.equal(r.versions.starterCode, "no: rules only (templates need Next 15+ and React 19)");
  assert.deepEqual(r.versions.requires, { node: "18.17", react: "18.2" });
  assert.deepEqual(r.versions.node, ["engines >=18.17", ".nvmrc v20"]);
  const text = formatText(r);
  assert.match(text, /next 14\.2\.5 \(package-lock\.json\)/);
  assert.match(text, /⛔ async params/);
  assert.match(text, /✅ useFormState from react-dom .*\(React 18\.0–<19\.0\)/);
});

test("versions: pnpm lock, Next 16 + React 19, Next 15, Pages era, unknown, beyond the table", () => {
  const pnpm = "importers:\n  .:\n    dependencies:\n      next:\n        specifier: ^16.0.0\n        version: 16.5.1(react@19.2.0)\n      react:\n        specifier: ^19.2.0\n        version: 19.2.0\n";
  const v16 = scan(fixture({ "package.json": pkg({ next: "^16.0.0", react: "^19.2.0" }), "pnpm-lock.yaml": pnpm, "app/page.tsx": "x" })).versions;
  assert.equal(v16.next.installed, "16.5.1");
  assert.equal(v16.era, "Next 16+ (proxy.ts, cacheComponents, Turbopack)");
  assert.equal(v16.starterCode, "yes (tested on 16)");
  assert.equal(v16.gates.every((g) => g.open), true);
  const v15 = scan(fixture({ "package.json": pkg({ next: "15.1.0", react: "19.0.0" }), "app/page.tsx": "x" })).versions;
  assert.equal(v15.next.from, "package.json range");
  assert.equal(v15.era, "Next 15 (async request APIs, React 19)");
  assert.match(v15.starterCode, /^adapt/);
  assert.equal(scan(fixture({ "package.json": pkg({ next: "16.0.0", react: "18.3.0" }), "app/page.tsx": "x" })).versions.starterCode.startsWith("adapt"), true);
  const v12 = scan(fixture({ "package.json": pkg({ next: "12.3.4", react: "17.0.2" }), "bun.lockb": "", "pages/index.tsx": "x" })).versions;
  assert.equal(v12.era, "Pages Router era (≤ 13.3)");
  assert.equal(v12.requires.node, "16.14");
  const unknown = scan(fixture({ "package.json": pkg({ next: "latest" }), "yarn.lock": "", "app/page.tsx": "x" }));
  assert.equal(unknown.versions.unknown, true);
  assert.equal(unknown.versions.gates.every((g) => g.open === null), true);
  assert.equal(unknown.versions.starterCode, "unknown: ask the Next version first");
  const ut = formatText(unknown);
  assert.match(ut, /Next version not found/);
  assert.match(ut, /❔ App Router stable/);
  assert.match(ut, /react \? \(not found\)/);
  const v17 = scan(fixture({ "package.json": pkg({ next: "17.0.0", react: "19.3.0" }), "app/page.tsx": "x" }));
  assert.equal(v17.versions.beyondTable, true);
  assert.equal(v17.versions.requires.node, "20.9");
  assert.match(formatText(v17), /newer than this skill's gate table/);
});

test("shared scripts are identical to nocode-next-upgrade-plan", () => {
  const here2 = path.dirname(SCRIPT);
  for (const f of ["next-upgrade.mjs", "next-rules.mjs", "versions.mjs"]) assert.equal(fs.readFileSync(path.join(here2, f), "utf8"), fs.readFileSync(path.resolve(here2, "../../nocode-next-upgrade-plan/scripts", f), "utf8"), f);
});
