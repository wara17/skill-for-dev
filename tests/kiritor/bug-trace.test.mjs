// Tests for kiritor/skills/nocode-bug-trace/scripts/bug-trace.mjs
// Run: node --test tests/kiritor/bug-trace.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const DIR = path.join(SKILLS, "nocode-bug-trace/scripts");
const m = await import(path.join(DIR, "bug-trace.mjs"));
const { PATTERNS, matchPatterns } = await import(path.join(DIR, "patterns.mjs"));

const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};
function write(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
}
const g = (dir, ...args) => execFileSync("git", ["-C", dir, "-c", "user.name=Dev A", "-c", "user.email=a@x", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_COMMITTER_DATE: "2025-01-01T00:00:00" } });
function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bt-"));
  g(dir, "init", "-q", "-b", "main");
  write(dir, files);
  g(dir, "add", "-A");
  g(dir, "commit", "-q", "-m", "base", "--date=2025-01-01T00:00:00");
  return dir;
}
const commit = (dir, files, msg, date = "2025-03-01T00:00:00") => {
  write(dir, files);
  g(dir, "add", "-A");
  execFileSync("git", ["-C", dir, "-c", "user.name=Dev B", "-c", "user.email=b@x", "-c", "commit.gpgsign=false", "commit", "-q", "-m", msg, `--date=${date}`], { env: { ...process.env, GIT_COMMITTER_DATE: date } });
  return g(dir, "rev-parse", "HEAD").trim();
};

// ---------- Kotlin fixture ----------
const KT = {
  "build.gradle.kts": "plugins { kotlin(\"jvm\") }\n",
  "src/main/kotlin/com/acme/order/OrderController.kt": `package com.acme.order

import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/orders")
class OrderController(private val service: OrderService) {
    @PostMapping("/{id}/cancel")
    fun cancel(@PathVariable id: Long) = service.cancel(id)
}
`,
  "src/main/kotlin/com/acme/order/OrderService.kt": `package com.acme.order

import org.springframework.stereotype.Service

@Service
class OrderService(private val repo: OrderRepository) {
    fun cancel(id: Long): Order {
        val order = repo.findById(id).orElse(null)
        order.status = "CANCELLED"
        return repo.save(order)
    }
}
`,
  "src/main/kotlin/com/acme/order/OrderRepository.kt": `package com.acme.order

interface OrderRepository : org.springframework.data.jpa.repository.JpaRepository<Order, Long>
`,
  "src/test/kotlin/com/acme/order/OrderServiceTest.kt": `package com.acme.order

class OrderServiceTest {
    fun cancels() { OrderService(TODO()).cancel(1) }
}
`,
};

function ktRepo() {
  const dir = repo(KT);
  const bad = commit(dir, {
    "src/main/kotlin/com/acme/order/OrderService.kt": `package com.acme.order

import org.springframework.stereotype.Service

@Service
class OrderService(private val repo: OrderRepository) {
    fun cancel(id: Long): Order {
        val order = repo.findById(id).orElse(null)!!
        if (order.status == "SHIPPED") throw IllegalStateException("Order already shipped: $id")
        order.status = "CANCELLED"
        return repo.save(order)
    }
}
`,
  }, "allow cancel only before shipping");
  return { dir, bad };
}

const KT_TRACE = `2025-03-02 10:00:01.123 ERROR 1 --- [nio-8080-exec-1] o.a.c.c.C.[.[.[/].[dispatcherServlet]    : Servlet.service() failed
org.springframework.web.util.NestedServletException: Request processing failed
\tat org.springframework.web.servlet.FrameworkServlet.processRequest(FrameworkServlet.java:1014)
Caused by: java.lang.IllegalStateException: Order already shipped: 42
\tat com.acme.order.OrderService.cancel(OrderService.kt:9)
\tat com.acme.order.OrderService$$SpringCGLIB$$0.cancel(<generated>)
\tat com.acme.order.OrderController.cancel(OrderController.kt:9)
\tat java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)
\tat app//com.acme.other.Missing.run(Missing.kt:3)
\t... 50 more
`;

test("parseTrace: JVM chain, root cause and frames", () => {
  const p = m.parseTrace(KT_TRACE);
  assert.equal(p.root.type, "java.lang.IllegalStateException");
  assert.equal(p.root.message, "Order already shipped: 42");
  assert.equal(p.errors.length, 2);
  const app = p.frames.filter((f) => !f.framework);
  assert.deepEqual(app.map((f) => f.cls), ["com.acme.order.OrderService", "com.acme.order.OrderController", "com.acme.other.Missing"]);
  assert.equal(app[0].line, 9);
  assert.ok(p.frames.find((f) => f.cls.includes("SpringCGLIB")).framework);
  assert.ok(p.frames.find((f) => f.cls.startsWith("jdk.internal")).framework);
});

test("parseTrace: Suppressed, plain message and Kotlin NPE", () => {
  const p = m.parseTrace("kotlin.KotlinNullPointerException\n\tat a.B.c(B.kt:1)\n\tSuppressed: java.io.IOException: closed\n");
  assert.equal(p.root.type, "kotlin.KotlinNullPointerException");
  assert.ok(p.errors[1].suppressed);
  const q = m.parseTrace("something odd happened");
  assert.equal(q.root.message, "something odd happened");
  assert.equal(m.parseTrace("Exception in thread \"main\" java.lang.NullPointerException: x\n").root.type, "java.lang.NullPointerException");
});

test("detectStack: trace format, then repo files, then error names", () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "bt-e-"));
  assert.equal(m.detectStack(empty, KT_TRACE), "kotlin");
  assert.equal(m.detectStack(empty, "TypeError: x\n    at f (src/a.ts:1:2)"), "next");
  assert.equal(m.detectStack(empty, "com.acme.FooException: bad"), "kotlin");
  assert.equal(m.detectStack(empty, "ReferenceError: x is not defined"), "next");
  assert.equal(m.detectStack(empty, "boom"), "unknown");
  write(empty, { "pom.xml": "<project/>" });
  assert.equal(m.detectStack(empty, "boom"), "kotlin");
  const nx = fs.mkdtempSync(path.join(os.tmpdir(), "bt-n-"));
  write(nx, { "next.config.mjs": "" });
  assert.equal(m.detectStack(nx, "boom"), "next");
});

test("analyze Kotlin: maps frames, blames, ranks the bad commit first, finds endpoint and tests", () => {
  const { dir, bad } = ktRepo();
  const r = m.analyze(dir, KT_TRACE, {});
  assert.equal(r.stack, "kotlin");
  assert.equal(r.frames[0].rel, "src/main/kotlin/com/acme/order/OrderService.kt");
  assert.equal(r.frames[0].enclosing.name, "cancel");
  assert.match(r.frames[0].code, /SHIPPED/);
  assert.equal(r.frames[0].blame.find((b) => b.line === 9).sha, bad);
  assert.equal(r.frames[0].blame[0].author, "Dev B");
  assert.ok(!JSON.stringify(r).includes("b@x"), "no emails");
  assert.equal(r.suspects[0].sha, bad);
  assert.ok(r.thrown.some((t) => t.file.endsWith("OrderService.kt") && t.line === 9));
  assert.ok(r.patterns.some((p) => p.id === "kt-ise"));
  assert.equal(r.blast.seed, "OrderService#cancel");
  assert.ok(r.blast.callers.some((c) => c.endsWith("OrderController.kt")));
  assert.ok(r.blast.entries.some((e) => /POST \/orders\/\{id\}\/cancel/.test(e)));
  assert.ok(r.blast.tests.some((t) => t.endsWith("OrderServiceTest.kt")));
  assert.ok(r.unmapped.some((u) => u.includes("Missing")));
  const txt = m.formatText(dir, r);
  assert.match(txt, /Root cause: java.lang.IllegalStateException/);
  assert.match(txt, /caused|wrapped/);
  assert.match(txt, /Suspect commits \(ranked\)/);
  assert.match(txt, /allow cancel only before shipping/);
  assert.match(txt, /> {4}9 \|/);
});

test("analyze with --good/--bad window prints a bisect command; since/until filter history", () => {
  const { dir, bad } = ktRepo();
  const base = g(dir, "rev-list", "--max-parents=0", "HEAD").trim();
  const r = m.analyze(dir, KT_TRACE, { good: base, bad: "HEAD" });
  assert.equal(r.bisect[0], `git bisect start HEAD ${base}`);
  assert.equal(r.frames[0].fileHistory.length, 1);
  assert.equal(r.frames[0].fileHistory[0].sha, bad);
  const txt = m.formatText(dir, r);
  assert.match(txt, /Bisect \(run it yourself/);
  assert.match(txt, /History window: between/);
  const old = m.analyze(dir, KT_TRACE, { until: "2025-02-01" });
  assert.equal(old.frames[0].fileHistory.length, 1);
  assert.equal(old.frames[0].fileHistory[0].summary, "base");
  assert.match(m.formatText(dir, { ...old, opts: { ...old.opts, since: "2024-01-01" } }), /since 2024-01-01, until 2025-02-01/);
});

test("mapFrames: JVM fallbacks (package path, single candidate, lambdas, top-level Kt)", () => {
  const dir = repo({
    "src/main/kotlin/com/acme/util/Strings.kt": "package com.acme.util\n\nfun slug(s: String) = s.lowercase()\n",
    "lib/Odd.kt": "// no package\nclass Odd\n",
    "src/main/java/com/acme/Legacy.java": "package com.acme;\npublic class Legacy {\n  public void run() {\n  }\n}\n",
  });
  const frames = [
    { lang: "jvm", cls: "com.acme.util.StringsKt", fn: "slug$default", file: "Strings.kt", line: 3 },
    { lang: "jvm", cls: "x.y.Odd", fn: "access$go", file: "Odd.kt", line: 2 },
    { lang: "jvm", cls: "com.acme.Svc$load$1", fn: "invokeSuspend", file: "Unknown Source", line: 0 },
    { lang: "jvm", cls: "com.acme.Legacy", fn: "run$lambda$0", file: "Legacy.java", line: 3 },
    { lang: "jvm", cls: "com.acme.util.Strings", fn: "x", file: "SourceFile", line: 1 },
  ];
  m.mapFrames(dir, frames);
  assert.equal(frames[0].rel, "src/main/kotlin/com/acme/util/Strings.kt");
  assert.equal(frames[0].fn, "slug");
  assert.equal(frames[1].rel, "lib/Odd.kt");
  assert.equal(frames[1].lineReliable, false);
  assert.equal(frames[1].fn, "go");
  assert.equal(frames[2].fn, "load");
  assert.equal(frames[2].rel, "");
  assert.equal(frames[3].rel, "src/main/java/com/acme/Legacy.java");
  assert.equal(frames[3].fn, "run");
  assert.equal(frames[4].rel, "src/main/kotlin/com/acme/util/Strings.kt");
});

// ---------- Next fixture ----------
const NX = {
  "package.json": JSON.stringify({ dependencies: { next: "15.1.0", react: "19.0.0" } }),
  "next.config.ts": "export default {}\n",
  "tsconfig.json": '{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./src/*"] } } }\n',
  "src/lib/price.ts": `export function formatPrice(order: { total: { amount: number } }) {
  return order.total.amount.toFixed(2)
}
`,
  "src/app/orders/[id]/page.tsx": `import { formatPrice } from "@/lib/price"

export default async function OrderPage({ params }: { params: { id: string } }) {
  const order = await load(params.id)
  return <div>{formatPrice(order)}</div>
}

async function load(id: string) {
  return { total: undefined as any }
}
`,
  "src/components/Cart.tsx": `"use client"
import { formatPrice } from "../lib/price"
export function Cart() {
  return <b>{formatPrice({ total: { amount: 1 } })}</b>
}
`,
  "src/lib/price.test.ts": `import { formatPrice } from "./price"
test("x", () => formatPrice({ total: { amount: 1 } }))
`,
  "src/pages/api/legacy.ts": "export default function handler(req, res) { res.json({}) }\n",
};

function nxRepo() {
  const dir = repo(NX);
  const bad = commit(dir, {
    "src/lib/price.ts": `export function formatPrice(order: { total: { amount: number } }) {
  const amount = order.total.amount
  return amount.toFixed(2)
}
`,
  }, "refactor price formatting");
  return { dir, bad };
}

const NX_DEV = ` ⨯ TypeError: Cannot read properties of undefined (reading 'amount')
    at formatPrice (webpack-internal:///(rsc)/./src/lib/price.ts:2:30)
    at OrderPage (webpack-internal:///(rsc)/./src/app/orders/%5Bid%5D/page.tsx:5:22)
    at async Promise.all (index 0)
    at renderToString (/app/node_modules/next/dist/server/render.js:10:5)
  digest: "2338101234"
`;

test("parseTrace: V8, Firefox, overlay frames and digest", () => {
  const p = m.parseTrace(NX_DEV);
  assert.equal(p.root.type, "TypeError");
  assert.match(p.root.message, /reading 'amount'/);
  assert.equal(p.digest, "2338101234");
  assert.equal(p.frames.filter((f) => !f.framework).length, 2);
  const ff = m.parseTrace("Uncaught TypeError: a is undefined\nformatPrice@http://localhost:3000/_next/static/chunks/app.js:2:30\n@debugger eval code:1:1\n");
  assert.equal(ff.frames[0].fn, "formatPrice");
  const ov = m.parseTrace("Unhandled Runtime Error\nError: Hydration failed\n\nsrc/app/orders/[id]/page.tsx (5:22) @ OrderPage\n");
  assert.equal(ov.root.message, "Hydration failed");
  assert.equal(ov.frames[0].file, "src/app/orders/[id]/page.tsx");
  assert.equal(ov.frames[0].fn, "OrderPage");
});

test("analyze Next: maps webpack paths, finds importers, routes and tests, ranks the refactor", () => {
  const { dir, bad } = nxRepo();
  const r = m.analyze(dir, NX_DEV, { stack: "auto" });
  assert.equal(r.stack, "next");
  assert.deepEqual(r.frames.map((f) => f.rel), ["src/lib/price.ts", "src/app/orders/[id]/page.tsx"]);
  assert.equal(r.frames[0].enclosing.name, "formatPrice");
  assert.equal(r.suspects[0].sha, bad);
  assert.ok(r.patterns.some((p) => p.id === "nx-undefined-prop"));
  assert.ok(r.blast.callers.includes("src/components/Cart.tsx"));
  assert.ok(r.blast.callers.includes("src/app/orders/[id]/page.tsx"));
  assert.deepEqual(r.blast.tests, ["src/lib/price.test.ts"]);
  assert.ok(r.blast.entries.some((e) => e.includes("/orders/[id]")));
  assert.ok(r.pickaxe.some((p) => p.token === "amount"));
  const txt = m.formatText(dir, r);
  assert.match(txt, /Digest: 2338101234/);
  assert.match(txt, /Production digest/);
  assert.match(txt, /refactor price formatting/);
});

test("mapFrames: JS paths (absolute, file://, [project], compiled .next, suffix guess, framework)", () => {
  const { dir } = nxRepo();
  const abs = path.resolve(dir);
  const frames = [
    { lang: "js", file: `${abs}/src/lib/price.ts`, line: 2 },
    { lang: "js", file: `file://${abs}/src/components/Cart.tsx`, line: 4 },
    { lang: "js", file: "[project]/src/lib/price.ts", line: 2 },
    { lang: "js", file: "/build/.next/server/app/orders/[id]/page.js", line: 900 },
    { lang: "js", file: "/build/.next/server/pages/api/legacy.js", line: 1 },
    { lang: "js", file: "/build/.next/server/chunks/123.js", line: 1 },
    { lang: "js", file: "/elsewhere/checkout/repo/lib/price.ts", line: 1 },
    { lang: "js", file: "/app/node_modules/x/index.js", line: 1, framework: true },
    { lang: "js", file: "/no/match/here.ts", line: 1 },
  ];
  m.mapFrames(dir, frames);
  assert.equal(frames[0].rel, "src/lib/price.ts");
  assert.equal(frames[1].rel, "src/components/Cart.tsx");
  assert.equal(frames[2].rel, "src/lib/price.ts");
  assert.equal(frames[3].rel, "src/app/orders/[id]/page.tsx");
  assert.equal(frames[3].lineReliable, false);
  assert.equal(frames[4].rel, "src/pages/api/legacy.ts");
  assert.equal(frames[5].rel, "");
  assert.equal(frames[6].rel, "src/lib/price.ts");
  assert.equal(frames[6].lineReliable, false);
  assert.equal(frames[7].rel, "");
  assert.equal(frames[8].rel, "");
});

test("analyze: compiled-only frames skip blame; default-export frame; uncommitted lines", () => {
  const { dir } = nxRepo();
  const r = m.analyze(dir, "Error: boom\n    at Page (/srv/.next/server/app/orders/[id]/page.js:1:1)\n", {});
  assert.equal(r.frames[0].rel, "src/app/orders/[id]/page.tsx");
  assert.deepEqual(r.frames[0].blame, []);
  assert.match(m.formatText(dir, r), /line not reliable/);
  write(dir, { "src/lib/price.ts": "export function formatPrice(o) {\n  return o.total.amount.toFixed(3)\n}\n" });
  const u = m.analyze(dir, NX_DEV, { frames: 1 });
  assert.equal(u.frames.length, 1);
  assert.ok(u.frames[0].blame.some((b) => b.uncommitted));
  assert.match(m.formatText(dir, u), /not committed yet/);
  assert.ok(!u.suspects.some((s) => /^0+$/.test(s.sha)));
});

test("analyze: no frames in repo, deleted file, unknown stack", () => {
  const { dir } = nxRepo();
  const r = m.analyze(dir, "Error: Request failed with status code 502", { stack: "next" });
  assert.equal(r.frames.length, 0);
  assert.equal(r.blast.seed, undefined);
  const txt = m.formatText(dir, r);
  assert.match(txt, /no frame maps to a file here/);
  assert.match(txt, /tests touching it: NONE/);
  fs.rmSync(path.join(dir, "src/lib/price.ts"));
  const d = m.analyze(dir, NX_DEV, {});
  assert.equal(d.frames[0].rel, "src/app/orders/[id]/page.tsx");
});

test("enclosing: Kotlin, Java, JS function forms", () => {
  assert.equal(m.enclosing("fun <T> List<T>.second(): T {\n  return this[1]\n}", 2).name, "second");
  assert.equal(m.enclosing("const handler = async (req) => {\n  x\n}", 2).name, "handler");
  assert.equal(m.enclosing("function* gen() {\n  yield 1\n}", 2).name, "gen");
  assert.equal(m.enclosing("  public void run() {\n    x();\n  }", 2).name, "run");
  assert.equal(m.enclosing("class A {\n  async save(x) {\n    if (x) {\n      y\n    }\n  }\n}", 4).name, "save");
  assert.equal(m.enclosing("x\ny", 2).name, "");
  assert.equal(m.enclosing("function outer(a) {\n  const pick = (x) => x.rel\n  fun one() = 1\n  return pick(a)\n}", 4).name, "outer");
  assert.equal(m.enclosing("const pick = (x) => x.rel", 1).name, "pick");
});

test("messageTokens: drops ids and numbers, keeps literals and identifiers", () => {
  const t = m.messageTokens("Order 550e8400-e29b-41d4-a716-446655440000 not found for customerId 42 in 'orderRepository' deadbeefdeadbeef00");
  assert.ok(t.literals.includes("not found for customerId"));
  assert.ok(t.idents.includes("orderRepository"));
  assert.ok(t.idents.includes("customerId"));
  assert.ok(!t.literals.join(" ").includes("550e8400"));
  assert.deepEqual(m.messageTokens(""), { literals: [], idents: [] });
});

test("patterns: every entry is well formed and matching respects the stack", () => {
  const ids = new Set();
  for (const p of PATTERNS) {
    assert.ok(p.id && p.title && p.check && p.causes.length, p.id);
    assert.ok(["kotlin", "next", "go", "any"].includes(p.stack), p.id);
    assert.ok(!ids.has(p.id), `duplicate ${p.id}`);
    ids.add(p.id);
  }
  assert.ok(matchPatterns("LazyInitializationException: could not initialize proxy", "kotlin").some((p) => p.id === "kt-lazy"));
  assert.ok(!matchPatterns("LazyInitializationException", "next").some((p) => p.id === "kt-lazy"));
  assert.ok(matchPatterns("Hydration failed because the server rendered HTML didn't match", "unknown").some((p) => p.id === "nx-hydration"));
});

test("rankSuspects: weights top frames, skips uncommitted, caps reasons", () => {
  const c = (sha, date = "2025-01-01") => ({ sha, short: sha.slice(0, 7), date, author: "a", summary: sha });
  const r = m.rankSuspects({
    frames: [
      { rel: "a", line: 1, blame: [{ ...c("1".repeat(40)), line: 1 }, { ...c("0".repeat(40)), line: 2 }], lineHistory: [c("1".repeat(40))], fileHistory: [c("2".repeat(40))] },
      { rel: "b", line: 5, blame: [{ ...c("2".repeat(40)), line: 4 }], lineHistory: [], fileHistory: [] },
      { rel: "c", line: 5, blame: [], lineHistory: [c("3".repeat(40), "2025-02-01")], fileHistory: [] },
    ],
    pickaxe: [{ token: "x", commits: [c("4".repeat(40), "2025-02-01")] }],
    thrown: [{ file: "a", line: 1, blame: [c("1".repeat(40))] }],
  });
  assert.equal(r[0].sha, "1".repeat(40));
  assert.ok(!r.some((s) => /^0+$/.test(s.sha)));
  assert.equal(r.at(-1).sha, "3".repeat(40));
  const many = { ...r[0], why: ["a", "b", "c", "d", "e"] };
  assert.match(m.formatText(".", { stack: "kotlin", framesTotal: 0, frames: [], frameworkFrames: 0, digest: "", opts: {}, root: { type: "", message: "" }, errors: [], patterns: [], unmapped: [], thrown: [], pickaxe: [], suspects: [many], blast: { callers: [], entries: [], tests: [] }, bisect: [] }), /\+1 more/);
});

test("main: usage and input errors, file / text / stdin, json", () => {
  const { dir } = ktRepo();
  const s1 = sink();
  assert.equal(m.main([], s1), 2);
  assert.match(s1.text, /Usage/);
  const notGit = fs.mkdtempSync(path.join(os.tmpdir(), "bt-ng-"));
  const s2 = sink();
  assert.equal(m.main([notGit, "--text", "x"], s2), 2);
  assert.match(s2.text, /Not a git repository/);
  const s3 = sink();
  assert.equal(m.main([dir, "--trace", "/nope/trace.txt"], s3), 2);
  assert.match(s3.text, /Trace file not found/);
  const s4 = sink();
  assert.equal(m.main([dir, "-"], s4, () => "  "), 2);
  assert.match(s4.text, /Empty error text/);
  const s5 = sink();
  assert.equal(m.main([dir, "--text", "x", "--good", "nope-ref"], s5), 2);
  assert.match(s5.text, /Unknown ref: nope-ref/);
  const tf = path.join(notGit, "t.txt");
  fs.writeFileSync(tf, KT_TRACE);
  const s6 = sink();
  assert.equal(m.main([dir, "--trace", tf, "--stack", "kotlin", "--since", "2020-01-01", "--until", "2030-01-01", "--bad", "HEAD", "--frames", "2"], s6), 0);
  assert.match(s6.text, /# Bug trace/);
  const s7 = sink();
  assert.equal(m.main([dir, "-", "--json"], s7, () => KT_TRACE), 0);
  assert.equal(JSON.parse(s7.text).root.message, "Order already shipped: 42");
  assert.equal(m.parseArgs(["r", "--frames", "x"]).frames, 5);
});

test("CLI entry point runs as a script", () => {
  const { dir } = ktRepo();
  const out = execFileSync(process.execPath, [path.join(DIR, "bug-trace.mjs"), dir, "--text", "java.lang.IllegalStateException: Order already shipped: 1"], { encoding: "utf8" });
  assert.match(out, /Where the message is thrown/);
  assert.match(out, /OrderService.kt:9/);
});

test("shared files are identical to their source skills", () => {
  const same = (a, b) => assert.equal(fs.readFileSync(path.join(SKILLS, a), "utf8"), fs.readFileSync(path.join(SKILLS, b), "utf8"), `${a} != ${b}`);
  same("nocode-kt-ia/scripts/ia-scan.mjs", "nocode-bug-trace/scripts/ia-scan.mjs");
  same("nocode-next-change-review/scripts/next-review.mjs", "nocode-bug-trace/scripts/next-review.mjs");
  same("nocode-next-change-review/scripts/git-range.mjs", "nocode-bug-trace/scripts/git-range.mjs");
});

test("every pattern id has a section in the reference catalogues", () => {
  const refs = ["kotlin-bugs.md", "next-bugs.md", "go-bugs.md"].map((f) => fs.readFileSync(path.join(SKILLS, "nocode-bug-trace/references", f), "utf8")).join("\n");
  for (const p of PATTERNS) assert.match(refs, new RegExp(`^## ${p.id}$`, "m"), p.id);
});

// ---------- Go fixture ----------
const GO = {
  "go.mod": "module example.com/shop\n\ngo 1.22\n",
  "internal/order/service.go": `package order

type Service struct{ repo Repo }

func (s *Service) Cancel(id int64) error {
\to, err := s.repo.Get(id)
\t_ = err
\to.Status = "CANCELLED"
\treturn nil
}
`,
  "internal/order/repo.go": "package order\n\ntype Order struct{ Status string }\ntype Repo interface{ Get(id int64) (*Order, error) }\n",
  "internal/http/handler.go": `package http

import (
\tnethttp "net/http"
\t"example.com/shop/internal/order"
)

func CancelHandler(svc *order.Service) nethttp.HandlerFunc {
\treturn func(w nethttp.ResponseWriter, r *nethttp.Request) {
\t\tsvc.Cancel(1)
\t}
}
`,
  "internal/order/service_test.go": "package order\n\nimport \"testing\"\n\nfunc TestCancel(t *testing.T) { (&Service{}).Cancel(1) }\n",
};
const GO_PANIC = `panic: runtime error: invalid memory address or nil pointer dereference [recovered]
\tpanic: again
[signal SIGSEGV: segmentation violation code=0x1 addr=0x0 pc=0x4a1b2c]

goroutine 7 [running]:
runtime.gopanic({0x5c1e40, 0x7a3b10})
\t/usr/local/go/src/runtime/panic.go:770 +0x132
example.com/shop/internal/order.(*Service).Cancel(0xc000010000, 0x2a)
\t/home/dev/shop/internal/order/service.go:8 +0x1d
example.com/shop/internal/http.CancelHandler.func1({0x6b2f60, 0xc0001a0000}, 0xc0001b2000)
\t/home/dev/shop/internal/http/handler.go:10 +0x25
net/http.HandlerFunc.ServeHTTP(0xc000012345, {0x6b2f60, 0xc0001a0000}, 0xc0001b2000)
\t/usr/local/go/src/net/http/server.go:2166 +0x29
created by net/http.(*Server).Serve in goroutine 1
\t/usr/local/go/src/net/http/server.go:3285 +0x4b4
exit status 2
`;

test("goFn: receivers, closures, generics, created-by", () => {
  assert.deepEqual(m.goFn("example.com/shop/internal/order.(*Service).Cancel(0xc0, 0x2a)"), { pkg: "example.com/shop/internal/order", fn: "Cancel", recv: "Service" });
  assert.equal(m.goFn("main.main()").fn, "main");
  assert.equal(m.goFn("example.com/x/http.CancelHandler.func1.2({0x1, 0x2})").fn, "CancelHandler");
  assert.equal(m.goFn("example.com/x/q.Map[...](0x1)").fn, "Map");
  assert.equal(m.goFn("created by example.com/x/w.(*Pool).Start in goroutine 1").fn, "Start");
  assert.deepEqual(m.goFn("main"), { pkg: "main", fn: "", recv: "" });
});

test("parseTrace + detectStack: Go panic, fatal error and go test output", () => {
  const p = m.parseTrace(GO_PANIC);
  assert.equal(p.root.type, "panic");
  assert.match(p.root.message, /nil pointer dereference/);
  assert.equal(p.errors.length, 2);
  const app = p.frames.filter((f) => !f.framework);
  assert.deepEqual(app.map((f) => f.fn), ["Cancel", "CancelHandler"]);
  assert.equal(app[0].line, 8);
  assert.equal(p.frames.length, 5);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "bt-g-"));
  assert.equal(m.detectStack(empty, GO_PANIC), "go");
  assert.equal(m.detectStack(empty, "fatal error: all goroutines are asleep - deadlock!"), "go");
  write(empty, { "go.mod": "module x\n" });
  assert.equal(m.detectStack(empty, "boom"), "go");
  const f = m.parseTrace("fatal error: concurrent map writes\n\ngoroutine 3 [running]:\n\t/x/a.go:3 +0x1\n");
  assert.equal(f.root.type, "fatal error");
  assert.equal(f.frames[0].fn, "");
  const t = m.parseTrace("--- FAIL: TestCancel (0.00s)\n    service_test.go:12: want CANCELLED, got SHIPPED\nFAIL\n");
  assert.equal(t.root.type, "test failure");
  assert.equal(t.frames[0].file, "service_test.go");
});

test("analyze Go: maps absolute paths, blames, ranks, finds callers, handler and tests", () => {
  const dir = repo(GO);
  const bad = commit(dir, { "internal/order/service.go": GO["internal/order/service.go"].replace('\to.Status = "CANCELLED"', '\tif o.Status == "SHIPPED" {\n\t\treturn nil\n\t}') }, "skip shipped orders");
  // line 8 is now the `if o.Status` check, which is where the nil o is read
  const r = m.analyze(dir, GO_PANIC, {});
  assert.equal(r.stack, "go");
  assert.deepEqual(r.frames.map((f) => f.rel), ["internal/order/service.go", "internal/http/handler.go"]);
  assert.equal(r.frames[0].enclosing.name, "Cancel");
  assert.match(r.frames[0].code, /SHIPPED/);
  assert.equal(r.suspects[0].sha, bad);
  assert.ok(r.patterns.some((p) => p.id === "go-nil"));
  assert.ok(!r.patterns.some((p) => p.id.startsWith("kt-")));
  assert.equal(r.blast.seed, "internal/order/service.go#Cancel");
  assert.deepEqual(r.blast.callers, ["internal/http/handler.go"]);
  assert.deepEqual(r.blast.tests, ["internal/order/service_test.go"]);
  assert.deepEqual(r.blast.entries, ["handler/consumer file internal/http/handler.go"]);
  assert.match(m.formatText(dir, r), /Go: found by name with git grep/);
  const anon = m.analyze(dir, "panic: boom\n\ngoroutine 1 [running]:\n\t/home/dev/shop/internal/order/repo.go:3 +0x1\n", {});
  assert.equal(anon.frames[0].rel, "internal/order/repo.go");
  assert.equal(anon.blast.seed, "internal/order/repo.go#?");
  assert.deepEqual(anon.blast.callers, []);
});
