// Regression tests for kiritor/skills/next-js-starto/scripts/detect-stack.mjs
// Run: node --test tests/kiritor/detect-stack.test.mjs
import { test } from "node:test";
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
const scan = (dir) => JSON.parse(execFileSync("node", [SCRIPT, dir, "--json"], { encoding: "utf8" }));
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
  const out = execFileSync("node", [SCRIPT, dir], { encoding: "utf8" }) + execFileSync("node", [SCRIPT, dir, "--json"], { encoding: "utf8" });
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
