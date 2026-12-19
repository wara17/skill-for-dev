// Tests for kiritor/skills/nocode-kt-change-review/scripts/change-review.mjs
// Run: node --test tests/kiritor/change-review.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const SCRIPT = path.join(SKILLS, "nocode-kt-change-review/scripts/change-review.mjs");
const m = await import(SCRIPT);
const { indexProject } = await import(path.join(SKILLS, "nocode-kt-change-review/scripts/ia-scan.mjs"));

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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cr-"));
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

const K = "src/main/kotlin/shop";
const T = "src/test/kotlin/shop";
const BASE = {
  [`${K}/OrderController.kt`]: `package shop

@RestController
@RequestMapping("/api/orders")
class OrderController(private val service: OrderService) {
    @GetMapping("/{id}")
    fun get(@PathVariable id: Long) = service.find(id)

    @PostMapping("/{id}/cancel")
    fun cancel(@PathVariable id: Long) {
        service.cancel(id)
    }

    @DeleteMapping("/{id}")
    fun delete(@PathVariable id: Long) = service.find(id)
}
`,
  [`${K}/OrderGraphql.kt`]: `package shop

@Controller
class OrderGraphql(private val service: OrderService) {
    @MutationMapping("cancelOrder")
    fun cancelOrder(id: Long) = service.cancel(id)
}
`,
  [`${K}/OrderService.kt`]: `package shop

@Service
class OrderService(private val repo: OrderRepository) {
    fun find(id: Long): String = "order {" + id

    fun cancel(id: Long) {
        repo.mark(id, "CANCELLED")
    }

    fun create(sku: String): Long {
        return 1
    }

    fun legacy() = repo.mark(0, "X")
}
`,
  [`${K}/OrderRepository.kt`]: `package shop

interface OrderRepository {
    fun mark(id: Long, status: String)
}
`,
  [`${K}/OrderEntity.kt`]: `package shop

@Entity
@Table(name = "orders")
class OrderEntity(@Id val id: Long)
`,
  [`${K}/CleanupJob.kt`]: `package shop

@Component
class CleanupJob(private val service: OrderService) {
    @Scheduled(cron = "0 0 * * * *")
    fun run() = service.legacy()
}
`,
  [`${K}/OldThing.kt`]: `package shop

class OldThing
`,
  [`${K}/UsesOld.kt`]: `package shop

class UsesOld(val t: OldThing)
`,
  [`${K}/Events.kt`]: `package shop

@Component
class Events {
    @KafkaListener(topics = ["order-created"])
    fun on(m: String) {}
}
`,
  "src/main/resources/application.yml": "shop:\n  old-key: 1\n  db:\n    password: hunter2\n",
  "src/main/graphql/schema.graphqls": "type Mutation { cancelOrder(id: ID!): Boolean }\n",
  "build.gradle.kts": "plugins {}\n",
  [`${T}/OrderServiceTest.kt`]: `package shop

class OrderServiceTest {
    @Test fun cancels() { val s = OrderService(mockk()); s.cancel(1); verify { } }
    @Test fun finds() { assertEquals("x", "x") }
}
`,
  [`${T}/OrderControllerTest.kt`]: `package shop

class OrderControllerTest { fun t() = mvc.post("/api/orders/1/cancel") }
`,
};
const BRANCH = {
  [`${K}/OrderController.kt`]: BASE[`${K}/OrderController.kt`]
    .replace("service.cancel(id)", 'service.cancel(id, "user")')
    .replace(`    @DeleteMapping("/{id}")
    fun delete(@PathVariable id: Long) = service.find(id)
`, `    @GetMapping("/{id}/history")
    fun history(@PathVariable id: Long) = service.find(id)
`),
  [`${K}/OrderService.kt`]: `package shop

@Service
class OrderService(private val repo: OrderRepository) {
    fun find(id: Long): String = "order {" + id

    fun cancel(id: Long, reason: String) {
        repo.mark(id, "CANCELLED:" + reason)
    }

    @Transactional
    fun create(sku: String): Long {
        return 1
    }

    fun audit(id: Long) = println(id)
}
`,
  [`${K}/OrderEntity.kt`]: `package shop

@Entity
@Table(name = "orders")
class OrderEntity(@Id val id: Long, val reason: String?)
`,
  [`${K}/RefundService.kt`]: "package shop\n\n@Service\nclass RefundService { fun refund(id: Long) {} }\n",
  [`${K}/OldThing.kt`]: null,
  [`${K}/Events.kt`]: BASE[`${K}/Events.kt`].replace("order-created", "order-created-v2"),
  "src/main/resources/application.yml": "shop:\n  new-key: 2\n  db:\n    password: hunter2\n",
  "src/main/graphql/schema.graphqls": "type Mutation { cancelOrder(id: ID!, reason: String): Boolean }\n",
  "build.gradle.kts": "plugins { id(\"x\") }\n",
  [`${T}/OrderServiceTest.kt`]: `package shop

class OrderServiceTest {
    @Test fun cancels() { val s = OrderService(mockk()); s.cancel(1, "r") }
}
`,
  [`${T}/RefundServiceTest.kt`]: "package shop\n\nclass RefundServiceTest { @Test fun r() {} }\n",
};

let dir;
test("setup: base on main, change on a branch", () => {
  dir = repo(BASE);
  g(dir, "checkout", "-q", "-b", "feature");
  commit(dir, BRANCH);
  assert.equal(g(dir, "rev-list", "--count", "main..HEAD").trim(), "1");
});

test("shared files are identical in both skills", () => {
  for (const f of ["scripts/ia-scan.mjs", "references/risk-rubric.md"]) {
    const a = fs.readFileSync(path.join(SKILLS, "nocode-kt-ia", f), "utf8");
    const b = fs.readFileSync(path.join(SKILLS, "nocode-kt-change-review", f), "utf8");
    assert.equal(a, b, `copy kiritor/skills/nocode-kt-ia/${f} over the nocode-kt-change-review copy`);
  }
});

test("parseFunctions: owners, block and expression bodies, annotations, strings with braces", () => {
  const src = `package x
class A {
    @Transactional
    @Cacheable("a")
    fun one(a: Int, b: Map<String, Int>): String = "{" +
        a
    fun two() {
        val s = "}"
        if (true) { println(s) }
    }
    class Inner { fun three(vararg x: Int,) = 1 }
    abstract fun four(x: Int)
    fun String.ext() = length
    private suspend fun <T> five(t: T): T = t
}
fun top() = 1
interface I { fun six(): Int }
`;
  const f = m.parseFunctions(src);
  const by = Object.fromEntries(f.map((x) => [x.name, x]));
  assert.deepEqual(f.map((x) => x.name), ["one", "two", "three", "four", "ext", "five", "top", "six"]);
  assert.equal(by.one.owner, "A");
  assert.equal(by.one.arity, 2);
  assert.deepEqual(by.one.annotations, ["@Transactional", '@Cacheable("a")']);
  assert.match(by.one.body, /a$/);
  assert.equal(by.one.endLine, 6);
  assert.equal(by.two.endLine, 10);
  assert.match(by.two.body, /println/);
  assert.equal(by.three.owner, "Inner");
  assert.equal(by.three.arity, 1);
  assert.equal(by.four.body, "");
  assert.equal(by.ext.receiver, "String");
  assert.equal(by.five.arity, 1);
  assert.equal(by.top.owner, "");
  assert.equal(by.six.owner, "I");
  assert.equal(m.arity(""), 0);
});

test("blankStrings keeps quotes and offsets", () => {
  const s = 'a "{x}" \'}\' """\n{\n""" b';
  const b = m.blankStrings(s);
  assert.equal(b.length, s.length);
  assert.ok(!b.includes("{") && !b.includes("}"));
  assert.equal(m.blankStrings('"open').length, 5);
  assert.equal(m.blankStrings('"""never closed').length, 15);
});

test("diffFunctions: signature, annotations, body, removed, added", () => {
  const d = m.diffFunctions(BASE[`${K}/OrderService.kt`], BRANCH[`${K}/OrderService.kt`]);
  const kinds = Object.fromEntries(d.touched.map((t) => [t.new.name, t.kinds]));
  assert.deepEqual(kinds.cancel, ["signature", "body"]);
  assert.deepEqual(kinds.create, ["annotations"]);
  assert.ok(!("find" in kinds));
  assert.deepEqual(d.removed.map((r) => r.name), ["legacy"]);
  assert.deepEqual(d.added.map((r) => r.name), ["audit"]);
  assert.deepEqual(m.diffFunctions(null, "class A { fun x() {} }").added.map((r) => r.name), ["x"]);
  const sig = m.diffFunctions("class A { fun x(a: Int): Int = a }", "class A { fun x(a: Long): Int = a }");
  assert.deepEqual(sig.touched[0].kinds, ["signature"]);
});

test("testDelta counts tests and removed assertions", () => {
  const d = m.testDelta(BASE[`${T}/OrderServiceTest.kt`], BRANCH[`${T}/OrderServiceTest.kt`]);
  assert.equal(d.testsBefore, 2);
  assert.equal(d.testsAfter, 1);
  assert.equal(d.removedAsserts.length, 2);
  assert.deepEqual(m.testDelta(null, null), { testsBefore: 0, testsAfter: 0, removedAsserts: [] });
});

test("resolveRange: branch mode and auto on a clean branch", () => {
  const r = m.resolveRange(dir, { mode: "branch" });
  assert.equal(r.mode, "branch");
  assert.equal(r.to, "HEAD");
  assert.match(r.label, /main@\w+ \(merge-base\) ↔ HEAD@\w+ \(1 commit\)/);
  assert.equal(m.resolveRange(dir, {}).mode, "branch");
  assert.equal(m.detectBase(dir, "main"), "main");
  assert.equal(m.detectBase(dir), "main");
  assert.equal(m.detectBase(dir, "nope"), null);
});

test("analyze branch: old code touched, callers not updated, removed, contracts, tests", () => {
  const res = m.analyze(dir, m.resolveRange(dir, { mode: "branch" }));
  const files = Object.fromEntries(res.files.map((f) => [path.basename(f.path), f]));
  assert.equal(files["RefundService.kt"].existing, false);
  assert.equal(files["OldThing.kt"].status, "D");
  assert.equal(files["OrderService.kt"].layer, "service");
  const cancel = res.oldTouched.find((t) => t.new.name === "cancel" && t.file.endsWith("OrderService.kt"));
  assert.deepEqual(cancel.kinds, ["signature", "body"]);
  assert.deepEqual(res.oldTouched.find((t) => t.file.endsWith("OrderController.kt")).kinds, ["body"]);
  assert.match(cancel.old.sig, /fun cancel\(id: Long\)/);
  assert.match(cancel.new.sig, /reason: String/);
  assert.ok(cancel.notUpdated.some((c) => c.endsWith("OrderGraphql.kt")), "GraphQL caller was not updated");
  assert.ok(!cancel.notUpdated.some((c) => c.endsWith("OrderController.kt")), "controller was updated");
  assert.ok(cancel.testCallers.some((c) => c.endsWith("OrderServiceTest.kt")));
  const legacy = res.removedFns.find((r) => r.fn.name === "legacy");
  assert.ok(legacy.callers.some((c) => c.endsWith("CleanupJob.kt")));
  assert.ok(res.removedTypes.find((r) => r.type === "OldThing").callers.some((c) => c.endsWith("UsesOld.kt")));
  assert.ok(res.newCode.some((n) => n.fn.name === "audit" && !n.newFile));
  assert.ok(res.newCode.some((n) => n.fn.name === "refund" && n.newFile));
  const c = res.contracts;
  assert.deepEqual(c.endpointsAdded.map((e) => e.endpoint), ["GET /api/orders/{id}/history"]);
  assert.deepEqual(c.endpointsRemoved.map((e) => e.endpoint), ["DELETE /api/orders/{id}"]);
  assert.deepEqual(c.tablesTouched[0].tables, ["orders"]);
  assert.deepEqual(c.configAdded.map((k) => k.key), ["shop.new-key"]);
  assert.deepEqual(c.configRemoved.map((k) => k.key), ["shop.old-key"]);
  assert.deepEqual(c.topicsAdded.map((t) => t.topic), ["order-created-v2"]);
  assert.deepEqual(c.topicsRemoved.map((t) => t.topic), ["order-created"]);
  assert.equal(c.schemas.length, 1);
  assert.equal(c.build.length, 1);
  assert.ok(res.warnings.some((w) => /no migration/.test(w)));
  const weak = res.tests.find((t) => t.file.endsWith("OrderServiceTest.kt"));
  assert.equal(weak.testsAfter, 1);
  assert.ok(!weak.added);
  assert.ok(res.tests.find((t) => t.file.endsWith("RefundServiceTest.kt")).added);
  assert.ok(res.seeds.includes("OrderService#cancel"));
  assert.ok(res.seeds.includes("table:orders"));
  assert.ok(["S", "M", "L"].includes(res.size));
});

test("apiToTest: direct vs possible endpoints and test coverage", () => {
  const res = m.analyze(dir, m.resolveRange(dir, { mode: "branch" }));
  const api = Object.fromEntries(res.apiToTest.map((e) => [e.endpoint, e]));
  const cancel = api["POST /api/orders/{id}/cancel"];
  assert.equal(cancel.certainty, "direct");
  assert.equal(cancel.handler, "cancel");
  assert.ok(cancel.via.includes("OrderService#cancel"));
  assert.ok(cancel.tested.some((t) => t.endsWith("OrderControllerTest.kt")));
  const gql = api["GRAPHQL MUTATION cancelOrder"];
  assert.equal(gql.certainty, "direct");
  assert.deepEqual(gql.tested, []);
  assert.ok(!api["GET /api/orders/{id}"], "get() does not call cancel");
  assert.ok(!api["GET /api/orders/{id}/history"], "removed delete() in the controller does not mark other handlers");
  assert.equal(res.apiToTest[0].certainty, "direct");
  const text = m.formatText(dir, res);
  assert.match(text, /\[direct\] GRAPHQL MUTATION cancelOrder .* tests: NONE/);
});

test("apiToTest marks controllers reached through another type as possible", () => {
  const d = repo({
    "src/main/kotlin/a/Low.kt": "package a\nclass Low { fun go() {} }\n",
    "src/main/kotlin/a/Mid.kt": "package a\n@Service\nclass Mid(private val low: Low) { fun run() = low.go() }\n",
    "src/main/kotlin/a/Ctl.kt": 'package a\n@RestController\nclass Ctl(private val mid: Mid) {\n    @GetMapping("/x")\n    fun x() = mid.run()\n}\n',
  });
  const ix = indexProject(d);
  const api = m.apiToTest(ix, [{ fn: { owner: "Low", name: "go" }, file: "src/main/kotlin/a/Low.kt" }]);
  assert.equal(api[0].endpoint, "GET /x");
  assert.equal(api[0].certainty, "possible");
  const d2 = repo({ "src/main/kotlin/a/Ctl.kt": 'package a\n@RestController\nclass Ctl {\n    @GetMapping("/y")\n    fun y() = helper()\n    @GetMapping("/z")\n    fun z() = 1\n    private fun helper() = 2\n}\n' });
  const inner = m.apiToTest(indexProject(d2), [{ fn: { owner: "Ctl", name: "helper" }, file: "src/main/kotlin/a/Ctl.kt" }]);
  assert.deepEqual(inner.map((e) => `${e.certainty} ${e.endpoint}`), ["direct GET /y"]);
  const self = m.apiToTest(ix, [{ fn: { owner: "Ctl", name: "x" }, file: "src/main/kotlin/a/Ctl.kt" }, { fn: { owner: "Mid", name: "run" }, file: "src/main/kotlin/a/Mid.kt" }]);
  assert.equal(self[0].certainty, "direct");
  assert.deepEqual(self[0].via, ["Ctl#x", "Mid#run"]);
  assert.deepEqual(m.apiToTest(ix, [{ fn: { owner: "", name: "nothing" }, file: "x" }]), []);
});

test("wip, wip-only and auto with uncommitted work", () => {
  write(dir, { [`${K}/OrderService.kt`]: BRANCH[`${K}/OrderService.kt`].replace("println(id)", "println(id + 1)"), [`${K}/Draft.kt`]: "package shop\nclass Draft { fun d() {} }\n" });
  const auto = m.resolveRange(dir, {});
  assert.ok(auto.needsChoice);
  assert.deepEqual(auto.options, ["wip", "branch", "wip-only"]);
  const only = m.analyze(dir, m.resolveRange(dir, { mode: "wip-only" }));
  assert.deepEqual(only.files.map((f) => path.basename(f.path)).sort(), ["Draft.kt", "OrderService.kt"]);
  assert.ok(only.files.find((f) => f.path.endsWith("Draft.kt")).untracked);
  assert.ok(only.oldTouched.some((t) => t.new.name === "audit"));
  const wip = m.analyze(dir, m.resolveRange(dir, { mode: "wip" }));
  assert.ok(wip.files.length > only.files.length);
  assert.ok(wip.files.some((f) => f.path.endsWith("Draft.kt")));
  const br = m.analyze(dir, m.resolveRange(dir, { mode: "branch" }));
  assert.ok(br.warnings.some((w) => /uncommitted/.test(w)));
  let o = sink();
  assert.equal(m.main([dir], o), 0);
  assert.match(o.text, /NEEDS_CHOICE/);
  o = sink();
  assert.equal(m.main([dir, "--mode", "wip-only"], o), 0);
  assert.match(o.text, /\(untracked\)/);
  // restore a clean tree
  g(dir, "checkout", "-q", "--", ".");
  fs.rmSync(path.join(dir, K, "Draft.kt"));
});

test("commit mode: one sha and a range; warns that callers come from disk", () => {
  const sha = g(dir, "rev-parse", "HEAD").trim();
  const one = m.resolveRange(dir, { commit: sha });
  assert.equal(one.mode, "commit");
  assert.equal(one.from, `${sha}^`);
  const second = commit(dir, { [`${K}/RefundService.kt`]: "package shop\n\n@Service\nclass RefundService { fun refund(id: Long) { println(id) } }\n" }, "refund");
  const res = m.analyze(dir, m.resolveRange(dir, { mode: "commit", commit: sha }));
  assert.ok(res.warnings.some((w) => /on disk/.test(w)));
  const rng = m.analyze(dir, m.resolveRange(dir, { mode: "commit", commit: `${sha}..${second}` }));
  assert.deepEqual(rng.files.map((f) => path.basename(f.path)), ["RefundService.kt"]);
  assert.ok(rng.oldTouched.some((t) => t.new.name === "refund"));
});

test("resolveRange errors and nothing to review", () => {
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), "cr-plain-"));
  assert.match(m.resolveRange(plain).error, /Not a git repository/);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "cr-empty-"));
  g(empty, "init", "-q");
  assert.match(m.resolveRange(empty).error, /no commits/);
  assert.match(m.resolveRange(dir, { mode: "commit", commit: "deadbeef" }).error, /Unknown commit/);
  assert.match(m.resolveRange(dir, { mode: "commit" }).error, /needs --commit/);
  assert.match(m.resolveRange(dir, { mode: "nope" }).error, /Unknown mode/);
  assert.match(m.resolveRange(dir, { mode: "branch", base: "nope" }).error, /Base branch not found: nope/);
  const solo = repo({ "a.kt": "class A" });
  g(solo, "branch", "-m", "main", "trunk");
  assert.match(m.resolveRange(solo, {}).error, /tried origin\/HEAD/);
  const clean = repo({ "a.kt": "class A" });
  assert.ok(m.resolveRange(clean, {}).nothing);
  assert.ok(m.resolveRange(clean, { mode: "branch" }).nothing);
  assert.ok(m.resolveRange(clean, { mode: "wip-only" }).nothing);
  let o = sink();
  assert.equal(m.main([clean], o), 0);
  assert.match(o.text, /NOTHING_TO_REVIEW/);
  o = sink();
  assert.equal(m.main([clean, "--mode", "wip-only"], o), 0);
  assert.match(o.text, /NOTHING_TO_REVIEW: no difference in/);
  assert.equal(m.readAt(clean, m.WORKTREE, "missing.kt"), null);
  assert.equal(m.readAt(clean, "HEAD", null), null);
  assert.equal(m.git(plain, ["status"]), null);
});

test("renames are followed and comparing a non-Kotlin change is fine", () => {
  const d = repo({ "src/main/kotlin/A.kt": "class A { fun a() = 1 }\n", "README.md": "x" });
  g(d, "checkout", "-q", "-b", "f");
  g(d, "mv", "src/main/kotlin/A.kt", "src/main/kotlin/B.kt");
  commit(d, { "README.md": "y", "src/main/resources/application.properties": "a.b=1\n" });
  const res = m.analyze(d, m.resolveRange(d, { mode: "branch" }));
  const ren = res.files.find((f) => f.status === "R");
  assert.equal(ren.old, "src/main/kotlin/A.kt");
  assert.deepEqual(res.contracts.configAdded.map((k) => k.key), ["a.b"]);
  assert.match(m.formatText(d, res), /src\/main\/kotlin\/A.kt → src\/main\/kotlin\/B.kt/);
});

test("main: usage, error, text, json; never prints config values", () => {
  let o = sink();
  assert.equal(m.main([], o), 2);
  assert.match(o.text, /Usage/);
  o = sink();
  assert.equal(m.main([os.tmpdir() + "/definitely-not-a-repo-xyz"], o), 2);
  o = sink();
  assert.equal(m.main([dir, "--mode", "branch", "--depth", "x"], o), 0);
  assert.match(o.text, /# Change review/);
  assert.match(o.text, /## Old code touched/);
  assert.match(o.text, /NOT updated in this change: .*OrderGraphql\.kt/);
  assert.match(o.text, /annotations: \[\] → \[@Transactional\]/);
  assert.match(o.text, /## API to test/);
  assert.match(o.text, /OrderController#cancel .*\n  callers: 0 \(entry point: see API to test\)/);
  assert.match(o.text, /Tests weakened/);
  assert.ok(!o.text.includes("hunter2"));
  o = sink();
  assert.equal(m.main([dir, "--base", "main", "--mode", "branch", "--json", "--depth", "1"], o), 0);
  const j = JSON.parse(o.text);
  assert.ok(j.oldTouched.some((t) => t.new.name === "cancel" && t.notUpdated.length));
  assert.ok(j.apiToTest.length >= 2);
  assert.ok(!o.text.includes("hunter2"));
  assert.deepEqual(m.parseArgs(["r", "--commit", "a..b"]).commit, "a..b");
});

test("CLI runs as a script", () => {
  const out = execFileSync(process.execPath, [SCRIPT, dir, "--mode", "branch"], { encoding: "utf8" });
  assert.match(out, /Compared: main@/);
});

test("more cases: migration, deleted test, top-level fn, generics, origin/HEAD, auto wip-only, graphql test", () => {
  const d = repo({
    "src/main/kotlin/a/Util.kt": "package a\nfun helper(x: Int) = x\n",
    "src/main/kotlin/a/Repo.kt": "package a\ninterface Repo { fun <T> load(t: T): Map<String, List<T>> }",
    "src/main/kotlin/a/Gql.kt": "package a\n@Controller\nclass Gql(private val s: Svc) {\n    @QueryMapping\n    fun item() = s.get()\n}\n",
    "src/main/kotlin/a/Svc.kt": "package a\n@Service\nclass Svc { fun get() = 1 }\n",
    "src/main/kotlin/a/Ent.kt": "package a\n@Entity\n@Table(name = \"items\")\nclass Ent(val id: Long)\n",
    "src/main/kotlin/a/Caller.kt": "package a\nclass Caller { fun c() = helper(1) }\n",
    "src/main/resources/application.properties": "a.one=1\n",
    "src/test/kotlin/a/GqlTest.kt": "package a\nclass GqlTest { fun t() = graphql(\"{ item }\") }\n",
    "src/test/kotlin/a/OldTest.kt": "package a\nclass OldTest { @Test fun a() { assertTrue(true) } }\n",
    "src/test/kotlin/a/ManyTest.kt": "package a\nclass ManyTest {\n" + [1, 2, 3, 4, 5, 6, 7].map((i) => `    @Test fun t${i}() { assertEquals(${i}, ${i}) }`).join("\n") + "\n    @Test fun keep() {}\n}\n",
  });
  g(d, "update-ref", "refs/remotes/origin/main", "HEAD");
  g(d, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  assert.equal(m.detectBase(d), "origin/main");
  write(d, { "src/main/kotlin/a/Svc.kt": "package a\n@Service\nclass Svc { fun get() = 2 }\n" });
  assert.equal(m.resolveRange(d, {}).mode, "wip-only");
  g(d, "checkout", "-q", "-b", "f");
  commit(d, {
    "src/main/kotlin/a/Util.kt": "package a\nfun helper(x: Int) = x + 1\n",
    "src/main/kotlin/a/Repo.kt": "package a\ninterface Repo { fun <T> load(t: T): Map<String, Set<T>> }",
    "src/main/kotlin/a/Ent.kt": "package a\n@Entity\n@Table(name = \"items\")\nclass Ent(val id: Long, val name: String?)\n",
    "src/main/resources/db/migration/V2__name.sql": "alter table items add column name varchar(10);\n",
    "src/main/resources/application.properties": "a.one=1\na.two=2\n",
    "src/test/kotlin/a/OldTest.kt": null,
    "src/test/kotlin/a/ManyTest.kt": "package a\nclass ManyTest {\n    @Test fun keep() {}\n    @Test fun more() {}\n}\n",
  });
  const res = m.analyze(d, m.resolveRange(d, { mode: "branch" }));
  assert.equal(res.range.base, "origin/main");
  assert.deepEqual(res.contracts.migrations.map((x) => x.status), ["A"]);
  assert.ok(!res.warnings.some((w) => /no migration/.test(w)));
  assert.deepEqual(res.contracts.configAdded.map((k) => k.key), ["a.two"]);
  const top = res.oldTouched.find((t) => t.new.name === "helper");
  assert.equal(top.new.owner, "");
  assert.ok(res.seeds.includes("text:helper"));
  assert.ok(top.callers.some((c) => c.endsWith("Caller.kt")));
  assert.deepEqual(res.oldTouched.find((t) => t.new.name === "load").kinds, ["signature"]);
  assert.ok(res.tests.some((t) => t.status === "D" && t.file.endsWith("OldTest.kt")));
  const many = res.tests.find((t) => t.file.endsWith("ManyTest.kt"));
  assert.equal(many.removedAsserts.length, 7);
  const text = m.formatText(d, res);
  assert.match(text, /\(top level\)#helper/);
  assert.match(text, /\+2 more/);
  assert.match(text, /D src\/test\/kotlin\/a\/OldTest.kt: @Test 1 → 0/);
  const api = m.apiToTest(indexProject(d), [{ fn: { owner: "Svc", name: "get" }, file: "src/main/kotlin/a/Svc.kt" }]);
  assert.equal(api[0].endpoint, "GRAPHQL QUERY item");
  assert.deepEqual(api[0].tested, ["src/test/kotlin/a/GqlTest.kt"]);
  const grew = m.analyze(d, { from: "HEAD", to: m.WORKTREE, label: "x" });
  assert.equal(grew.size, "S");
});

test("formatText: possible endpoints, removed with no callers, assertion-only test change", () => {
  const d = repo({ "src/test/kotlin/a/ATest.kt": "class ATest { @Test fun a() { assertTrue(x) } }\n", "src/test/kotlin/a/BTest.kt": "class BTest { @Test fun a() {} }\n" });
  write(d, { "src/test/kotlin/a/ATest.kt": "class ATest { @Test fun a() { } }\n", "src/test/kotlin/a/BTest.kt": "class BTest { @Test fun a() {}\n @Test fun b() {} }\n" });
  const res = m.analyze(d, m.resolveRange(d, { mode: "wip-only" }));
  assert.ok(res.tests.find((t) => t.file.endsWith("ATest.kt") && !t.added && t.removedAsserts.length === 1));
  assert.ok(res.tests.find((t) => t.file.endsWith("BTest.kt") && t.added));
  res.removedFns.push({ file: "x.kt", fn: { owner: "", name: "gone", arity: 0, line: 1 }, callers: [] });
  res.removedTypes.push({ type: "Gone", file: "x.kt", callers: [] });
  res.apiToTest = [{ endpoint: "GET /p", file: "C.kt", line: 3, handler: "", certainty: "possible", via: ["(top level)#gone"], tested: ["T.kt"] }];
  const t = m.formatText(d, res);
  assert.match(t, /\(top level\)#gone\/0 \(x.kt:1\) — callers left: none/);
  assert.match(t, /Gone \(x.kt\) — still referenced by: none/);
  assert.match(t, /\[possible\] GET \/p  \(C.kt:3\) via \(top level\)#gone — tests: T.kt/);
  assert.match(t, /removed assertions: `/);
});

test("apiToTest sorts direct before possible", () => {
  const d = repo({
    "src/main/kotlin/a/Low.kt": "package a\nclass Low { fun go() {} }\n",
    "src/main/kotlin/a/Mid.kt": "package a\n@Service\nclass Mid(private val low: Low) { fun run() = low.go() }\n",
    "src/main/kotlin/a/Ctl.kt": 'package a\n@RestController\nclass Ctl(private val mid: Mid, private val low: Low) {\n    @GetMapping("/a")\n    fun a() = mid.run()\n    @GetMapping("/b")\n    fun b() = 1\n}\n',
    "src/main/kotlin/a/Ctl2.kt": 'package a\n@RestController\nclass Ctl2(private val low: Low) {\n    @GetMapping("/c")\n    fun c() = low.go()\n}\n',
  });
  const api = m.apiToTest(indexProject(d), [{ fn: { owner: "Low", name: "go" }, file: "src/main/kotlin/a/Low.kt" }]);
  assert.deepEqual(api.map((e) => `${e.certainty} ${e.endpoint}`), ["direct GET /c", "possible GET /a", "possible GET /b"]);
});
