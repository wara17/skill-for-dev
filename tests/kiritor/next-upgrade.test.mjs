// Tests for kiritor/skills/nocode-next-upgrade-plan/scripts (next-upgrade.mjs, next-rules.mjs)
// Run: node --test tests/kiritor/next-upgrade.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const DIR = path.join(SKILLS, "nocode-next-upgrade-plan/scripts");
const m = await import(path.join(DIR, "next-upgrade.mjs"));
const R = await import(path.join(DIR, "next-rules.mjs"));

const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};
function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nu-"));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof content === "string" ? content : JSON.stringify(content, null, 2));
  }
  return dir;
}

const APP14 = {
  "package.json": { name: "x", scripts: { lint: "next lint", dev: "next dev" }, engines: { node: ">=18.17.0" }, dependencies: { next: "14.2.3", react: "^18.2.0", "react-dom": "^18.2.0", antd: "^5.12.0", "@tanstack/react-query": "^4.0.0", "next-auth": "^4.24.5", "framer-motion": "^10.0.0", "styled-components": "^5.3.0", "next-i18next": "^15.0.0", "react-query": "^3.39.0", "next-pwa": "^5.6.0", "@ant-design/cssinjs": "^1.17.0" }, devDependencies: { typescript: "4.9.5", "@types/react": "^18.2.0", "@types/react-dom": "^18.2.0", "@testing-library/react": "^14.0.0", "react-test-renderer": "^18.2.0", enzyme: "^3.11.0", eslint: "^8.56.0", "eslint-config-next": "14.2.3", "@next/bundle-analyzer": "14.2.3" } },
  ".nvmrc": "v20.11.0\n",
  "Dockerfile": "FROM node:18-alpine AS deps\n",
  ".github/workflows/ci.yml": "jobs:\n  b:\n    steps:\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 18\n",
  "package-lock.json": { lockfileVersion: 3, packages: { "node_modules/next": { version: "14.2.3" }, "node_modules/react": { version: "18.2.0" }, "node_modules/antd": { version: "5.12.8" }, "node_modules/typescript": { version: "4.9.5" } } },
  "next.config.mjs": "export default {\n  swcMinify: true,\n  experimental: { serverComponentsExternalPackages: ['sharp'], ppr: true },\n  publicRuntimeConfig: {},\n  images: { domains: ['cdn.x.com'] },\n  webpack(config) { return config },\n}\n",
  "src/app/orders/[id]/page.tsx": 'import { cookies, headers } from "next/headers"\nexport default async function Page({ params, searchParams }: { params: { id: string }, searchParams: { q: string } }) {\n  const t = cookies().get("t")\n  const res = await fetch(`https://api/x/${params.id}`)\n  return <div>{params.id}{searchParams.q}</div>\n}\n',
  "src/app/orders/[id]/layout.tsx": "export default async function L({ children, params }) {\n  const { id } = await params\n  return <section>{params.id}{children}</section>\n}\n",
  "src/app/cached/page.tsx": "export const revalidate = 60\nexport default async function P() { const r = await fetch('https://a'); return null }\n",
  "src/app/api/items/route.ts": "export async function GET(request) {\n  const g = request.geo\n  return Response.json({ ip: request.ip })\n}\nexport const runtime = 'experimental-edge'\n",
  "src/app/api/static/route.ts": "export const dynamic = 'force-static'\nexport async function GET() { return Response.json({}) }\n",
  "src/app/@modal/(.)photo/page.tsx": "export default function M() { return null }\n",
  "src/app/@side/page.tsx": "export default function S() { return null }\n",
  "src/app/@side/default.tsx": "export default function D() { return null }\n",
  "src/app/og/route.tsx": "import { ImageResponse } from 'next/server'\nexport function GET() { return new ImageResponse(<div/>) }\n",
  "src/app/server-widget.tsx": "import dynamic from 'next/dynamic'\nconst Map = dynamic(() => import('./map'), {\n  ssr: false,\n})\n",
  "src/components/client-widget.tsx": "'use client'\nimport dynamic from 'next/dynamic'\nconst Map = dynamic(() => import('./map'), { ssr: false })\n",
  "src/components/Box.tsx": "'use client'\nimport { useRef, forwardRef } from 'react'\nimport { useFormState } from 'react-dom'\nimport { Inter } from '@next/font/google'\nimport Image from 'next/legacy/image'\nexport const Box = forwardRef((p, ref) => { const r = useRef(); return <div ref=\"old\"/> })\nBox.defaultProps = { a: 1 }\nBox.propTypes = {}\nconst e: JSX.Element = <i/>\nconst x = child.ref\n",
  "src/legacy/render.js": "import ReactDOM from 'react-dom'\nReactDOM.render(<App/>, el)\nfindDOMNode(this)\n",
  "src/legacy/test.test.tsx": "import { act } from 'react-dom/test-utils'\n",
  "src/lib/cache.ts": "import { unstable_cacheLife, unstable_cacheTag } from 'next/cache'\nimport getConfig from 'next/config'\nimport { useAmp } from 'next/amp'\nexport async function save() { revalidateTag('orders') }\nexport function ok() { revalidateTag('orders', 'max') }\n",
  "src/components/Pic.tsx": "import Image from 'next/image'\nexport const P = () => <Image src='/a.png' quality={90} alt='' />\nexport const Q = () => <Image src='/a.png' quality={75} alt='' />\n",
  "src/middleware.ts": "export function middleware() {}\n",
  "node_modules/next/package.json": "{}",
  ".next/server/app/x.js": "cookies().get('x')",
};

test("inventory: package.json, npm lockfile, Node sources, router, config", () => {
  const inv = m.inventory(fixture(APP14));
  assert.equal(inv.next, "14.2.3");
  assert.equal(inv.react, "18.2.0");
  assert.equal(inv.typescript, "4.9.5");
  assert.equal(inv.lock.kind, "npm");
  assert.equal(inv.packages.find((p) => p.name === "antd").installed, "5.12.8");
  assert.equal(inv.packages.find((p) => p.name === "eslint").dev, true);
  assert.deepEqual(inv.node.map((n) => n.how), ["engines", ".nvmrc", "docker", "ci"]);
  assert.deepEqual(inv.node.map((n) => n.version), ["18.17.0", "20.11.0", "18", "18"]);
  assert.equal(inv.appDir, "src/app");
  assert.equal(inv.pagesDir, "");
  assert.equal(inv.config, "next.config.mjs");
  assert.ok(!inv.files.some((f) => f.startsWith("node_modules/") || f.startsWith(".next/")));
});

test("analyze 14 → 16 (default target): steps, requirements, libraries, every rule family", () => {
  const dir = fixture(APP14);
  const r = m.analyze(dir, {});
  assert.equal(r.to, 16);
  assert.deepEqual(r.steps, [15, 16]);
  assert.equal(r.reactTo, 19);
  const req = Object.fromEntries(r.requirements.map((x) => [x.what, x]));
  assert.equal(req["Node.js"].ok, false);
  assert.equal(req["Node.js"].need, "20.9");
  assert.match(req["Node.js"].note, /align/);
  assert.equal(req.React.ok, false);
  assert.equal(req.TypeScript.ok, false);
  const libs = r.libs.map((x) => x.id);
  for (const id of ["lib-antd-react19", "lib-next-auth", "lib-types-react", "lib-testing-library", "lib-test-renderer", "lib-enzyme", "lib-tanstack-query", "lib-framer-motion", "lib-styled-components", "lib-next-i18next", "lib-react-query-v3", "lib-next-pwa", "lib-eslint", "lib-next-aligned", "lib-typescript", "lib-antd-nextjs-registry"]) assert.ok(libs.includes(id), id);
  assert.equal(r.libs.filter((x) => x.id === "lib-types-react").length, 2);
  const code = Object.fromEntries(r.code.map((c) => [c.id, c]));
  for (const id of ["n15-sync-request-api", "n15-sync-params", "n15-fetch-cache", "n15-get-route-cache", "n15-use-form-state", "n15-geo-ip", "n15-ssr-false", "n15-edge-experimental", "n15-config-external", "n15-swc-minify", "n16-middleware", "n16-next-lint", "n16-runtime-config", "n16-get-config", "n16-amp", "n16-ppr", "n16-unstable-cache", "n16-revalidate-tag", "n16-webpack-config", "n16-images-domains", "n16-legacy-image", "n16-image-quality", "n16-parallel-default", "r19-render", "r19-prop-types", "r19-string-refs", "r19-test-utils", "r19-use-ref-arg", "r19-jsx-namespace", "r19-element-ref", "r19-forward-ref"]) assert.ok(code[id], id);
  assert.ok(!code["n14-next-font"], "14 rules do not apply from 14");
  assert.equal(code["n15-sync-params"].total, 4);
  assert.ok(code["n15-sync-params"].hits.every((h) => h.file === "src/app/orders/[id]/page.tsx"), "layout awaits params, so it is skipped");
  assert.deepEqual(code["n15-fetch-cache"].hits.map((h) => h.file), ["src/app/orders/[id]/page.tsx"]);
  assert.deepEqual(code["n15-get-route-cache"].hits.map((h) => h.file), ["src/app/api/items/route.ts", "src/app/og/route.tsx"]);
  assert.deepEqual(code["n15-ssr-false"].hits.map((h) => h.file), ["src/app/server-widget.tsx"]);
  assert.deepEqual(code["n16-parallel-default"].hits.map((h) => h.file), ["src/app/@modal"]);
  assert.equal(code["n16-revalidate-tag"].total, 1);
  assert.equal(code["n16-image-quality"].total, 1);
  assert.equal(code["r19-render"].total, 2);
  assert.equal(r.code[0].kind, "removed");
  const cmds = r.codemods.map((c) => c.cmd);
  assert.ok(cmds.some((c) => c.includes("middleware-to-proxy")));
  assert.ok(cmds.some((c) => c.includes("remove-experimental-ppr")));
  assert.ok(cmds.some((c) => c.includes("react/19")));
  const txt = m.formatText(dir, r);
  assert.match(txt, /Steps: 14 → 15 → 16/);
  assert.match(txt, /❌ Node\.js: current 18, needs ≥ 20\.9/);
  assert.match(txt, /src\/app\/@modal `no default\.tsx`/);
  assert.match(txt, /🔴 \[Next 15\]/);
  assert.match(txt, /\[React 19\]/);
  assert.match(txt, /Newer majors may exist/);
});

test("analyze 13 → 14 only: 14 rules, no React 19, codemods filtered", () => {
  const dir = fixture({ ...APP14, "package.json": { ...APP14["package.json"], dependencies: { ...APP14["package.json"].dependencies, next: "13.5.6", "@next/font": "13.5.6" } }, "package-lock.json": { packages: {} } });
  const r = m.analyze(dir, { next: "14" });
  assert.deepEqual(r.steps, [14]);
  assert.equal(r.reactTo, 18);
  const ids = r.code.map((c) => c.id);
  assert.ok(ids.includes("n14-next-font") && ids.includes("n14-og"));
  assert.ok(!ids.some((i) => i.startsWith("r19") || i.startsWith("n15") || i.startsWith("n16")));
  assert.ok(r.libs.some((x) => x.id === "lib-next-font"));
  assert.ok(!r.libs.some((x) => x.id === "lib-eslint"));
  assert.deepEqual(r.codemods.map((c) => c.cmd), ["npx @next/codemod@latest built-in-next-font .", "npx @next/codemod@latest next-og-import ."]);
  const bare = fixture({ "package.json": { dependencies: { next: "13.5.0", react: "18.2.0" }, scripts: { build: "next build && next export" } }, "pages/index.js": "export default () => null\n" });
  const b = m.analyze(bare, { next: "14" });
  assert.ok(b.code.some((c) => c.id === "n14-next-export"));
  assert.deepEqual(b.codemods, []);
  assert.match(m.formatText(bare, b), /none for these steps/);
  assert.match(m.formatText(bare, b), /Lockfile: NONE/);
});

test("analyze: 15 → 16 keeps the sync request API rules (they break in 16); Pages-only app may stay on React 18 for 15", () => {
  const dir = fixture({ "package.json": { dependencies: { next: "15.1.0", react: "19.0.0", "react-dom": "19.0.0" } }, "app/page.tsx": "import { cookies } from 'next/headers'\nexport default function P() { cookies().get('a'); return null }\n" });
  const r = m.analyze(dir, { next: "16" });
  assert.ok(r.code.some((c) => c.id === "n15-sync-request-api"));
  assert.ok(!r.code.some((c) => c.id === "n15-fetch-cache"));
  const pages = fixture({ "package.json": { dependencies: { next: "14.2.0", react: "18.2.0" } }, "src/pages/index.tsx": "export default () => null\n", ".tool-versions": "nodejs 18.18.0\n" });
  const p = m.analyze(pages, { next: "15" });
  assert.equal(p.router, "pages");
  assert.equal(p.reactTo, 18);
  const react = p.requirements.find((x) => x.what === "React");
  assert.equal(react.ok, true);
  assert.match(react.note, /Pages Router only/);
  assert.equal(p.node[0].how, "asdf");
  assert.equal(p.requirements.find((x) => x.what === "TypeScript").current, "?");
  const both = fixture({ "package.json": { dependencies: { next: "15.0.0", react: "19.0.0" } }, "app/page.js": "x", "pages/a.js": "x" });
  assert.equal(m.analyze(both, {}).router, "app + pages");
  const none = fixture({ "package.json": { dependencies: { next: "15.0.0" } } });
  const n = m.analyze(none, { next: "17" });
  assert.equal(n.router, "?");
  assert.equal(n.beyond, true);
  assert.match(n.requirements[0].note, /no \.nvmrc/);
  assert.match(m.formatText(none, n), /newer than this skill's table/);
  assert.equal(R.lookupNext(12), null);
});

test("lockedVersion: pnpm (importers and packages), yarn (v1 and berry), bun", () => {
  const pnpm9 = { kind: "pnpm", text: "importers:\n  .:\n    dependencies:\n      next:\n        specifier: ^15.1.0\n        version: 15.1.3(react@19.0.0)\n" };
  assert.equal(m.lockedVersion(pnpm9, "next"), "15.1.3");
  const pnpm6 = { kind: "pnpm", text: "packages:\n  /react@18.2.0:\n    resolution: x\n" };
  assert.equal(m.lockedVersion(pnpm6, "react"), "18.2.0");
  const yarn1 = { kind: "yarn", text: 'next@^14.0.0:\n  version "14.2.4"\n' };
  assert.equal(m.lockedVersion(yarn1, "next"), "14.2.4");
  const berry = { kind: "yarn", text: '"@types/react@npm:^18.2.0":\n  version: 18.3.3\n' };
  assert.equal(m.lockedVersion(berry, "@types/react"), "18.3.3");
  const bun = { kind: "bun", text: '{ "packages": { "next": ["next@15.0.4", "", {}] } }' };
  assert.equal(m.lockedVersion(bun, "next"), "15.0.4");
  assert.equal(m.lockedVersion(bun, "react"), "");
  assert.equal(m.lockedVersion(null, "x"), "");
  assert.equal(m.lockedVersion({ kind: "npm", json: { dependencies: { next: { version: "13.0.0" } } } }, "next"), "13.0.0");
  for (const [file, text] of [["pnpm-lock.yaml", pnpm9.text], ["yarn.lock", yarn1.text], ["bun.lock", bun.text]]) {
    const dir = fixture({ "package.json": { dependencies: { next: "^15" } }, [file]: text });
    assert.ok(m.inventory(dir).lock.file === file);
  }
});

test("online: latest Next and peerDependencies of installed vs latest (fake fetch), --lib focus", () => {
  const dir = fixture(APP14);
  const docs = {
    "next/latest": { version: "16.2.0" },
    "antd/latest": { version: "6.1.0", peerDependencies: { react: ">=18.0.0", "react-dom": ">=18.0.0" } },
    "antd/5.12.8": { version: "5.12.8", peerDependencies: { react: ">=16.9.0", "react-dom": ">=16.9.0" } },
    "next-auth/latest": { version: "4.24.11", peerDependencies: { next: "^12.2.5 || ^13 || ^14 || ^15 || ^16", react: "^17 || ^18 || ^19" } },
    "framer-motion/latest": { version: "12.0.0", peerDependencies: { react: "^18.0.0 || ^19.0.0" } },
    "framer-motion/10.0.0": { version: "10.0.0", peerDependencies: { react: "^18.0.0" } },
    "styled-components/latest": { version: "6.1.0", peerDependencies: { react: ">= 16.8.0" } },
    "next-i18next/latest": { version: "15.4.0", peerDependencies: { next: ">= 12.0.0", react: ">= 17.0.2" } },
    "react-query/latest": { version: "3.39.3", peerDependencies: { react: "^16.8.0 || ^17.0.0 || ^18.0.0" } },
    "next-pwa/latest": { version: "5.6.0", peerDependencies: { next: ">=9.0.0" } },
    "@ant-design%2Fcssinjs/latest": { version: "1.22.0", peerDependencies: { react: ">=16.0.0" } },
    "@testing-library%2Freact/latest": { version: "16.1.0", peerDependencies: { react: "^18.0.0 || ^19.0.0" } },
    "react-test-renderer/latest": { version: "19.0.0" },
    "enzyme/latest": { version: "3.11.0" },
  };
  const fetch = (url) => {
    const key = url.replace("https://registry.npmjs.org/", "");
    if (key === "@tanstack%2Freact-query/latest") return "not json";
    return docs[key] ? JSON.stringify(docs[key]) : null;
  };
  const r = m.analyze(dir, { online: true, lib: "antd" }, fetch);
  assert.equal(r.latestNext, "16.2.0");
  const st = Object.fromEntries(r.peers.map((p) => [p.name, p.status]));
  assert.equal(st.antd, "ok");
  assert.equal(st["next-auth"], "latest-ok");
  assert.equal(st["framer-motion"], "upgrade");
  assert.equal(st["react-query"], "blocked");
  assert.equal(st["next-pwa"], "ok");
  assert.equal(st["react-test-renderer"], "no-peer");
  assert.equal(st["@tanstack/react-query"], "unknown");
  assert.equal(r.focus.name, "antd");
  assert.equal(r.focus.importsTotal, 0);
  assert.equal(r.focus.peers.status, "ok");
  const txt = m.formatText(dir, r);
  assert.match(txt, /latest on npm: 16\.2\.0/);
  assert.match(txt, /⛔ even the latest does not accept the target: react-query/);
  assert.match(txt, /⬆️ upgrade needed/);
  assert.match(txt, /\? not found on npm/);
  assert.match(txt, /✅\? latest accepts the target/);
  assert.match(txt, /## Library: antd/);
  assert.match(txt, /packages declare no React\/Next peer/);
  const bad = m.analyze(dir, { online: true }, () => "{oops");
  assert.equal(bad.latestNext, null);
  const lib = m.analyze(fixture({ ...APP14, "src/x.ts": "import a from 'zod'\nconst b = require('zod/v4')\nconst c = await import('zod')\n" }), { lib: "zod" });
  assert.equal(lib.focus.importsTotal, 3);
  assert.match(m.formatText(dir, lib), /declared: not in package\.json/);
});

test("LIB_RULES branches", () => {
  const rule = (id) => R.LIB_RULES.find((r) => r.id === id);
  const major = (v) => Number((/(\d+)/.exec(v || "") || [0, 0])[1]);
  const ctx = (o) => ({ name: "x", version: "", from: 14, to: 15, reactFrom: 18, reactTo: 19, has: () => false, appRouter: true, major, needTs: "5.0", lt: (a, b) => a < b, ...o });
  assert.equal(rule("lib-next-font").check(ctx({ to: 13 })), null);
  assert.equal(rule("lib-types-react").check(ctx({ reactFrom: 19 })), null);
  assert.equal(rule("lib-testing-library").check(ctx({ version: "16.0.0" })), null);
  assert.equal(rule("lib-test-renderer").check(ctx({ reactTo: 18 })), null);
  assert.equal(rule("lib-enzyme").check(ctx({ reactFrom: 17, reactTo: 17 })), null);
  assert.match(rule("lib-antd-react19").check(ctx({ version: "4.24.0" })), /antd v4/);
  assert.equal(rule("lib-antd-react19").check(ctx({ version: "5.0.0", has: () => true })), null);
  assert.equal(rule("lib-antd-react19").check(ctx({ version: "6.0.0" })), null);
  assert.equal(rule("lib-antd-nextjs-registry").check(ctx({ appRouter: false })), null);
  assert.equal(rule("lib-next-auth").check(ctx({ version: "5.0.0-beta" })), null);
  assert.equal(rule("lib-next-i18next").check(ctx({ appRouter: false })), null);
  assert.equal(rule("lib-tanstack-query").check(ctx({ version: "5.0.0" })), null);
  assert.equal(rule("lib-framer-motion").check(ctx({ version: "11.0.0" })), null);
  assert.equal(rule("lib-styled-components").check(ctx({ version: "6.0.0" })), null);
  assert.match(rule("lib-eslint").check(ctx({ version: "8.0.0" })), /ESLint 9/);
  assert.equal(rule("lib-eslint").check(ctx({ version: "9.0.0" })), null);
  assert.equal(rule("lib-typescript").check(ctx({ version: "5.6.0" })), null);
});

test("planSteps and requirements without lockfile", () => {
  assert.deepEqual(m.planSteps(13, 16), [14, 15, 16]);
  assert.deepEqual(m.planSteps(16, 16), [16]);
});

test("main: usage and errors, json, CLI", () => {
  const s1 = sink();
  assert.equal(m.main([], s1), 2);
  assert.match(s1.text, /Usage/);
  const s2 = sink();
  assert.equal(m.main([fs.mkdtempSync(path.join(os.tmpdir(), "nu-e-"))], s2), 2);
  assert.match(s2.text, /No package\.json/);
  const dir = fixture(APP14);
  const s3 = sink();
  assert.equal(m.main([dir, "--next", "abc"], s3), 2);
  assert.match(s3.text, /Not a version/);
  const nonext = fixture({ "package.json": { dependencies: { react: "18.2.0" } } });
  const s4 = sink();
  assert.equal(m.main([nonext], s4), 2);
  assert.match(s4.text, /next is not a dependency/);
  const s5 = sink();
  assert.equal(m.main([dir, "--next", "15", "--react", "19", "--node", "22", "--json"], s5), 0);
  const j = JSON.parse(s5.text);
  assert.equal(j.to, 15);
  assert.equal(j.requirements[0].need, "22");
  const s6 = sink();
  assert.equal(m.main([dir, "--lib", "antd", "--online"], s6, () => null), 0);
  assert.match(s6.text, /# Upgrade plan \(Next\.js\)/);
  const out = execFileSync(process.execPath, [path.join(DIR, "next-upgrade.mjs"), dir, "--next", "15"], { encoding: "utf8" });
  assert.match(out, /cookies\(\)\.get/);
});

test("every rule id has a section in the reference guide", () => {
  const ref = fs.readFileSync(path.join(SKILLS, "nocode-next-upgrade-plan/references/next-upgrade.md"), "utf8");
  for (const r of [...R.LIB_RULES, ...R.CODE_RULES]) assert.match(ref, new RegExp(`\\b${r.id}\\b`), r.id);
});
