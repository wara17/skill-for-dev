// Tests for kiritor/skills/nocode-kt-ia/scripts/ia-scan.mjs
// Run: node --test tests/kiritor/ia-scan.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(here, "../../kiritor/skills/nocode-kt-ia/scripts/ia-scan.mjs");
const m = await import(SCRIPT);

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ia-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}
const sink = () => {
  let s = "";
  return { write: (t) => (s += t), get text() { return s; } };
};

const K = "src/main/kotlin/com/acme/shop";
const T = "src/test/kotlin/com/acme/shop";
const PROJECT = {
  "build.gradle.kts": 'plugins { kotlin("jvm") }\n',
  "settings.gradle.kts": 'rootProject.name = "shop"\n',
  [`${K}/order/web/OrderController.kt`]: `package com.acme.shop.order.web

import org.springframework.web.bind.annotation.*

/** Orders API. OrderRepository is not used here. */
@RestController
@RequestMapping("/api/orders")
class OrderController(private val orderService: OrderService) {
    @GetMapping("/{id}")
    fun get(@PathVariable id: Long): OrderResponse = orderService.find(id)

    @PostMapping(consumes = ["application/json"])
    fun create(@RequestBody req: CreateOrderRequest) = orderService.create(req)

    @RequestMapping(value = ["/{id}/cancel"], method = [RequestMethod.POST])
    fun cancel(@PathVariable id: Long) = orderService.cancel(id)
}
`,
  [`${K}/order/web/OrderGraphql.kt`]: `package com.acme.shop.order.web

@Controller
class OrderGraphql(private val orderService: OrderService) {
    @QueryMapping
    fun order(id: Long) = orderService.find(id)

    @MutationMapping("cancelOrder")
    fun cancel(id: Long) = orderService.cancel(id)
}
`,
  [`${K}/order/dto/OrderDtos.kt`]: `package com.acme.shop.order.dto

data class CreateOrderRequest(val sku: String)
data class OrderResponse(val id: Long, val status: OrderStatus)
`,
  [`${K}/order/service/OrderService.kt`]: `package com.acme.shop.order.service

import org.springframework.beans.factory.annotation.Value

@Service
class OrderService(
    private val repo: OrderRepository,
    private val payment: PaymentClient,
    @Value("\${shop.order.max-items:10}") private val maxItems: Int,
) {
    @Transactional
    fun cancel(id: Long) { repo.save(repo.findById(id).copy(status = OrderStatus.CANCELLED)); payment.refund(id) }
    @Cacheable("orders")
    fun find(id: Long): OrderResponse = TODO()
    fun create(req: CreateOrderRequest): OrderResponse = TODO()
}
`,
  [`${K}/order/domain/OrderEntity.kt`]: `package com.acme.shop.order.domain

@Entity
@Table(name = "orders")
data class OrderEntity(@Id val id: Long, val status: OrderStatus)

enum class OrderStatus { NEW, CANCELLED }
`,
  [`${K}/order/domain/OrderItem.kt`]: `package com.acme.shop.order.domain

@Entity
class OrderItem(@Id val id: Long)
`,
  [`${K}/order/repository/OrderRepository.kt`]: `package com.acme.shop.order.repository

interface OrderRepository : JpaRepository<OrderEntity, Long> {
    @Query(value = "select * from orders where status = 'NEW'", nativeQuery = true)
    fun findNew(): List<OrderEntity>
}
`,
  [`${K}/payment/PaymentClient.kt`]: `package com.acme.shop.payment

@FeignClient(name = "payment")
interface PaymentClient {
    fun refund(id: Long)
}
`,
  [`${K}/order/messaging/OrderEvents.kt`]: `package com.acme.shop.order.messaging

@Component
class OrderEvents(private val kafka: KafkaTemplate<String, String>, private val orderService: OrderService) {
    @KafkaListener(topics = ["order-created"])
    fun onCreated(msg: String) = orderService.find(1)
    fun publish() = kafka.send("order-cancelled", "x")
}
`,
  [`${K}/order/job/CleanupJob.kt`]: `package com.acme.shop.order.job

@Component
class CleanupJob(private val repo: OrderRepository) {
    @Scheduled(cron = "0 0 * * * *")
    fun run() = repo.findNew()
}
`,
  [`${K}/config/OrderProps.kt`]: `package com.acme.shop.config

@ConfigurationProperties(prefix = "shop.order")
data class OrderProps(val maxItems: Int)

@Configuration
@EnableWebSecurity
class SecurityConfig { fun chain(): SecurityFilterChain = TODO() }
`,
  [`${K}/web/WebConfig.kt`]: `package com.acme.shop.web

class Helper { val client = WebClient.create(); val r = RestTemplate(); val c = RestClient.create() }
`,
  [`${K}/order/OrderApi.kt`]: `package com.acme.shop.order

@HttpExchange("/remote")
interface OrderApi
`,
  "src/main/resources/application.yml": `# config
shop:
  order:
    max-items: 10
    topic: order-created
  list:
    - a
spring:
  datasource:
    password: secret-value
`,
  "src/main/resources/application-prod.properties": "shop.order.max-items=20\n! comment\n",
  "src/main/resources/db/migration/V1__orders.sql": "create table orders (id bigint primary key, status varchar(20));\n",
  "src/main/resources/db/migration/V2__items.sql": "create table order_item (id bigint primary key);\n",
  "src/main/resources/graphql/schema.graphqls": "type Query { order(id: ID!): Order }\n",
  [`${T}/OrderServiceTest.kt`]: `package com.acme.shop

class OrderServiceTest {
    @Test fun cancels() { val s: OrderService = mockk(); s.cancel(1) }
}
`,
  [`${T}/OrderControllerIT.kt`]: `package com.acme.shop

class OrderControllerIT { fun call() = get("/api/orders/1") }
`,
  "build/generated/Ignored.kt": "class OrderService\n",
  "README.md": "OrderService docs\n",
};

let root;
let index;
test("setup fixture", () => {
  root = fixture(PROJECT);
  index = m.indexProject(root);
  assert.ok(index.files.length > 10);
});

test("walk skips build dirs and non-source files", () => {
  const files = m.walk(root);
  assert.ok(!files.some((f) => f.startsWith("build/")));
  assert.ok(!files.includes("README.md"));
  assert.ok(files.includes("build.gradle.kts"));
  assert.deepEqual(m.walk(path.join(root, "missing")), []);
});

test("stripComments removes comments, keeps strings and lines", () => {
  const s = m.stripComments('a // x\n/* b\nc */ "d // e \\" f" g');
  assert.equal(s, 'a \n\n "d // e \\" f" g');
});

test("moduleOf, isTest, joinPath, snake, classifyFile", () => {
  assert.equal(m.moduleOf("order/src/main/kotlin/A.kt"), "order");
  assert.equal(m.moduleOf("src/main/kotlin/A.kt"), ".");
  assert.equal(m.moduleOf("lib/x.sql"), "lib");
  assert.equal(m.moduleOf("x.sql"), ".");
  assert.ok(m.isTest("src/test/kotlin/A.kt"));
  assert.ok(m.isTest("src/integrationTest/kotlin/A.kt"));
  assert.ok(m.isTest("src/main/kotlin/FooTest.kt"));
  assert.ok(!m.isTest("src/main/kotlin/Foo.kt"));
  assert.equal(m.joinPath("/api/", "/x/"), "/api/x");
  assert.equal(m.joinPath("", ""), "/");
  assert.equal(m.snake("OrderItem"), "order_item");
  assert.equal(m.classifyFile("src/main/resources/db/changelog/a.xml"), "migration");
  assert.equal(m.classifyFile("src/main/avro/e.avsc"), "schema");
  assert.equal(m.classifyFile("pom.xml"), "build");
  assert.equal(m.classifyFile("src/main/resources/bootstrap.yml"), "config");
  assert.equal(m.classifyFile("src/main/resources/data.json"), "resource");
  assert.equal(m.classifyFile("src/test/resources/application.yml"), "test");
});

test("parseCode: controller endpoints with class prefix, consumes ignored, RequestMethod", () => {
  const f = index.files.find((x) => x.rel.endsWith("OrderController.kt"));
  assert.equal(f.layer, "controller");
  assert.equal(f.pkg, "com.acme.shop.order.web");
  assert.deepEqual(f.types.map((t) => t.name), ["OrderController"]);
  assert.deepEqual(
    f.endpoints.map((e) => `${e.method} ${e.path}`),
    ["GET /api/orders/{id}", "POST /api/orders", "POST /api/orders/{id}/cancel"],
  );
});

test("parseCode: graphql mappings, entities, topics, jobs, clients, config", () => {
  const by = (s) => index.files.find((x) => x.rel.endsWith(s));
  assert.deepEqual(by("OrderGraphql.kt").endpoints.map((e) => `${e.method} ${e.path}`), ["GRAPHQL QUERY order", "GRAPHQL MUTATION cancelOrder"]);
  assert.equal(by("OrderGraphql.kt").layer, "controller");
  const ent = by("OrderEntity.kt");
  assert.deepEqual(ent.tables, ["orders"]);
  assert.equal(ent.types.find((t) => t.name === "OrderStatus").kind, "enum");
  assert.equal(ent.layer, "entity");
  assert.deepEqual(by("OrderItem.kt").tables, ["(default) OrderItem"]);
  const ev = by("OrderEvents.kt");
  assert.equal(ev.layer, "messaging");
  assert.deepEqual(ev.topics, ["order-created", "order-cancelled"]);
  assert.equal(by("CleanupJob.kt").layer, "job");
  assert.equal(by("CleanupJob.kt").jobs.length, 1);
  assert.equal(by("OrderRepository.kt").layer, "repository");
  assert.deepEqual(by("PaymentClient.kt").clients, ["Feign payment"]);
  assert.equal(by("PaymentClient.kt").layer, "client");
  assert.deepEqual(by("WebConfig.kt").clients, ["WebClient", "RestTemplate", "RestClient"]);
  assert.deepEqual(by("OrderApi.kt").clients, ["HttpExchange"]);
  const svc = by("OrderService.kt");
  assert.equal(svc.layer, "service");
  assert.ok(svc.transactional && svc.cache);
  assert.deepEqual(svc.configKeys, ["shop.order.max-items"]);
  const props = by("OrderProps.kt");
  assert.ok(props.configKeys.includes("shop.order.*"));
  assert.ok(props.security);
  assert.equal(by("OrderDtos.kt").layer, "dto");
  assert.equal(by("OrderServiceTest.kt").layer, "test");
});

test("parseCode: path fallback and other", () => {
  assert.equal(m.parseCode("src/main/kotlin/x/domain/A.kt", "class A").layer, "domain");
  assert.equal(m.parseCode("src/main/kotlin/x/A.kt", "class A").layer, "other");
  assert.equal(m.parseCode("src/main/kotlin/x/service/A.kt", "@Component class A").layer, "service");
  assert.equal(m.parseCode("A.kt", "@Table(\"t\") class A").tables[0], "t");
  assert.equal(m.parseCode("A.kt", "@RabbitListener class A").layer, "messaging");
});

test("yamlKeys and propertiesKeys give keys only", () => {
  const y = m.yamlKeys("a:\n  b: 1\n  c:\n    d: x\n# no\n- item\ne: 2\n");
  assert.deepEqual(y.map((k) => k.key), ["a", "a.b", "a.c", "a.c.d", "e"]);
  assert.deepEqual(m.propertiesKeys("x.y=1\n# c\nz: 2\n").map((k) => k.key), ["x.y", "z"]);
});

test("seedKind", () => {
  assert.deepEqual(m.seedKind("OrderService"), { kind: "type", value: "OrderService" });
  assert.deepEqual(m.seedKind("OrderService#cancel"), { kind: "member", value: "OrderService#cancel" });
  assert.deepEqual(m.seedKind("/api/orders"), { kind: "endpoint", value: "/api/orders" });
  assert.deepEqual(m.seedKind("table:orders"), { kind: "table", value: "orders" });
  assert.deepEqual(m.seedKind("status"), { kind: "text", value: "status" });
});

test("trace a type: depth 0, 1, 2 and summary", () => {
  const r = m.trace(index, ["OrderRepository"], { depth: 2 });
  const d = Object.fromEntries(r.hits.map((h) => [path.basename(h.file.rel), h.depth]));
  assert.equal(d["OrderRepository.kt"], 0);
  assert.equal(d["OrderService.kt"], 1);
  assert.equal(d["CleanupJob.kt"], 1);
  assert.equal(d["OrderController.kt"], 2, "reaches controller through OrderService");
  assert.equal(d["OrderServiceTest.kt"], 2);
  assert.ok(!("OrderController.kt" in d && d["OrderController.kt"] === 1), "comment mention does not count");
  const s = r.summary;
  assert.ok(s.endpoints.some((e) => e.path === "/api/orders/{id}/cancel"));
  assert.ok(s.jobs.length === 1);
  assert.ok(s.flags.transactional.length >= 1);
  assert.ok(s.tests.length >= 1);
  assert.ok(s.untested.some((u) => u.startsWith("OrderRepository")));
  assert.ok(!s.untested.some((u) => u.startsWith("OrderService ")));
});

test("trace depth 1 stops at direct users", () => {
  const r = m.trace(index, ["OrderRepository"], { depth: 1 });
  assert.ok(!r.hits.some((h) => h.file.rel.endsWith("OrderController.kt")));
  assert.equal(m.sizeOf(r.summary), "S");
});

test("trace a member, endpoint, table, config, topic, text", () => {
  const member = m.trace(index, ["OrderService#cancel"], { depth: 1 });
  const mf = member.hits.map((h) => path.basename(h.file.rel));
  assert.ok(mf.includes("OrderController.kt") && mf.includes("OrderGraphql.kt") && mf.includes("OrderServiceTest.kt"));
  assert.ok(!mf.includes("OrderEvents.kt"), "OrderEvents uses OrderService but not cancel");

  const ep = m.resolveSeed(index, "/api/orders");
  assert.deepEqual(ep.declared.map((f) => path.basename(f.rel)), ["OrderController.kt"]);
  assert.ok(ep.direct.some((x) => x.file.rel.endsWith("OrderControllerIT.kt")));
  assert.match(m.resolveSeed(index, "/nope").note, /no controller/);

  const tb = m.resolveSeed(index, "table:orders");
  assert.deepEqual(tb.declared.map((f) => path.basename(f.rel)), ["OrderEntity.kt"]);
  assert.deepEqual(tb.follow, ["OrderEntity"], "follows the entity, not the enum in the same file");
  assert.ok(tb.direct.some((x) => x.file.rel.endsWith("V1__orders.sql")));
  assert.ok(tb.direct.some((x) => x.file.rel.endsWith("OrderRepository.kt")));
  assert.deepEqual(m.resolveSeed(index, "table:order_item").declared.map((f) => path.basename(f.rel)), ["OrderItem.kt"]);
  assert.match(m.resolveSeed(index, "table:nope").note, /no @Table/);

  const cf = m.resolveSeed(index, "config:shop.order.max-items");
  assert.deepEqual(cf.declared.map((f) => path.basename(f.rel)).sort(), ["application-prod.properties", "application.yml"]);
  assert.ok(cf.direct.some((x) => x.file.rel.endsWith("OrderService.kt")));
  assert.ok(cf.direct.some((x) => x.file.rel.endsWith("OrderProps.kt")));
  assert.match(m.resolveSeed(index, "config:nope.key").note, /not found/);

  const tp = m.resolveSeed(index, "topic:order-created");
  assert.ok(tp.declared.some((f) => f.rel.endsWith("OrderEvents.kt")));
  assert.ok(tp.direct.some((x) => x.file.rel.endsWith("application.yml")));
  assert.match(m.resolveSeed(index, "topic:nope").note, /not found/);

  assert.ok(m.resolveSeed(index, "text:CANCELLED").direct.length >= 2);
  assert.match(m.resolveSeed(index, "text:zzz").note, /not found/);
  assert.match(m.resolveSeed(index, "Missing").note, /not declared/);
  assert.match(m.resolveSeed(index, "Missing#x").note, /not declared/);
});

test("member seed finds implementations", () => {
  const dir = fixture({
    "src/main/kotlin/Port.kt": "interface Port { fun go() }\n",
    "src/main/kotlin/Impl.kt": "class Impl(private val x: Int) : Port { override fun go() {} }\n",
    "src/main/kotlin/User.kt": "class User(private val p: Port) { fun run() = p.go() }\n",
  });
  const r = m.resolveSeed(m.indexProject(dir), "Port#go");
  assert.ok(r.direct.some((d) => d.why.startsWith("implements")));
  assert.ok(!r.direct.some((d) => d.file.rel.endsWith("User.kt") && d.why.startsWith("implements")));
});

test("supertypes reads Kotlin and Java headers", () => {
  assert.deepEqual(m.supertypes("class A(val x: Int, val y: List<B>) : Base(x), Port<T> {"), ["Base", "Port"]);
  assert.deepEqual(m.supertypes("class A private constructor(x: Int) : a.b.Port"), ["Port"]);
  assert.deepEqual(m.supertypes("class A(private val p: Port) { }"), []);
  assert.deepEqual(m.supertypes("public class A extends Base implements Port<X>, Other {"), ["Base", "Port", "Other"]);
});

test("maxFiles truncates", () => {
  const r = m.trace(index, ["OrderStatus"], { depth: 3, maxFiles: 3 });
  assert.equal(r.hits.length, 3);
  assert.ok(r.truncated);
  assert.match(m.formatText(index, r, { depth: 3 }), /incomplete/);
});

test("sizeOf buckets", () => {
  assert.equal(m.sizeOf({ mainFiles: 3, modules: ["."] }), "S");
  assert.equal(m.sizeOf({ mainFiles: 12, modules: ["a", "b"] }), "M");
  assert.equal(m.sizeOf({ mainFiles: 30, modules: ["a"] }), "L");
});

test("formatText and formatIndex never print config values", () => {
  const r = m.trace(index, ["config:spring.datasource.password", "OrderService"], { depth: 2 });
  const t = m.formatText(index, r, { depth: 2 });
  assert.match(t, /## Seeds/);
  assert.match(t, /\[controller\]/);
  assert.match(m.formatText(index, m.trace(index, ["OrderStatus", "OrderEntity", "table:orders"], { depth: 2 }), { depth: 2 }), /\+\d+ more/);
  assert.match(t, /Endpoints in hit files/);
  assert.ok(!t.includes("secret-value"));
  const empty = m.formatText(index, m.trace(index, ["text:zzz"], {}), { depth: 2 });
  assert.match(empty, /- none/);
  const ix = m.formatIndex(index);
  assert.match(ix, /GET \/api\/orders\/\{id\}/);
  assert.match(ix, /OrderEntity → orders/);
  assert.match(ix, /order-created/);
  assert.match(ix, /Feign payment/);
  assert.ok(!ix.includes("secret-value"));
  const bare = m.formatIndex(m.indexProject(fixture({ "src/main/kotlin/A.kt": "class A" })));
  assert.match(bare, /Build files: none found/);
});

test("parseArgs defaults and bad numbers", () => {
  const a = m.parseArgs(["/p", "--seed", "A", "--seed=B", "C", "--depth", "x", "--max-files", "0"]);
  assert.deepEqual(a.seeds, ["A", "B", "C"]);
  assert.equal(a.depth, 2);
  assert.equal(a.maxFiles, 300);
  const b = m.parseArgs(["/p", "--index", "--json", "--depth", "3", "--max-files", "9"]);
  assert.ok(b.index && b.json);
  assert.equal(b.depth, 3);
  assert.equal(b.maxFiles, 9);
});

test("main: usage, bad dir, text, json, index", () => {
  let o = sink();
  assert.equal(m.main([], o), 2);
  assert.match(o.text, /Usage/);
  o = sink();
  assert.equal(m.main(["/definitely/not/here", "--seed", "A"], o), 2);
  assert.match(o.text, /Not a directory/);
  o = sink();
  assert.equal(m.main([root, "--seed", "OrderRepository"], o), 0);
  assert.match(o.text, /# Impact scan/);
  o = sink();
  assert.equal(m.main([root, "--seed", "OrderRepository", "--json"], o), 0);
  const j = JSON.parse(o.text);
  assert.equal(j.seeds[0].kind, "type");
  assert.ok(j.hits.length > 3);
  assert.ok(["S", "M", "L"].includes(j.size));
  o = sink();
  assert.equal(m.main([root, "--index"], o), 0);
  assert.match(o.text, /# Project index/);
  o = sink();
  assert.equal(m.main([root, "--index", "--json"], o), 0);
  assert.ok(JSON.parse(o.text).endpoints.length >= 3);
});

test("CLI runs as a script", () => {
  const out = execFileSync(process.execPath, [SCRIPT, root, "--seed", "table:orders"], { encoding: "utf8" });
  assert.match(out, /table:orders \[table\]/);
});

test("unreadable and huge files are skipped", () => {
  const dir = fixture({ "src/main/kotlin/A.kt": "class A", "src/main/resources/big.json": "x".repeat(1_000_001) });
  const ix = m.indexProject(dir);
  assert.ok(!ix.files.some((f) => f.rel.endsWith("big.json")));
});
