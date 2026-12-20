// Tests for kiritor/skills/nocode-ac-plan/scripts/ac-scan.mjs
// Run: node --test tests/kiritor/ac-plan.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SKILLS = path.resolve(here, "../../kiritor/skills");
const SCRIPT = path.join(SKILLS, "nocode-ac-plan/scripts/ac-scan.mjs");
const m = await import(SCRIPT);

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "acplan-"));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return dir;
}
const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
const g = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { env, stdio: "pipe", encoding: "utf8" });
const gitInit = (dir) => {
  g(dir, "init", "-q", "-b", "main");
  g(dir, "add", "-A");
  g(dir, "commit", "-qm", "init");
};

const KT_CTRL = `package a.order
@RestController
@RequestMapping("/api/orders")
class OrderController(val s: OrderService) {
  @PostMapping
  fun createOrder(@Valid @RequestBody req: CreateOrderRequest) = s.create(req)
  @RequestMapping(value = ["/x"], method = [RequestMethod.PUT])
  fun put() {}
  @GetMapping("/any", produces = ["application/json"])
  fun any() {}
}
data class CreateOrderRequest(
  @field:NotBlank @field:Size(min = 3, max = 100) val customerName: String,
  @field:Email val email: String,
  @field:Min(1) @field:Max(50) val quantity: Int,
  @field:Positive val amount: BigDecimal,
  @field:Pattern(regexp = "^[A-Z]{3}$") val currency: String,
  @field:Past val birthDate: LocalDate,
  @field:Future val deliverOn: LocalDate?,
  val active: Boolean = true,
  val tags: List<String> = emptyList(),
  val id: UUID? = null,
  val meta: Meta? = null,
  val note: String? = null,
)
class Plain(val x: Int)
`;

test("parseAC: numbered, AC-ids, bullets, Given/When/Then, vague words, numbers, duplicates", () => {
  const items = m.parseAC(`intro line
AC1: Customer can create an order
  Given a logged in customer
  When they submit an order
  Then the order is saved and returns 201
  And an email is sent
AC1 - duplicate id fast
2) หน้ารายการต้องโหลดเร็ว ไม่เกิน 3 วินาที
- Given admin
  When delete
* Scenario: upload a CSV file up to 5 MB`);
  assert.deepEqual(items.map((i) => i.id), ["AC1", "AC2", "AC3", "AC4", "AC5", "AC6"]);
  assert.equal(items[0].text, "intro line");
  assert.deepEqual(items[1].gwt, { given: ["a logged in customer"], when: ["they submit an order"], then: ["the order is saved and returns 201", "an email is sent"] });
  assert.equal(items[1].missingThen, false);
  assert.deepEqual(items[1].checks.map((c) => c.topic), ["create", "auth", "notify"]);
  assert.deepEqual(items[2].vague, ["fast"]);
  assert.deepEqual(items[3].vague, ["เร็ว"]);
  assert.deepEqual(items[3].numbers, ["3 วินาที"]);
  assert.equal(items[4].missingThen, true);
  assert.deepEqual(items[5].numbers, ["5 MB"]);
  assert.equal(items[5].checks[0].topic, "file");
  assert.deepEqual(m.parseAC(""), []);
});

test("detectStack, walk ignores build folders", () => {
  assert.equal(m.detectStack(["build.gradle.kts"]), "kotlin");
  assert.equal(m.detectStack(["package.json", "app/page.tsx"]), "next");
  assert.equal(m.detectStack(["pom.xml", "web/package.json", "web/next.config.mjs"]), "both");
  assert.equal(m.detectStack(["README.md"]), "unknown");
  const dir = fixture({ "a.kt": "", "node_modules/x.js": "", "build/y.kt": "" });
  assert.deepEqual(m.walk(dir), ["a.kt"]);
});

test("ktModels and ktEndpoints", () => {
  const models = m.ktModels("O.kt", KT_CTRL);
  assert.deepEqual(models.map((x) => x.name), ["CreateOrderRequest"]);
  const f = Object.fromEntries(models[0].fields.map((x) => [x.name, x]));
  assert.equal(f.customerName.type, "string");
  assert.equal(f.customerName.notBlank, true);
  assert.equal(f.customerName.min, 3);
  assert.equal(f.customerName.max, 100);
  assert.equal(f.email.email, true);
  assert.equal(f.quantity.type, "int");
  assert.equal(f.amount.type, "number");
  assert.equal(f.currency.pattern, "^[A-Z]{3}$");
  assert.equal(f.birthDate.past, true);
  assert.equal(f.deliverOn.required, false);
  assert.deepEqual([f.active.type, f.tags.type, f.id.type, f.meta.type], ["boolean", "array", "uuid", "object"]);
  assert.equal(f.active.required, false);
  const eps = m.ktEndpoints("O.kt", KT_CTRL + 'class Other {\n @DeleteMapping("/z")\n fun z() {}\n}\n@RestController\n@RequestMapping("/v2")\nclass V2 {\n @RequestMapping\n fun r() {}\n}');
  assert.deepEqual(eps.map((e) => `${e.name} ${e.fn}`), ["POST /api/orders createOrder", "PUT /api/orders/x put", "GET /api/orders/any any", "DELETE /z z", "ANY /v2 r"]);
  assert.deepEqual(m.ktModels("x.kt", "data class OrderDto(val code: Char)\nclass Q(@field:NotNull val n: Short?)"), [{ name: "OrderDto", file: "x.kt:1", fields: [{ name: "code", type: "string", kotlinType: "Char", required: true, notBlank: false, min: undefined, max: undefined, email: false, positive: false, positiveOrZero: false, pattern: "", past: false, future: false }] }, { name: "Q", file: "x.kt:2", fields: [{ name: "n", type: "int", kotlinType: "Short?", required: false, notBlank: false, min: undefined, max: undefined, email: false, positive: false, positiveOrZero: false, pattern: "", past: false, future: false }] }]);
  assert.deepEqual(m.ktModels("y.kt", "data class EmptyRequest(\n  // nothing\n)"), []);
});

test("zodModels: types, constraints, enum, optional, coerce", () => {
  const src = `import { z } from "zod";
export const orderSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().email(),
  site: z.string().url().optional(),
  ref: z.string().uuid(),
  code: z.string().regex(/^[A-Z]{3}$/),
  qty: z.number().int().min(1).max(50),
  price: z.coerce.number().positive(),
  stock: z.number().nonnegative().default(0),
  pin: z.string().length(6),
  kind: z.enum(["A", "B"]),
  on: z.date(),
  ok: z.boolean(),
  tags: z.array(z.string()).nonempty(),
  addr: z.object({ city: z.string() }),
  "quoted": z.string().nullish(),
  bad,
});
const empty = z.object({});`;
  const [s] = m.zodModels("s.ts", src);
  assert.equal(s.name, "orderSchema");
  assert.equal(s.file, "s.ts:2");
  const f = Object.fromEntries(s.fields.map((x) => [x.name, x]));
  assert.equal(f.name.notBlank, true);
  assert.equal(f.name.max, 100);
  assert.equal(f.email.email, true);
  assert.equal(f.site.required, false);
  assert.equal(f.ref.uuid, true);
  assert.equal(f.code.pattern, "^[A-Z]{3}$");
  assert.equal(f.qty.type, "int");
  assert.equal(f.price.type, "number");
  assert.equal(f.price.positive, true);
  assert.equal(f.stock.positiveOrZero, true);
  assert.equal(f.stock.required, false);
  assert.deepEqual([f.pin.min, f.pin.max], [6, 6]);
  assert.deepEqual(f.kind.values, ["A", "B"]);
  assert.deepEqual([f.on.type, f.ok.type, f.tags.type, f.addr.type], ["date", "boolean", "array", "object"]);
  assert.equal(f.tags.notBlank, true);
  assert.equal(f.quoted.required, false);
  assert.equal(m.zodModels("s.ts", src).length, 1);
});

test("samples: valid, boundary and invalid values per type", () => {
  const s = (f) => m.samples({ required: false, ...f });
  assert.deepEqual(s({ type: "string", required: true, notBlank: true, min: 3, max: 20, name: "customerName" }), {
    valid: ['"Sample customerName"', '"aaa" (min length)', '"a" × 20 (max length)'],
    invalid: [{ value: "missing / null", why: "required" }, { value: '"   "', why: "blank" }, { value: '"aa"', why: "shorter than 3" }, { value: '"a" × 21', why: "longer than 20" }],
  });
  assert.equal(s({ type: "string", email: true }).invalid[0].why, "email format");
  assert.equal(s({ type: "string", url: true }).valid[0], '"https://example.com/path"');
  assert.equal(s({ type: "string", uuid: true }).invalid[0].why, "uuid format");
  assert.match(s({ type: "string", pattern: "^x$" }).valid[0], /TODO/);
  assert.deepEqual(s({ type: "int", min: 1, max: 50 }), { valid: ["1", "50 (max)"], invalid: [{ value: "0", why: "below min 1" }, { value: "51", why: "above max 50" }, { value: "1.5", why: "not an integer" }, { value: '"abc"', why: "not a number" }] });
  assert.deepEqual(s({ type: "number", positive: true }).invalid[0], { value: "0", why: "not positive" });
  assert.deepEqual(s({ type: "number", positiveOrZero: true }).invalid[0], { value: "-0.01", why: "negative" });
  assert.deepEqual(s({ type: "number" }).valid, ["1"]);
  assert.deepEqual(s({ type: "boolean" }).valid, ["true", "false"]);
  assert.deepEqual(s({ type: "enum", values: ["A", "B"] }), { valid: ['"A"', '"B"'], invalid: [{ value: '"UNKNOWN"', why: "not in the enum" }] });
  assert.deepEqual(s({ type: "enum" }).valid, []);
  assert.equal(s({ type: "date", past: true }).invalid[0].why, "must be in the past");
  assert.equal(s({ type: "date", future: true }).valid[0], '"2027-01-15"');
  assert.equal(s({ type: "date" }).valid[0], '"2026-01-15"');
  assert.equal(s({ type: "uuid" }).invalid[0].why, "uuid format");
  assert.deepEqual(s({ type: "array", min: 1 }).invalid, [{ value: "[]", why: "fewer than 1 items" }]);
  assert.deepEqual(s({ type: "array" }).invalid, []);
  assert.deepEqual(s({ type: "object" }).valid, ["{ … }"]);
});

test("nextRoute and nextEntries: pages, route handlers, server actions, groups and slots", () => {
  assert.deepEqual(m.nextRoute("src/app/(shop)/orders/[id]/page.tsx"), { url: "/orders/[id]", kind: "page" });
  assert.deepEqual(m.nextRoute("app/page.tsx"), { url: "/", kind: "page" });
  assert.deepEqual(m.nextRoute("app/@modal/login/page.tsx"), { url: "/login", kind: "page" });
  assert.equal(m.nextRoute("app/orders/layout.tsx"), null);
  assert.deepEqual(m.nextEntries("app/api/orders/route.ts", "export async function GET() {}\nexport const POST = async () => {}").map((e) => `${e.kind} ${e.name} ${e.file}`), ["route GET /api/orders app/api/orders/route.ts:1", "route POST /api/orders app/api/orders/route.ts:2"]);
  assert.deepEqual(m.nextEntries("features/o/actions.ts", '"use server";\nexport async function createOrder() {}\nexport function cancelOrder() {}').map((e) => e.name), ["createOrder", "cancelOrder"]);
  assert.deepEqual(m.nextEntries("lib/x.ts", "export function x() {}"), []);
});

test("tokens and commonTokens", () => {
  assert.deepEqual(m.tokens("CreateOrderRequest cancel_orders the user"), ["create", "order", "request", "cancel"]);
  assert.deepEqual([...m.commonTokens([["a"], ["a"], ["a", "b"], ["c"]])], ["a"]);
  assert.deepEqual([...m.commonTokens([["a"], ["a"]])], []);
});

test("behaviours: kotlin, next, config, migration, other", () => {
  const kt = m.behaviours("C.kt", `@RestController
class C {
  @PreAuthorize("hasRole('ADMIN')")
  @DeleteMapping("/x")
  fun d() { throw OrderShippedException("x"); return ResponseEntity.status(HttpStatus.CONFLICT) }
  fun f() { http.authorizeHttpRequests { it.requestMatchers("/a").hasRole("OPS") } }
  @Value("\${app.limit}") val limit = 0
  @KafkaListener(topics = ["order.paid"]) fun on() { kafka.send("order.cancelled", x) }
  @Scheduled(cron = "0 0 * * * *") fun job() {}
}
data class XRequest(@field:NotBlank val name: String)`);
  assert.deepEqual(kt.map((b) => `${b.kind}:${b.name}`).sort(), [
    "auth:@PreAuthorize(\"hasRole('ADMIN')\")", 'auth:has…("OPS")', "config:app.limit", "endpoint:DELETE /x", "error:OrderShippedException", "event:consume order.paid", "event:publish order.cancelled", "field:XRequest.name (required)", "job:@Scheduled", "status:CONFLICT", "validation:name: @NotBlank",
  ].sort());
  const nx = m.behaviours("app/api/o/route.ts", `"use server";
export async function POST() { if (!session) return unauthorized(); if (user.role === "admin") {} throw new OrderError("x"); redirect("/login"); return Response.json({}, { status: 409 }) }
const s = z.object({ name: z.string().optional() });
const k = process.env.PAYMENT_URL;`);
  assert.deepEqual(nx.map((b) => `${b.kind}:${b.name}`).sort(), ['action:POST', 'auth:role === "admin"', "env:PAYMENT_URL", "error:OrderError", "field:s.name", "redirect:/login", "route:POST /api/o", "status:409", "status:unauthorized"].sort());
  assert.deepEqual(m.behaviours("src/main/resources/application-dev.yml", "app:\n  # c\n  limit: 5\n  flags:\n    beta: true\n").map((b) => b.name), ["app.limit", "app.flags.beta"]);
  assert.deepEqual(m.behaviours("src/main/resources/db/migration/V2__x.sql", "alter"), [{ kind: "migration", name: "V2__x.sql", line: 1 }]);
  assert.deepEqual(m.behaviours("README.md", "x"), []);
  assert.deepEqual(m.behaviours("a.kt", null), []);
});

test("analyze: plan mode on Kotlin with candidates and sample values; formatText", () => {
  const dir = fixture({ "build.gradle.kts": "", "src/main/kotlin/a/order/OrderController.kt": KT_CTRL, "src/main/kotlin/a/order/Order.kt": "@Entity\nclass Order", "src/test/kotlin/a/OrderTest.kt": "data class TestRequest(val x: Int)" });
  const r = m.analyze(dir, { ac: "AC1: Customer creates an order with quantity\nAC2: เลือกสินค้าได้เร็ว", mode: "plan" });
  assert.equal(r.stack, "kotlin");
  assert.equal(r.change, null);
  assert.deepEqual(r.counts, { endpoints: 3, models: 1, entities: 1 });
  assert.deepEqual(r.items[0].candidates.map((c) => c.name).slice(0, 2), ["CreateOrderRequest", "POST /api/orders"]);
  assert.deepEqual(r.items[1].candidates, []);
  assert.equal(r.models[0].fields[0].samples.valid[0], '"Sample customerName"');
  const text = m.formatText(r);
  assert.match(text, /## AC1/);
  assert.match(text, /form: free text/);
  assert.match(text, /vague: เร็ว/);
  assert.match(text, /code candidates: none by name/);
  assert.match(text, /customerName: string, required, max 100, min 3/);
  assert.match(text, /note: string · valid "Sample note" · invalid -/);
  assert.match(m.formatText(m.analyze(dir, { mode: "plan" })), /No AC given/);
});

test("analyze: changes vs AC on Next (branch), Kotlin (wip-only), both (needs choice), not a repo", () => {
  const dir = fixture({ "package.json": "{}", "next.config.mjs": "", "app/orders/page.tsx": "export default function P(){}", "lib/a.ts": "x" });
  gitInit(dir);
  g(dir, "checkout", "-qb", "feat");
  fs.mkdirSync(path.join(dir, "app/api/orders/[id]"), { recursive: true });
  fs.writeFileSync(path.join(dir, "app/api/orders/[id]/route.ts"), "export async function DELETE() { if (!s) return Response.json({}, { status: 403 }) }\n");
  fs.writeFileSync(path.join(dir, "app/orders/page.tsx"), "export default function P(){ redirect('/login') }\n");
  fs.writeFileSync(path.join(dir, "app/orders/page.test.tsx"), "x");
  fs.rmSync(path.join(dir, "lib/a.ts"));
  g(dir, "add", "-A");
  g(dir, "commit", "-qm", "feat");
  const ac = "AC1: Customer can delete an order\n  Given a customer\n  When they delete\n  Then 204\nAC2: Admin exports a report";
  const r = m.analyze(dir, { ac });
  assert.equal(r.stack, "next");
  assert.equal(r.change.files, 2);
  assert.deepEqual(r.change.added.map((b) => `${b.kind}:${b.name}:${b.mentionedBy.join(",")}`), ["route:DELETE /api/orders/[id]:AC1", "status:403:", "redirect:/login:"]);
  assert.equal(r.change.uncovered, 2);
  assert.deepEqual(r.change.untouched, ["AC2"]);
  const text = m.formatText(r);
  assert.match(text, /✅ AC1 · route: DELETE/);
  assert.match(text, /❓ no AC · redirect: \/login/);
  assert.match(text, /AC with no matching change by name: AC2/);
  fs.writeFileSync(path.join(dir, "app/orders/page.tsx"), "changed\n");
  const both = m.analyze(dir, { ac });
  assert.equal(both.change.needsChoice, true);
  assert.match(m.formatText(both), /both committed and uncommitted changes: pass --mode wip\|branch\|wip-only/);
  assert.equal(m.analyze(dir, { ac, mode: "wip" }).change.files, 2);
  assert.equal(m.analyze(dir, { ac, mode: "wip-only" }).change.files, 1);
  g(dir, "checkout", "-q", "--", ".");
  g(dir, "checkout", "-q", "main");
  assert.equal(m.analyze(dir, { ac }).change.label, "no changes against the base");
  assert.match(m.analyze(fixture({ "a.kt": "" }), { ac }).change.label, /Not a git repository/);
  const kt = fixture({ "pom.xml": "", "src/main/kotlin/C.kt": "@RestController\nclass C" });
  gitInit(kt);
  fs.writeFileSync(path.join(kt, "src/main/kotlin/C.kt"), '@RestController\nclass C {\n @PostMapping("/pay")\n fun pay() {}\n}\n');
  const rk = m.analyze(kt, { ac: "AC1: pay the bill" });
  assert.match(rk.change.label, /uncommitted only/);
  assert.deepEqual(rk.change.added.map((b) => b.name), ["POST /pay"]);
  assert.doesNotMatch(m.formatText(rk), /AC with no matching change/);
});

test("main: usage, errors, stdin, file, json, CLI", () => {
  let o = sink();
  assert.equal(m.main([], o), 2);
  assert.match(o.text, /Usage/);
  o = sink();
  assert.equal(m.main([path.join(os.tmpdir(), "nope-acplan")], o), 2);
  assert.match(o.text, /Not a directory/);
  const dir = fixture({ "build.gradle.kts": "", "ac.txt": "AC1: create an order" });
  o = sink();
  assert.equal(m.main([dir, "--ac", path.join(dir, "missing.txt")], o), 2);
  assert.match(o.text, /AC file not found/);
  o = sink();
  assert.equal(m.main([dir, "--ac", "-", "--mode", "plan"], o, () => "AC7: delete a user"), 0);
  assert.match(o.text, /## AC7/);
  o = sink();
  assert.equal(m.main([dir, "--ac", path.join(dir, "ac.txt"), "--json", "--max", "2", "--base", "main", "--commit", "x"], o), 0);
  assert.equal(JSON.parse(o.text).items[0].id, "AC1");
  assert.equal(m.main([dir, "--max", "x", "--mode", "plan"], sink()), 0);
  assert.match(execFileSync("node", [SCRIPT, dir, "--mode", "plan"], { encoding: "utf8" }), /AC plan scan/);
});

test("git-range.mjs is identical to the change-review copy", () => {
  assert.equal(fs.readFileSync(path.join(SKILLS, "nocode-ac-plan/scripts/git-range.mjs"), "utf8"), fs.readFileSync(path.join(SKILLS, "nocode-kt-change-review/scripts/git-range.mjs"), "utf8"));
});
