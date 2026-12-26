// Tests for kiritor/skills/nocode-next-code-review/scripts/code-scan.mjs
// Run: node --test tests/kiritor/next-code-review.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const DIR = path.join(SKILLS, "nocode-next-code-review");
const m = await import(path.join(DIR, "scripts/code-scan.mjs"));

const g = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
function write(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
const tmp = (files) => write(fs.mkdtempSync(path.join(os.tmpdir(), "cs-")), files);
const pkg = (next = "16.1.0") => JSON.stringify({ dependencies: { next, react: "19.0.0" } });
const run = (...argv) => {
  let text = "";
  const code = m.main(argv, { write: (t) => (text += t) });
  return { code, text };
};
const ids = (r, file) => r.findings.filter((f) => !file || f.file === file).map((f) => `${f.id}:${f.line}`);
const has = (r, id, file) => r.findings.some((f) => f.id === id && (!file || f.file === file));

const SECRET = "abc123def456ghi789jkl";
const BAD = {
  "package.json": pkg(),
  "tsconfig.json": '{ "compilerOptions": { "strict": true, "paths": { "@/*": ["./*"] } } }',
  "middleware.ts": "export function middleware() {}\n",
  "app/layout.tsx": "export default function L({ children }) { return <html>{children}</html>; }\n",
  "app/users/page.tsx": `'use client';
import { useEffect, useState } from 'react';
import moment from 'moment';
import { load } from '@/lib/db';
export default function Page() {
  const [users, setUsers] = useState<any[]>([]);
  useEffect(() => {
    fetch('/api/users').then((r) => r.json()).then(setUsers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  localStorage.setItem('accessToken', 'x');
  const u = process.env.API_URL;
  return <div onClick={() => load()}>
    <img src="/a.png" onLoad={() => 1} />
    {users.map((x, index) => <li key={index} dangerouslySetInnerHTML={{ __html: x }} />)}
  </div>;
}
`,
  "app/orders/[id]/page.tsx": `import { a, b } from '../../../lib/data';
type Props = { params: { id: string } };
export default async function Page({ params }: Props) {
  const user = await a();
  const list = await b();
  const again = await b(list);
  await fetch('/api/orders');
  try { a(); } catch (e) {}
  console.log(user); // TODO remove
  return <p>{list}{again}</p>;
}
`,
  "app/api/users/route.ts": "export async function GET() { return Response.json([]); }\nexport async function POST(req: Request) {\n  const body = await req.json();\n  return Response.json(body);\n}\n",
  "app/go/route.ts": "import { redirect } from 'next/navigation';\nexport function GET(req) { redirect(req.nextUrl.searchParams.get('next')); }\n",
  "features/actions.ts": "'use server';\nexport async function remove(id: string) {\n  await db.delete(id);\n}\nexport async function ping() { await requireUser(); }\n",
  "lib/db.ts": `import 'server-only';\nexport const apiKey = "${SECRET}";\nexport function load() {}\n`,
  "lib/data.ts": "// @ts-ignore\nexport const a = async () => 1;\nexport const b = async (x?: any) => x;\n",
  "components/Plain.tsx": "'use client';\nexport async function Plain() { return <b>hi</b>; }\n",
  "components/Msg.tsx": "'use client';\nexport function Msg() { window.parent.postMessage({ a: 1 }, '*'); return <i>{process.env.NEXT_PUBLIC_API_TOKEN}</i>; }\n",
  "components/Design.tsx": `export function Design({ a, b, c, d, e, f, g, h, i }) {
  const [s1, setS1] = useState(0);
${"  const [x, setX] = useState<string>('');\n".repeat(5)}
  const Inner = () => <b />;
  useEffect(() => {
    setS1(a + b);
  }, [a, b]);
  return a ? <i /> : b ? <Inner /> : null;
}
`,
  "components/Long.tsx": `export function Long() {\n${"  a();\n".repeat(410)}  return <b />;\n}\n`,
};

test("bad app: every kind of lead is found", () => {
  const r = m.scan(tmp(BAD));
  const missing = Object.keys(m.RULES).filter((id) => !has(r, id) && id !== "implicit-fetch-cache");
  assert.deepEqual(missing, []);
  assert.ok(ids(r, "app/users/page.tsx").includes("effect-fetch:7"));
  assert.ok(ids(r, "app/orders/[id]/page.tsx").includes("sequential-await:5"));
  assert.ok(!ids(r, "app/orders/[id]/page.tsx").includes("sequential-await:6"), "dependent await is not a waterfall");
  assert.deepEqual(r.findings.filter((f) => f.id === "action-no-auth").map((f) => f.note), ["remove"]);
  assert.deepEqual(r.findings.filter((f) => f.id === "action-no-validation").map((f) => f.note), ["remove"]);
  assert.deepEqual(r.findings.filter((f) => f.id === "client-server-only").map((f) => f.note), ["app/users/page.tsx → lib/db.ts → server-only"]);
  assert.ok(ids(r, "components/Design.tsx").includes("component-in-component:9"));
  assert.ok(ids(r, "components/Design.tsx").includes("derived-state-effect:10"));
  assert.equal(r.stats.tsStrict, "on");
});

test("secret values never reach the output", () => {
  const dir = tmp(BAD);
  for (const out of [run(dir, "--all").text, run(dir, "--json").text]) {
    assert.match(out, /hardcoded-secret/);
    assert.ok(!out.includes(SECRET));
  }
});

const GOOD = {
  "package.json": pkg("^16.0.0"),
  "app/error.tsx": "'use client';\nexport default function E({ reset }) { return <button onClick={reset}>x</button>; }\n",
  "app/users/page.tsx": `import { Suspense } from 'react';
import Image from 'next/image';
import { Row } from '../../components/Row';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const [a, b] = await Promise.all([x(id), y(id)]);
  return <Suspense><Image src="/a.png" alt="" /><div role="button" onClick={go} />{a.map((k) => <Row key={k.id} company="any" />)}don't</Suspense>;
}
`,
  "components/Row.tsx": "'use client';\nimport type { T } from '../lib/db';\nimport { save } from '../features/actions';\nexport function Row() { return <button onClick={() => save()}>ok</button>; }\n",
  "components/Fine.tsx": `import { useEffect, useState } from 'react';
type Pick<T> = T extends string ? 'a' : T extends number ? 'b' : 'c';
export function Fine({ a, b = a?.x ?? 1 }: { a?: string; b?: number }) {
  const [now, setNow] = useState(0);
  const Total = 5;
  useEffect(() => { setTimeout(go, 1); }, [a]);
  useEffect(() => { setNow(1); }, []);
  return a ? <i /> : <b>{now}{Total}</b>;
}
`,
  "components/Wrap.tsx": "'use client';\nexport { Table } from 'some-ui';\nimport { X } from 'some-ui';\nexport const Wrap = () => <X />;\n",
  "features/actions.ts": "'use server';\nimport 'server-only';\nexport async function save(input: unknown) {\n  await requireSession();\n  const d = S.parse(input);\n  revalidatePath('/');\n}\n",
  "features/actions.test.ts": "import { save } from './actions';\ntest('x', () => { localStorage.setItem('token', 'x'); });\n",
  "lib/db.ts": "import 'server-only';\nexport type T = string;\nexport const tokenName = 'session';\nexport const q = 1;\n",
  "lib/db.test.ts": "import { q } from './db';\n",
};
test("good app: no leads", () => {
  assert.deepEqual(m.scan(tmp(GOOD)).findings, []);
  assert.match(run(tmp(GOOD)).text, /Regexes found nothing/);
});

test("version rules follow the installed version", () => {
  const page = { "app/error.tsx": "export default function E() {}\n", "app/page.tsx": "export default async function P({ params }: { params: { id: string } }) {\n  await fetch('https://x.y');\n  await fetch('https://x.y', { cache: 'no-store' });\n  return null;\n}\n", "middleware.ts": "export function middleware() {}\n" };
  const at = (v) => m.scan(tmp({ ...page, "package.json": pkg(v) })).findings.map((f) => f.id);
  assert.deepEqual(at("14.2.0"), ["implicit-fetch-cache"]);
  assert.deepEqual(at("15.0.0"), ["sync-params"]);
  assert.deepEqual(at("16.0.0"), ["sync-params", "middleware-name"]);
  assert.deepEqual(at("latest"), []);
  assert.match(run(tmp({ ...page, "package.json": pkg("latest") })).text, /Next version unknown/);
});

test("nextVersion: installed, npm, pnpm, yarn, parent workspace, declared, missing", () => {
  const v = (files, sub = "") => m.nextVersion(path.join(tmp({ "package.json": pkg("^15.0.0"), ...files }), sub));
  assert.deepEqual(v({ "node_modules/next/package.json": '{"version":"15.4.1"}' }), { version: "15.4.1", source: "installed" });
  assert.equal(v({ "package-lock.json": '{"packages":{"node_modules/next":{"version":"15.3.0"}}}' }).version, "15.3.0");
  assert.equal(v({ "pnpm-lock.yaml": "packages:\n  next@15.2.3(react@19.0.0):\n" }).version, "15.2.3");
  assert.equal(v({ "yarn.lock": 'next@^15.0.0:\n  version "15.1.9"\n' }).version, "15.1.9");
  assert.equal(v({ "yarn.lock": 'next@^15.0.0:\n  version "15.1.9"\n', "apps/web/package.json": pkg() }, "apps/web").version, "15.1.9");
  assert.deepEqual(v({}), { version: "15.0.0", source: "declared ^15.0.0" });
  assert.equal(v({ "package.json": "{}", ".git/HEAD": "" }).source, "not found");
});

test("--path limits the scope; unknown path is an error", () => {
  const dir = tmp(BAD);
  const r = m.scan(dir, { paths: ["./lib/", "components/Msg.tsx"] });
  assert.equal(r.scope.files, 3);
  assert.ok(!has(r, "client-page"));
  assert.equal(m.scan(dir, { paths: ["."] }).scope.kind, "path");
  const e = run(dir, "--path", "nope");
  assert.equal(e.code, 2);
  assert.match(e.text, /No source files under: nope/);
});

test("change scope in a monorepo app: only changed files, [new] vs [existing]", () => {
  const top = tmp({ "README.md": "x", "apps/web/package.json": pkg(), "apps/web/lib/a.ts": "export const a = 1;\nconsole.log(1);\n", "apps/web/lib/b.ts": "console.log(2);\n", "apps/web/lib/gone.ts": "1;\n" });
  const app = path.join(top, "apps/web");
  g(top, "init", "-q", "-b", "main");
  g(top, "add", "-A");
  g(top, "commit", "-q", "-m", "base");
  assert.match(run(app, "--mode", "auto").text, /NOTHING_TO_REVIEW/);
  g(top, "checkout", "-q", "-b", "f");
  write(top, { "README.md": "y", "apps/web/lib/a.ts": "export const a = 1;\nconsole.log(1);\nconsole.log(3);\n", "apps/web/lib/x.json": "{}" });
  fs.rmSync(path.join(app, "lib/gone.ts"));
  g(top, "add", "-A");
  g(top, "commit", "-q", "-m", "c");
  const logs = (r) => r.findings.filter((f) => f.id === "console-log").map((f) => `${f.origin} ${f.file}:${f.line}`);
  assert.deepEqual(logs(m.scan(app, { mode: "branch" })), ["existing lib/a.ts:2", "new lib/a.ts:3"]);
  const t = run(app, "--mode", "branch").text;
  assert.ok(t.indexOf("[new] lib/a.ts:3") < t.indexOf("[existing] lib/a.ts:2"), "new lines come first");
  write(top, { "apps/web/lib/a.ts": "clean\n", "apps/web/lib/new.ts": "console.log(4);\n" });
  assert.deepEqual(logs(m.scan(app, { mode: "wip-only" })), ["new lib/new.ts:1"]);
  assert.deepEqual(logs(m.scan(app, { commit: "HEAD" })), ["existing lib/a.ts:2", "new lib/a.ts:3"], "text of the commit, not the disk");
  const c = run(app, "--mode", "auto");
  assert.equal(c.code, 3);
  assert.match(c.text, /NEEDS_CHOICE/);
});

test("output is capped unless --all; arguments are checked", () => {
  const dir = tmp({ "package.json": pkg(), "lib/a.ts": "console.log(1);\n".repeat(20) });
  assert.match(run(dir).text, /\(\+12, use --all\)/);
  assert.doesNotMatch(run(dir, "--all").text, /use --all/);
  assert.equal(run(dir, "--nope").code, 2);
  assert.equal(run(dir, "--path").code, 2);
  assert.equal(run(path.join(dir, "lib")).code, 2);
  assert.equal(run(dir, "--app", "web/app").code, 0);
});

test("tooling in dot folders is not reviewed", () => {
  const r = m.scan(tmp({ "package.json": pkg(), ".claude/skills/x/scripts/a.mjs": "console.log(1);\n", ".claude/skills/x/a.test.mjs": "", "lib/.hidden/b.ts": "console.log(1);\n" }));
  assert.equal(r.scope.files, 0);
  assert.equal(r.stats.testFilesInApp, 0);
  assert.deepEqual(r.findings, []);
});

test("the scan writes nothing", () => {
  const dir = tmp(BAD);
  g(dir, "init", "-q", "-b", "main");
  g(dir, "add", "-A");
  g(dir, "commit", "-q", "-m", "base");
  run(dir);
  assert.equal(g(dir, "status", "--porcelain"), "");
});

test("the script runs from the command line", () => {
  assert.match(execFileSync("node", [path.join(DIR, "scripts/code-scan.mjs"), tmp(GOOD)], { encoding: "utf8" }), /# Next.js code scan/);
});

test("every rule id has a section in the review guide; shared scripts are identical", () => {
  const guide = fs.readFileSync(path.join(DIR, "references/review-guide.md"), "utf8");
  for (const id of Object.keys(m.RULES)) assert.match(guide, new RegExp(`^\\| \`${id}\` \\|`, "m"), id);
  for (const f of ["next-review.mjs", "git-range.mjs"]) assert.equal(fs.readFileSync(path.join(DIR, "scripts", f), "utf8"), fs.readFileSync(path.join(SKILLS, "nocode-next-change-review/scripts", f), "utf8"), f);
});
