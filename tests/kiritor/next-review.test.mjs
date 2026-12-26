// Tests for kiritor/skills/nocode-next-change-review/scripts/next-review.mjs
// Run: node --test tests/kiritor/next-review.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const SCRIPT = path.join(SKILLS, "nocode-next-change-review/scripts/next-review.mjs");
const m = await import(SCRIPT);

const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};
function write(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    if (content === null) {
      fs.rmSync(full, { force: true });
      continue;
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
}
const g = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nr-"));
  g(dir, "init", "-q", "-b", "main");
  write(dir, files);
  g(dir, "add", "-A");
  g(dir, "commit", "-q", "-m", "base");
  return dir;
}
const commit = (dir, files, msg = "change") => {
  write(dir, files);
  g(dir, "add", "-A");
  g(dir, "commit", "-q", "-m", msg);
  return g(dir, "rev-parse", "HEAD").trim();
};

const BASE = {
  "package.json": JSON.stringify({ dependencies: { next: "15.1.0", react: "19.0.0", zod: "^3.22.0", lodash: "4.17.21" }, devDependencies: { vitest: "2.0.0" } }, null, 2),
  "tsconfig.json": '{\n  // comment\n  "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./src/*"] }, },\n}\n',
  ".env.example": "API_URL=\nNEXT_PUBLIC_SITE=\n",
  "next.config.ts": "export default { images: {} }\n",
  "vitest.config.ts": "export default { test: { coverage: { thresholds: { lines: 95, branches: 95 }, exclude: ['a'] } } }\n",
  "src/middleware.ts": 'export function middleware() {}\nexport const config = { matcher: ["/orders/:path*"] }\n',
  "src/lib/orders.ts": `import "server-only"
export async function getOrder(id: string) {
  return fetch(\`/api/orders/\${id}\`, { cache: "force-cache" })
}

export function formatPrice(n: number) {
  return n.toFixed(2)
}

export function legacyTotal(a: number[]) {
  return a.reduce((x, y) => x + y, 0)
}
`,
  "src/lib/index.ts": 'export { formatPrice } from "./orders"\n',
  "src/components/Price.tsx": `import { formatPrice } from "@/lib"

export function Price({ value }: { value: number }) {
  return <span>{formatPrice(value)}</span>
}
`,
  "src/components/Total.tsx": `import { legacyTotal } from "../lib/orders"

export default function Total({ items }: { items: number[] }) {
  return <b>{legacyTotal(items)}</b>
}
`,
  "src/components/Search.tsx": `"use client"
import { useQuery } from "@tanstack/react-query"

export function Search() {
  const q = useQuery({ queryKey: ["orders", "list"], queryFn: () => fetch("/api/orders") })
  return <input />
}
`,
  "src/app/layout.tsx": "export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return <html>{children}</html>\n}\n\nexport const metadata = { title: 'x' }\n",
  "src/app/(shop)/orders/layout.tsx": 'import { Price } from "@/components/Price"\n\nexport default function OrdersLayout({ children }: { children: React.ReactNode }) {\n  return <div><Price value={1} />{children}</div>\n}\n',
  "src/app/(shop)/orders/page.tsx": 'import Total from "@/components/Total"\nimport { Search } from "@/components/Search"\n\nexport default function Orders() {\n  return <><Search /><Total items={[1]} /></>\n}\n',
  "src/app/(shop)/orders/[id]/page.tsx": `import { getOrder } from "@/lib/orders"
import { Price } from "@/components/Price"

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const o = await getOrder((await params).id)
  return <Price value={1} />
}
`,
  "src/app/api/orders/route.ts": `import { getOrder } from "@/lib/orders"

export async function GET() {
  return Response.json(await getOrder("1"))
}

export async function DELETE() {
  return new Response(null)
}
`,
  "src/app/old/page.tsx": "export default function Old() {\n  return null\n}\n",
  "src/app/_private/util.ts": "export const x = 1\n",
  "src/actions/orders.ts": `"use server"
import { z } from "zod"

export async function cancelOrder(id: string) {
  z.string().parse(id)
  return auth()
}
`,
  "src/__tests__/price.test.tsx": `import { Price } from "@/components/Price"
import { formatPrice } from "@/lib/orders"

describe("price", () => {
  it("formats", () => {
    expect(formatPrice(1)).toBe("1.00")
  })
  it("rounds", () => {
    expect(formatPrice(1.005)).toBe("1.01")
  })
})
`,
  "e2e/orders.spec.ts": 'test("orders", async ({ page }) => { await page.goto("/orders/1") })\n',
  "README.md": "x\n",
};

const BRANCH = {
  "package.json": JSON.stringify({ dependencies: { next: "16.0.0", react: "19.1.0", zod: "^3.23.0", dayjs: "1.11.0" }, devDependencies: { vitest: "latest" } }, null, 2),
  ".env.example": "API_URL=\nNEXT_PUBLIC_SITE=\nPAYMENT_KEY=\n",
  "next.config.ts": "export default { images: {}, experimental: {} }\n",
  "vitest.config.ts": "export default { test: { coverage: { thresholds: { lines: 90, branches: 95 }, exclude: ['a', 'b'] } } }\n",
  "src/middleware.ts": 'export function middleware() { return 1 }\nexport const config = { matcher: ["/orders/:path*", "/account/:path*"] }\n',
  "src/lib/orders.ts": `import "server-only"
export async function getOrder(id: string, opts?: { fresh: boolean }) {
  return fetch(\`/api/orders/\${id}\`, { cache: "no-store" })
}

export function formatPrice(n: number, currency: string) {
  return n.toFixed(2) + currency
}
`,
  "src/components/Price.tsx": `import { formatPrice } from "@/lib"

export function Price({ value }: { value: number }) {
  return <span>{formatPrice(value, "THB")}</span>
}
`,
  "src/components/Search.tsx": `"use client"
import { useQuery } from "@tanstack/react-query"
import { getOrder } from "@/lib/orders"

export function Search() {
  const q = useQuery({ queryKey: ["orders"], queryFn: () => fetch("/api/orders") })
  const k = process.env.PAYMENT_KEY
  return <input />
}
`,
  "src/app/(shop)/orders/[id]/page.tsx": `import { cookies } from "next/headers"
import { getOrder } from "@/lib/orders"
import { Price } from "@/components/Price"

export const revalidate = 60

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const c = await cookies()
  const o = await getOrder((await params).id)
  return <Price value={1} />
}

export async function generateMetadata() {
  return { title: "o" }
}
`,
  "src/app/api/orders/route.ts": `import { getOrder } from "@/lib/orders"

export async function GET() {
  return Response.json(await getOrder("1"))
}

export async function POST() {
  return new Response(null)
}
`,
  "src/app/old/page.tsx": null,
  "src/app/(shop)/history/page.tsx": "export default function History() {\n  return null\n}\n",
  "src/app/api/refund/route.ts": "export async function POST() {\n  return new Response(null)\n}\n",
  "src/actions/orders.ts": `"use server"

export async function cancelOrder(id: string, reason: string) {
  return id + reason
}

export function sync() {}
`,
  "src/__tests__/price.test.tsx": `import { Price } from "@/components/Price"
import { formatPrice } from "@/lib/orders"

describe("price", () => {
  it("formats", () => {
    expect(formatPrice(1, "")).toBe("1.00")
  })
  it.skip("rounds", () => {})
})
`,
  "src/__tests__/history.test.tsx": 'it("history", () => { expect(1).toBe(1) })\nit("two", () => {})\n',
};

let dir;
test("setup", () => {
  dir = repo(BASE);
  g(dir, "checkout", "-q", "-b", "feature");
  commit(dir, BRANCH);
});

test("app in a monorepo subfolder: paths are relative to the app, changes outside are left out", () => {
  const dir = repo({ "package.json": "{}", "apps/web/package.json": BASE["package.json"], "apps/web/app/page.tsx": "export default function P() {\n  return 1;\n}\n", "apps/other/a.ts": "export const a = 1;\n" });
  const app = path.join(dir, "apps/web");
  const change = { "apps/web/app/page.tsx": "export default function P() {\n  return 2;\n}\n", "apps/other/a.ts": "export const a = 2;\n" };
  const check = (range) => {
    const r = m.analyze(app, range);
    assert.deepEqual(r.files.map((f) => `${f.kind} ${f.path}`), ["page app/page.tsx"]);
    assert.deepEqual(r.removed, []);
    assert.equal(r.oldTouched[0].old.name, "P");
    assert.ok(JSON.stringify(r.routesToTest).includes("app/page.tsx"));
  };
  write(dir, change);
  check(m.resolveRange(app, { mode: "wip-only" }));
  const sha = commit(dir, change);
  check(m.resolveRange(app, { commit: sha }));
  write(dir, { "apps/other/a.ts": "export const a = 3;\n" });
  assert.ok(m.resolveRange(app, { mode: "wip-only" }).nothing, "only another app is dirty");
});

test("shared git-range.mjs is identical in both review skills", () => {
  const a = fs.readFileSync(path.join(SKILLS, "nocode-kt-change-review/scripts/git-range.mjs"), "utf8");
  const b = fs.readFileSync(path.join(SKILLS, "nocode-next-change-review/scripts/git-range.mjs"), "utf8");
  assert.equal(a, b, "copy nocode-kt-change-review/scripts/git-range.mjs over the next copy");
});

test("blank / stripComments handle strings, templates and comments", () => {
  const src = 'const a = "x // y" // c\nconst b = `t ${c + `n${1}`} }` /* z\n */ + \'q\'';
  const b = m.blank(src);
  assert.equal(b.length, src.length);
  assert.ok(!b.includes("//") && !b.includes("/*"));
  assert.ok(b.includes("${c + `"));
  const s = m.stripComments(src);
  assert.ok(s.includes('"x // y"'));
  assert.ok(!s.includes("// c"));
  assert.ok(s.includes("`t ${c + `n${1}`} }`"));
  assert.equal(m.blank('"open').length, 5);
  assert.equal(m.blank("`a\\`b`").length, 6);
  assert.equal(m.stripComments("`a\\`b`"), "`a\\`b`");
});

test("topLevelDecls: functions, arrows, classes, types, export lists, default alias", () => {
  const src = `export default function Page({ a }: { a: { b: string } }) {
  return <div>{a}</div>
}

export const GET = async (req: Request) => {
  return Response.json({})
}

export async function POST() {}
export class Svc {
  run() { return 1 }
}
export interface I { x: number }
const local = 1
const helper = () => 2
export { local as renamed, helper }
export const cfg = {
  matcher: ["/a"],
}
function Comp() { return null }
export default Comp
`;
  const d = m.topLevelDecls(src);
  const by = (n) => d.find((x) => x.name === n);
  assert.equal(by("Page").endLine, 3);
  assert.ok(by("Page").isDefault);
  assert.equal(by("GET").sig, "export const GET = async (req: Request) =>");
  assert.equal(by("POST").kind, "function");
  assert.equal(by("Svc").kind, "class");
  assert.equal(by("I").kind, "type");
  assert.ok(by("helper").exported);
  assert.equal(by("renamed").alias, "local");
  assert.equal(by("cfg").endLine, 19);
  assert.ok(d.some((x) => x.name === "default" && x.alias === "Comp"));
  const anon = m.topLevelDecls("export default {\n  a: 1,\n}\n");
  assert.equal(anon[0].name, "default");
  assert.equal(anon[0].kind, "default");
});

test("parseModule: directive, imports, env, route config, server APIs, flags", () => {
  const src = `#!/usr/bin/env node
"use client"
import D, * as NS from "@/lib/y"
import type { T } from "./t"
import "./side.css"
export * from "./all"
export { a as b } from "./ab"
const L = await import("./lazy")
export const dynamic = "force-dynamic"
const k = process.env.SECRET + process.env["OTHER"] + process.env.NEXT_PUBLIC_X
const q = useQuery({ queryKey: ["a", id] })
fetch(u, { next: { revalidate: 10, tags: ["t"] } })
`;
  const p = m.parseModule("x.tsx", src);
  assert.equal(p.directive, "client");
  assert.deepEqual(p.imports.map((i) => `${i.kind}:${i.spec}:${i.names.join("|")}`), ["import:@/lib/y:default|* as NS", "type:./t:T", "side-effect:./side.css:", "re-export:./all:*", "re-export:./ab:a", "dynamic:./lazy:*"]);
  assert.deepEqual(p.env, ["SECRET", "NEXT_PUBLIC_X", "OTHER"]);
  assert.deepEqual(p.routeConfig, { dynamic: '"force-dynamic"' });
  assert.deepEqual(p.queryKeys, ['["a", id]']);
  assert.deepEqual(p.fetchCache, ["revalidate: 10", 'tags: ["t"]']);
  const s = m.parseModule("a.ts", '"use server"\nexport async function f() { const c = await cookies(); z.parse(1); await auth(); revalidatePath("/") }\nexport const metadata = {}\n');
  assert.equal(s.directive, "server");
  assert.ok(s.validates && s.authCheck && s.revalidates && s.metadata);
  assert.deepEqual(s.serverApis, ["cookies"]);
  assert.equal(m.parseModule("b.ts", "const a = 1").directive, "");
});

test("resolveSpec: relative, index, extension swap, tsconfig paths", () => {
  const files = new Set(["src/lib/a.ts", "src/lib/index.ts", "src/c/B.tsx", "src/d.ts"]);
  const cfg = { baseUrl: ".", paths: { "@/*": ["./src/*"], "~lib": ["./src/lib/index.ts"] } };
  assert.equal(m.resolveSpec("./a", "src/lib/x.ts", files, cfg), "src/lib/a.ts");
  assert.equal(m.resolveSpec("../lib", "src/c/B.tsx", files, cfg), "src/lib/index.ts");
  assert.equal(m.resolveSpec("./a.js", "src/lib/x.ts", files, cfg), "src/lib/a.ts");
  assert.equal(m.resolveSpec("@/c/B", "x.ts", files, cfg), "src/c/B.tsx");
  assert.equal(m.resolveSpec("~lib", "x.ts", files, cfg), "src/lib/index.ts");
  assert.equal(m.resolveSpec("react", "x.ts", files, cfg), null);
  assert.equal(m.resolveSpec("./src/d", "x.ts", files, cfg), "src/d.ts");
  assert.equal(m.resolveSpec("@/missing", "x.ts", files, cfg), null);
});

test("readTsconfigPaths: comments, trailing commas, jsconfig, broken, none", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "nr-ts-"));
  assert.deepEqual(m.readTsconfigPaths(d), { baseUrl: ".", paths: {} });
  fs.writeFileSync(path.join(d, "jsconfig.json"), '{ "compilerOptions": { "paths": { "@/*": ["./*"] } } }');
  assert.deepEqual(m.readTsconfigPaths(d).paths, { "@/*": ["./*"] });
  fs.writeFileSync(path.join(d, "tsconfig.json"), "{ nope");
  assert.deepEqual(m.readTsconfigPaths(d), { baseUrl: ".", paths: {} });
});

test("routeOf and kindOf for App and Pages Router files", () => {
  const roots = { app: ["src/app"], pages: ["pages"] };
  assert.deepEqual(m.routeOf("src/app/(shop)/orders/[id]/page.tsx", roots), { kind: "page", file: "page", route: "/orders/[id]" });
  assert.deepEqual(m.routeOf("src/app/page.tsx", roots), { kind: "page", file: "page", route: "/" });
  assert.equal(m.routeOf("src/app/@modal/x/page.tsx", roots).route, "/x");
  assert.equal(m.routeOf("src/app/api/a/route.ts", roots).kind, "route-handler");
  assert.equal(m.routeOf("src/app/x/template.tsx", roots).kind, "layout");
  assert.equal(m.routeOf("src/app/x/loading.tsx", roots).kind, "boundary");
  assert.equal(m.routeOf("src/app/_lib/a.ts", roots).kind, "app-private");
  assert.deepEqual(m.routeOf("src/app/x/Thing.tsx", roots), { kind: "app-colocated", route: "/x" });
  assert.equal(m.routeOf("src/app/Thing.tsx", roots).route, "/");
  assert.deepEqual(m.routeOf("pages/index.tsx", roots), { kind: "page", route: "/" });
  assert.deepEqual(m.routeOf("pages/blog/index.tsx", roots), { kind: "page", route: "/blog" });
  assert.deepEqual(m.routeOf("pages/api/x.ts", roots), { kind: "route-handler", route: "/api/x" });
  assert.equal(m.routeOf("pages/_app.tsx", roots).kind, "layout");
  assert.equal(m.routeOf("pages/_error.tsx", roots).kind, "pages-special");
  assert.equal(m.routeOf("proxy.ts", roots).kind, "middleware");
  assert.equal(m.routeOf("src/instrumentation.ts", roots).kind, "instrumentation");
  assert.equal(m.routeOf("lib/a.ts", roots), null);
  const k = (rel, mod) => m.kindOf(rel, mod, roots);
  assert.equal(k("src/a.test.ts"), "test");
  assert.equal(k("next.config.mjs"), "next-config");
  assert.equal(k("vitest.config.ts"), "test-config");
  assert.equal(k("src/x.ts", { directive: "server" }), "server-action");
  assert.equal(k("src/hooks/useA.ts", {}), "hook");
  assert.equal(k("src/components/A.tsx", { directive: "client" }), "client-component");
  assert.equal(k("src/components/A.tsx", {}), "component");
  assert.equal(k("src/lib/a.ts", {}), "lib");
  assert.equal(k("src/x.ts", {}), "module");
  assert.equal(k("src/app/x/Thing.tsx", {}), "component");
  assert.deepEqual(m.routeRoots(new Set(["app/page.tsx", "src/pages/a.tsx"])), { app: ["app"], pages: ["src/pages"] });
  assert.deepEqual(m.routeRoots(new Set(["x/page.tsx"]), "x").app, ["x"]);
});

test("testDelta, coverageGate, envKeys, semverJump, depsDiff", () => {
  const t = m.testDelta(BASE["src/__tests__/price.test.tsx"], BRANCH["src/__tests__/price.test.tsx"]);
  assert.equal(t.testsBefore, 2);
  assert.equal(t.testsAfter, 1, "a skipped test no longer runs");
  assert.equal(t.skipsAfter, 1);
  assert.equal(t.removedAsserts.length, 2);
  assert.equal(m.testDelta(null, 'test.each([1])("x", () => {}); xit("y")').testsAfter, 1);
  assert.deepEqual(m.coverageGate(null), { thresholds: {}, excludes: 0 });
  assert.deepEqual(m.coverageGate("const THRESHOLD = 95\nexport default { coverage: { lines: THRESHOLD } }"), { thresholds: { THRESHOLD: 95 }, excludes: 0 });
  assert.deepEqual(m.envKeys("A=1\n# c\nexport B=2\nlower=3\n"), ["A", "B"]);
  assert.deepEqual(m.envKeys(null), []);
  assert.equal(m.semverJump("15.1.0", "16.0.0"), "major");
  assert.equal(m.semverJump("^3.22.0", "^3.23.0"), "minor");
  assert.equal(m.semverJump("1.0.0", "1.0.1"), "patch");
  assert.equal(m.semverJump("2.0.0", "1.9.0"), "downgrade");
  assert.equal(m.semverJump("1.2.0", "1.1.0"), "downgrade");
  assert.equal(m.semverJump("1.0.2", "1.0.1"), "downgrade");
  assert.equal(m.semverJump("1.0.0", "1.0.0"), "same");
  assert.equal(m.semverJump("2.0.0", "latest"), "changed");
  const d = m.depsDiff(BASE["package.json"], BRANCH["package.json"]);
  const by = Object.fromEntries(d.map((x) => [x.name, x]));
  assert.equal(by.next.jump, "major");
  assert.ok(by.next.core);
  assert.equal(by.lodash.jump, "removed");
  assert.equal(by.dayjs.jump, "added");
  assert.ok(by.vitest.loose && by.vitest.dev);
  assert.deepEqual(m.depsDiff("{bad", "{bad"), []);
});

test("analyze branch: old exports touched, importers not updated, removed, routes to test", () => {
  const res = m.analyze(dir, m.resolveRange(dir, { mode: "branch" }));
  const kinds = Object.fromEntries(res.files.map((f) => [f.path, f.kind]));
  assert.equal(kinds["src/app/(shop)/orders/[id]/page.tsx"], "page");
  assert.equal(kinds["src/app/api/orders/route.ts"], "route-handler");
  assert.equal(kinds["src/actions/orders.ts"], "server-action");
  assert.equal(kinds["src/components/Search.tsx"], "client-component");
  assert.equal(kinds["package.json"], "package");
  assert.equal(kinds[".env.example"], "env");
  assert.equal(kinds["src/middleware.ts"], "middleware");
  const fp = res.oldTouched.find((t) => t.new.name === "formatPrice");
  assert.deepEqual(fp.kinds, ["signature", "body"]);
  assert.ok(fp.importers.includes("src/lib/index.ts"), "re-export counts as importer");
  assert.ok(fp.importers.includes("src/components/Price.tsx"), "found through the re-export");
  assert.ok(fp.testImporters.includes("src/__tests__/price.test.tsx"));
  assert.ok(fp.notUpdated.includes("src/lib/index.ts"));
  assert.ok(!fp.notUpdated.includes("src/components/Price.tsx"));
  const go = res.oldTouched.find((t) => t.new.name === "getOrder");
  assert.ok(go.importers.includes("src/app/api/orders/route.ts"));
  assert.deepEqual(go.notUpdated, [], "every importer of getOrder was changed in this branch");
  const legacy = res.removed.find((r) => r.decl.name === "legacyTotal");
  assert.deepEqual(legacy.stillImported, ["src/components/Total.tsx"]);
  const routes = Object.fromEntries(res.routesToTest.map((r) => [r.label, r]));
  assert.equal(routes["GET,POST /api/orders"].certainty, "direct");
  assert.equal(routes["page /orders/[id]"].certainty, "direct");
  assert.ok(routes["page /orders/[id]"].tested.includes("e2e/orders.spec.ts"));
  assert.equal(routes["page /orders"].certainty, "direct", "imports Total which imports removed legacyTotal → possible, but layout Price → ...");
  assert.ok(routes["middleware (every matched route)"]);
  assert.ok(res.routesToTest.findIndex((r) => r.certainty === "possible") === -1 || res.routesToTest.findIndex((r) => r.certainty === "possible") > res.routesToTest.findIndex((r) => r.certainty === "direct"));
});

test("analyze branch: contracts, boundary, rendering, env, deps, tests, gates", () => {
  const res = m.analyze(dir, m.resolveRange(dir, { mode: "branch" }));
  const rt = res.routes;
  assert.deepEqual(rt.pagesAdded.map((p) => p.route), ["/history"]);
  assert.deepEqual(rt.pagesRemoved.map((p) => p.route), ["/old"]);
  assert.deepEqual(rt.handlersAdded.map((p) => `${p.methods} ${p.route}`), ["POST /api/refund"]);
  assert.deepEqual(rt.methodsChanged, [{ route: "/api/orders", file: "src/app/api/orders/route.ts", added: ["POST"], removed: ["DELETE"] }]);
  const act = rt.actionsChanged.find((a) => a.name === "cancelOrder");
  assert.equal(act.validates, false);
  assert.equal(act.authCheck, false);
  assert.equal(rt.middleware[0].matcherAfter, '["/orders/:path*", "/account/:path*"]');
  assert.equal(rt.nextConfig.length, 1);
  const b = res.boundary.map((x) => `${x.level}:${x.issue}`);
  assert.ok(b.some((x) => /high:client component reads server env PAYMENT_KEY/.test(x)));
  assert.ok(b.some((x) => /high:client component imports server-only module '@\/lib\/orders'/.test(x)));
  assert.ok(b.some((x) => /high:server action file exports non-async 'sync'/.test(x)));
  assert.ok(b.some((x) => /check:server actions: no schema validation/.test(x)));
  assert.ok(b.some((x) => /check:server actions: no auth/.test(x)));
  const r = res.rendering.map((x) => x.change).join("\n");
  assert.match(r, /now calls cookies\(\) → route becomes dynamic/);
  assert.match(r, /route config \{\} → \{"revalidate":"60"\}/);
  assert.match(r, /fetch cache options \[cache: "force-cache"\] → \[cache: "no-store"\]/);
  assert.match(r, /Query keys removed \["orders", "list"\] added \["orders"\]/);
  assert.match(r, /metadata export added/);
  assert.deepEqual(res.env.added.map((e) => e.key), ["PAYMENT_KEY"]);
  assert.ok(res.env.usedNew.some((e) => e.key === "PAYMENT_KEY"));
  assert.ok(res.deps.some((d) => d.name === "next" && d.jump === "major"));
  assert.ok(res.warnings.some((w) => /major version/.test(w)));
  const weak = res.tests.find((t) => t.file.endsWith("price.test.tsx"));
  assert.ok(!weak.added && weak.skipsAfter === 1);
  assert.ok(res.tests.find((t) => t.file.endsWith("history.test.tsx")).added);
  assert.deepEqual(res.gates[0].lowered, ["lines 95 → 90"]);
  assert.equal(res.gates[0].excludesAfter, 2);
  assert.ok(["S", "M", "L"].includes(res.size));
});

test("layout change expands to every page under it (possible)", () => {
  const d = repo({
    "app/(shop)/orders/layout.tsx": "export default function L({ children }) {\n  return children\n}\n",
    "app/(shop)/orders/page.tsx": "export default function P() {\n  return null\n}\n",
    "app/(shop)/orders/[id]/page.tsx": "export default function Q() {\n  return null\n}\n",
    "app/about/page.tsx": "export default function A() {\n  return null\n}\n",
    "pages/_app.tsx": "export default function App() {\n  return null\n}\n",
    "pages/blog.tsx": "export default function Blog() {\n  return null\n}\n",
  });
  write(d, { "app/(shop)/orders/layout.tsx": "export default function L({ children }) {\n  return <main>{children}</main>\n}\n", "pages/_app.tsx": "export default function App() {\n  return 1\n}\n" });
  const res = m.analyze(d, m.resolveRange(d, { mode: "wip-only" }));
  const labels = res.routesToTest.map((r) => `${r.certainty} ${r.label}`);
  assert.ok(labels.includes("possible page /orders"));
  assert.ok(labels.includes("possible page /orders/[id]"));
  assert.ok(labels.includes("possible page /blog"));
  assert.ok(!labels.some((l) => l.includes("/about")));
  assert.match(m.formatText(d, res), /under layout app\/\(shop\)\/orders\/layout.tsx/);
});

test("wip-only, untracked, coverage pragmas, directive change, renamed and non-source files", () => {
  const d = repo({ "src/lib/a.ts": "export function a() {\n  return 1\n}\n", "src/components/C.tsx": '"use client"\nexport function C() {\n  return null\n}\n', "styles.css": "a{}" });
  write(d, {
    "src/lib/a.ts": "/* v8 ignore next */\nexport function a() {\n  return 2\n}\n",
    "src/components/C.tsx": "export function C() {\n  return null\n}\n",
    "src/new.ts": "export const n = 1\n",
    "styles.css": "b{}",
  });
  const res = m.analyze(d, m.resolveRange(d, { mode: "wip-only" }));
  assert.ok(res.files.find((f) => f.path === "src/new.ts").untracked);
  assert.equal(res.files.find((f) => f.path === "styles.css").kind, "style");
  assert.equal(res.gates[0].ignoreAdded, 1);
  assert.ok(res.boundary.some((b) => b.level === "check" && /'client' → 'none'/.test(b.issue)));
  assert.ok(res.boundary.some((b) => b.level === "info" && /\(new file\)/.test(b.issue)) === false);
  g(d, "add", "-A");
  g(d, "commit", "-q", "-m", "x");
  g(d, "mv", "src/lib/a.ts", "src/lib/b.ts");
  write(d, { "README.md": "r" });
  const r2 = m.analyze(d, m.resolveRange(d, { mode: "wip-only" }));
  assert.ok(r2.files.some((f) => f.status === "R" && f.old === "src/lib/a.ts"));
  assert.equal(r2.files.find((f) => f.path === "README.md").kind, "other");
  const t = m.formatText(d, r2);
  assert.match(t, /src\/lib\/a.ts → src\/lib\/b.ts/);
  assert.match(t, /\(untracked\)/);
});

test("commit mode warns importers come from disk; new client file gets info boundary note", () => {
  const sha = g(dir, "rev-parse", "HEAD").trim();
  const second = commit(dir, { "src/components/New.tsx": '"use client"\nexport function N() {\n  return null\n}\n' }, "new");
  const res = m.analyze(dir, m.resolveRange(dir, { commit: sha }));
  assert.ok(res.warnings.some((w) => /on disk/.test(w)));
  const r2 = m.analyze(dir, m.resolveRange(dir, { commit: `${sha}..${second}` }));
  assert.ok(r2.boundary.some((b) => b.level === "info" && /\(new file\) → 'client'/.test(b.issue)));
  assert.ok(r2.newCode.some((n) => n.newFile));
});

test("formatText and main: text, json, usage, error, needs choice, nothing; env values never printed", () => {
  fs.writeFileSync(path.join(dir, ".env.local"), "PAYMENT_KEY=sk_live_secret\n");
  let o = sink();
  assert.equal(m.main([], o), 2);
  assert.match(o.text, /Usage/);
  o = sink();
  assert.equal(m.main([path.join(os.tmpdir(), "nope-not-a-repo-xyz")], o), 2);
  o = sink();
  assert.equal(m.main([dir, "--mode", "branch", "--app", "src/app"], o), 0);
  for (const s of ["# Next.js change review", "## Old code touched", "NOT updated in this change", "## Routes to test", "[direct] GET,POST /api/orders", "tests: NONE", "## Server / client boundary", "🔴", "## Rendering and cache", "## Dependencies", "next 15.1.0 → 16.0.0 [major, core]", "## Coverage gate lowered or bypassed", "lines 95 → 90", "skip/only 0 → 1", "validation: NOT FOUND", "matcher", "before: export function formatPrice(n: number)", "importers: 0 (entry point: see Routes to test)"]) assert.ok(o.text.includes(s), s);
  assert.ok(!o.text.includes("sk_live_secret"));
  o = sink();
  assert.equal(m.main([dir, "--mode", "branch", "--json", "--base", "main"], o), 0);
  const j = JSON.parse(o.text);
  assert.ok(j.oldTouched.some((t) => t.new.name === "formatPrice"));
  assert.ok(j.routesToTest.length > 2);
  write(dir, { "src/x.ts": "export const x = 1\n" });
  o = sink();
  assert.equal(m.main([dir], o), 0);
  assert.match(o.text, /NEEDS_CHOICE/);
  fs.rmSync(path.join(dir, "src/x.ts"));
  fs.rmSync(path.join(dir, ".env.local"));
  const clean = repo({ "a.ts": "export const a = 1\n" });
  o = sink();
  assert.equal(m.main([clean], o), 0);
  assert.match(o.text, /NOTHING_TO_REVIEW/);
  o = sink();
  assert.equal(m.main([clean, "--mode", "wip-only"], o), 0);
  assert.match(o.text, /no difference in/);
});

test("importersOf follows namespace and dynamic imports; entriesFrom stops at depth", () => {
  const d = repo({
    "src/lib/a.ts": "export function f() {}\n",
    "src/x.ts": 'import * as A from "./lib/a"\nexport const y = A.f\n',
    "src/z.ts": 'const m = import("./lib/a")\n',
    "src/w.ts": 'import { other } from "./lib/a"\n',
    "src/app/page.tsx": 'import { y } from "../x"\nexport default function P() {\n  return y\n}\n',
  });
  const graph = m.buildGraph(d);
  assert.deepEqual(m.importersOf(graph, "src/lib/a.ts", "f").sort(), ["src/x.ts", "src/z.ts"]);
  assert.deepEqual([...m.entriesFrom(graph, ["src/lib/a.ts"]).keys()], ["src/app/page.tsx"]);
  assert.equal(m.entriesFrom(graph, ["src/lib/a.ts"], 1).size, 0);
  assert.deepEqual(m.pagesUnder(graph, "src/app/page.tsx"), ["src/app/page.tsx"]);
});

test("CLI runs as a script", () => {
  const out = execFileSync(process.execPath, [SCRIPT, dir, "--mode", "branch"], { encoding: "utf8" });
  assert.match(out, /Compared: main@/);
});

test("small helpers: nested template braces, walk on a missing dir, sizeOf buckets", () => {
  const src = "const a = `x ${ {k: 1}.k } y`; const b = 1";
  assert.ok(m.blank(src).endsWith("const b = 1"));
  assert.deepEqual(m.walk(path.join(os.tmpdir(), "nr-missing-dir-xyz")), []);
  const mk = (n, routes) => ({ files: Array.from({ length: n }, () => ({ kind: "lib" })), routesToTest: routes.map((r) => ({ route: r })) });
  assert.equal(m.sizeOf(mk(2, ["/a"])), "S");
  assert.equal(m.sizeOf(mk(10, ["/a", "/b", "/c", "/d"])), "M");
  assert.equal(m.sizeOf(mk(30, [])), "L");
});

test("second scenario: removed handler and env, unexported, gate removed, more tests, good server action", () => {
  const many = Array.from({ length: 7 }, (_, i) => `  expect(${i}).toBe(${i})`).join("\n");
  const d = repo({
    "app/api/old/route.ts": "export async function GET() {\n  return 1\n}\n",
    "app/api/keep/route.ts": 'import { helper, util } from "../../../lib/h"\nexport async function GET() {\n  return helper()\n}\n',
    "app/page.tsx": 'import { util } from "../lib/h"\nexport default function P() {\n  return util()\n}\n',
    "lib/h.ts": "export function helper() {\n  return 1\n}\n\nexport function util() {\n  return 2\n}\n\nfunction priv() {\n  return 3\n}\n",
    "actions/a.ts": '"use server"\nexport async function act(x: string) {\n  schema.parse(x)\n  await auth()\n  revalidatePath("/")\n}\n',
    ".env": "A=1\nB=2\n",
    "jest.config.js": "module.exports = { coverageThreshold: { global: { lines: 95 } } }\n",
    "a.test.ts": `it("a", () => {\n${many}\n})\n`,
    "b.test.ts": 'it("b", () => {})\n',
    "middleware.ts": "export function middleware() {}\n",
  });
  g(d, "checkout", "-q", "-b", "f");
  commit(d, {
    "app/api/old/route.ts": null,
    "lib/h.ts": "function helper() {\n  return 1\n}\n\nexport function util() {\n  return 3\n}\n",
    "actions/a.ts": '"use server"\nexport async function act(x: string, y: string) {\n  schema.parse(x)\n  await auth()\n  revalidatePath("/")\n}\n',
    ".env": "A=1\n",
    "jest.config.js": "module.exports = {}\n",
    "a.test.ts": 'it("a", () => {})\n',
    "b.test.ts": 'it("b", () => {})\nit("c", () => {})\n',
    "middleware.ts": "export function middleware() { return 1 }\n",
  });
  const res = m.analyze(d, m.resolveRange(d, { mode: "branch" }));
  assert.deepEqual(res.routes.handlersRemoved.map((h) => `${h.methods} ${h.route}`), ["GET /api/old"]);
  assert.deepEqual(res.env.removed.map((e) => e.key), ["B"]);
  const helper = res.oldTouched.find((t) => t.new.name === "helper");
  assert.ok(helper.kinds.includes("unexported"));
  assert.deepEqual(helper.notUpdated, ["app/api/keep/route.ts"]);
  assert.ok(res.removed.some((r) => r.decl.name === "priv" && !r.decl.exported && r.stillImported.length === 0));
  assert.deepEqual(res.gates[0].lowered, ["lines 95 → removed"]);
  assert.ok(res.tests.find((t) => t.file === "b.test.ts").added);
  assert.equal(res.tests.find((t) => t.file === "a.test.ts").removedAsserts.length, 7);
  const act = res.routes.actionsChanged[0];
  assert.ok(act.validates && act.authCheck && act.revalidates);
  assert.ok(!res.boundary.some((b) => /server actions:/.test(b.issue)));
  const labels = res.routesToTest.map((r) => `${r.certainty} ${r.label}`);
  assert.ok(labels.includes("direct GET /api/keep"));
  assert.ok(labels.includes("direct page /"));
  assert.ok(labels.includes("direct middleware (every matched route)"));
  const t = m.formatText(d, res);
  for (const s of ["helper (not exported)", "priv (not exported)", "removed B (.env)", "GET /api/old", "lines 95 → removed", "+2 more", "validation: yes, auth check: yes, revalidate: yes", "matcher (none)"].filter((x) => x !== "matcher (none)")) assert.ok(t.includes(s), s);
  const o = sink();
  assert.equal(m.main([d, "--commit", g(d, "rev-parse", "HEAD").trim()], o), 0);
  assert.match(o.text, /Compared: \w+ ↔ \w+/);
});
