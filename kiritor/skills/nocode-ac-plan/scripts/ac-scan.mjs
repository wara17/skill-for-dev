#!/usr/bin/env node
// Read-only helper for nocode-ac-plan (Kotlin + Spring Boot and Next.js).
// Usage: node ac-scan.mjs <repo> [--ac <file>|-] [--mode auto|plan|branch|wip|wip-only|commit] [--base <ref>]
//                         [--commit <sha|a..b>] [--json] [--max <n>]
// Prints: the stack; the AC split into items (Given/When/Then when present, vague words, numbers, missing-case
// checks by topic); code candidates per AC (endpoints, routes, Server Actions, request models, entities); request
// models with fields, constraints and sample values (valid, boundary, invalid); and, when there are code changes,
// the behaviours the change adds (endpoints, routes, fields, validation, errors, auth checks, config/env keys,
// events) with a hint whether any AC mentions them, plus the AC items nothing in the change seems to touch.
// --ac - reads the AC from stdin. Never edits anything; never prints config or env values.
// Also importable: parseAC, checksFor, detectStack, ktModels, zodModels, samples, indexCode, behaviours, analyze,
// formatText, main.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveRange, changedFiles, readAt } from "./git-range.mjs";

const IGNORE = new Set(["node_modules", ".git", "build", "out", "target", ".gradle", ".idea", ".next", "dist", "coverage", ".turbo", "bin", ".kotlin"]);
const uniq = (a) => [...new Set(a)];

export function walk(root) {
  const out = [];
  const rec = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) rec(full);
      else out.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  rec(root);
  return out.sort();
}

// ---------- AC parsing ----------

export const VAGUE = ["fast", "quick", "quickly", "soon", "user-friendly", "easy", "simple", "appropriate", "properly", "correctly", "normal", "usual", "some", "etc", "and/or", "as needed", "if possible", "flexible", "intuitive", "nice", "large", "small", "many", "few", "เร็ว", "ทันที", "สวย", "เหมาะสม", "ถูกต้อง", "ปกติ", "บางกรณี", "ประมาณ", "เป็นต้น", "ฯลฯ", "ง่าย", "สะดวก", "หลาย", "บ้าง", "ตามความเหมาะสม", "และ/หรือ"];

// Topic → cases an AC on that topic usually forgets.
export const CHECKS = [
  { id: "create", re: /\b(create|add|register|submit|save|insert)\b|สร้าง|เพิ่ม|บันทึก|สมัคร/i, cases: ["required fields missing", "invalid format", "duplicate (same business key)", "max length / limits", "who may create (auth)"] },
  { id: "update", re: /\b(update|edit|change|modify)\b|แก้ไข|เปลี่ยน|อัปเดต/i, cases: ["record not found", "no permission on someone else's record", "concurrent edit (last write wins or conflict)", "partial update rules"] },
  { id: "delete", re: /\b(delete|remove|cancel|deactivate)\b|ลบ|ยกเลิก|ปิดใช้/i, cases: ["record not found / already deleted", "no permission", "soft or hard delete", "related data (cascade or block)", "confirm step in UI"] },
  { id: "list", re: /\b(list|search|filter|sort|page|paging|table|report)\b|ค้นหา|รายการ|ตาราง|กรอง|เรียง|รายงาน/i, cases: ["empty result", "paging (first/last page, page size limit)", "sort order and ties", "filter combinations", "large result / performance"] },
  { id: "money", re: /\b(amount|price|pay|payment|fee|discount|total|refund|balance)\b|ราคา|ชำระ|จ่าย|เงิน|ส่วนลด|ยอด|คืนเงิน/i, cases: ["zero and negative amounts", "rounding and decimals", "currency", "limits (min/max)", "idempotency (no double charge)"] },
  { id: "date", re: /\b(date|time|day|month|expire|expiry|schedule|deadline)\b|วันที่|เวลา|หมดอายุ|กำหนด/i, cases: ["timezone", "boundary (start/end of day, month end, leap day)", "past vs future", "format"] },
  { id: "auth", re: /\b(logged in|signed in|login|logout|role|permission|admin|access|authori[sz]|authenticat)\w*|สิทธิ์|ล็อกอิน|เข้าสู่ระบบ|ผู้ดูแล/i, cases: ["not logged in (401 / redirect)", "logged in without the role (403)", "session expired", "acting on another user's data"] },
  { id: "file", re: /\b(upload|download|file|import|export|csv|excel|pdf|image)\b|อัปโหลด|ดาวน์โหลด|ไฟล์|นำเข้า|ส่งออก/i, cases: ["file type not allowed", "size limit", "empty file", "malformed rows", "large file"] },
  { id: "notify", re: /\b(email|sms|notify|notification|send|message|alert)\b|อีเมล|แจ้งเตือน|ส่งข้อความ/i, cases: ["recipient missing or invalid", "send fails (retry?)", "no duplicates on retry", "template and language"] },
  { id: "external", re: /\b(api|third[- ]party|integration|external|partner|gateway|callback|webhook)\b|ระบบภายนอก|เชื่อมต่อ/i, cases: ["timeout", "4xx / 5xx from the other system", "retry and idempotency", "what the user sees while it is down"] },
  { id: "status", re: /\b(status|state|approve|reject|workflow|pending|complete)\b|สถานะ|อนุมัติ|ปฏิเสธ/i, cases: ["allowed transitions only", "invalid transition (for example approve twice)", "who may change the status", "history / audit"] },
  { id: "input", re: /\b(input|field|form|enter|type|text|email address|phone)\b|กรอก|ฟอร์ม|ช่อง/i, cases: ["empty", "whitespace only", "too long", "special characters / emoji", "format (email, phone)"] },
];

// Splits pasted AC into items: "AC1:", "AC-2", "1.", "1)", "-", "*", "Scenario:" start a new item.
export function parseAC(text) {
  const items = [];
  let cur = null;
  const start = /^\s*(?:(?:AC|ac)[\s-]*(\d+)\s*[:.)-]?|(\d+)\s*[.)]|[-*•]|Scenario\s*:)\s*(.*)$/;
  for (const raw of String(text || "").split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const m = start.exec(raw);
    const continuation = /^\s*(given|when|then|and|but)\b/i.test(raw) && cur;
    if (m && !continuation) {
      cur = { id: m[1] ? `AC${m[1]}` : m[2] ? `AC${m[2]}` : `AC${items.length + 1}`, lines: [m[3]] };
      items.push(cur);
    } else if (cur) cur.lines.push(raw.trim());
    else {
      cur = { id: `AC${items.length + 1}`, lines: [raw.trim()] };
      items.push(cur);
    }
  }
  const seen = new Set();
  return items.map((it, i) => {
    let id = it.id;
    if (seen.has(id)) id = `AC${i + 1}`;
    seen.add(id);
    const text2 = it.lines.filter(Boolean).join("\n");
    const pick = (k) => it.lines.filter((l) => new RegExp(`^${k}\\b`, "i").test(l)).map((l) => l.replace(new RegExp(`^${k}\\s*`, "i"), ""));
    const given = pick("given");
    const when = pick("when");
    const then = pick("then").concat(pick("and").filter(() => pick("then").length));
    const gwt = given.length || when.length || pick("then").length ? { given, when, then } : null;
    const lower = text2.toLowerCase();
    const vague = VAGUE.filter((w) => (/^[a-z/ -]+$/.test(w) ? new RegExp(`(^|[^a-z])${w.replace("/", "\\/")}([^a-z]|$)`).test(lower) : lower.includes(w)));
    return { id, text: text2, gwt, missingThen: !!gwt && !pick("then").length, vague, numbers: uniq(text2.match(/\d+(?:[.,]\d+)?\s*(?:%|ms|s|sec|seconds?|min|minutes?|hours?|days?|chars?|characters?|items?|rows?|MB|KB|บาท|วินาที|นาที|ชั่วโมง|วัน|ตัวอักษร|รายการ|ครั้ง)?/g) || []).map((s) => s.trim()), checks: checksFor(text2) };
  });
}

export function checksFor(text) {
  return CHECKS.filter((c) => c.re.test(text)).map((c) => ({ topic: c.id, cases: c.cases }));
}

// ---------- code index ----------

export function detectStack(rels) {
  const kt = rels.some((r) => /(^|\/)(build\.gradle(\.kts)?|pom\.xml)$/.test(r));
  const next = rels.some((r) => /(^|\/)package\.json$/.test(r)) && rels.some((r) => /(^|\/)next\.config\.\w+$|(^|\/)(src\/)?app\/.*(page|route|layout)\.(t|j)sx?$/.test(r));
  return kt && next ? "both" : kt ? "kotlin" : next ? "next" : "unknown";
}

function balanced(text, open) {
  const pairs = { "(": ")", "{": "}", "[": "]" };
  const close = pairs[text[open]];
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === text[open]) depth++;
    else if (text[i] === close && --depth === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}

function splitTop(s) {
  const out = [];
  let depth = 0;
  let cur = "";
  let str = null;
  for (const ch of s) {
    if (str) {
      cur += ch;
      if (ch === str) str = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") str = ch;
    else if ("([{<".includes(ch)) depth++;
    else if (")]}>".includes(ch)) depth--;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

const num = (s) => (s === undefined ? undefined : Number(s));

// Kotlin request/response classes: constructor params with Bean Validation annotations.
export function ktModels(rel, text) {
  const out = [];
  for (const m of text.matchAll(/\b(?:data\s+)?class\s+(\w+)\s*\(/g)) {
    const name = m[1];
    const body = balanced(text, m.index + m[0].length - 1);
    if (!/(Request|Command|Dto|DTO|Form|Input|Payload|Body)$/.test(name) && !/@(field:)?(NotNull|NotBlank|NotEmpty|Size|Email|Min|Max|Pattern|Positive)/.test(body)) continue;
    const fields = [];
    for (const p of splitTop(body)) {
      const f = /(?:va[lr])\s+(\w+)\s*:\s*([\w.<>, ]+?)(\?)?\s*(?:=\s*(.+))?$/s.exec(p.replace(/\s+/g, " "));
      if (!f) continue;
      const a = (re) => re.exec(p);
      const size = a(/@(?:field:)?(?:Size|Length)\s*\(([^)]*)\)/);
      const c = {
        required: !f[3] && !f[4],
        notBlank: /@(field:)?(NotBlank|NotEmpty)\b/.test(p),
        min: num((a(/@(?:field:)?(?:Min|DecimalMin)\s*\(\s*(?:value\s*=\s*)?"?(-?[\d.]+)/) || [])[1]) ?? num((size && /min\s*=\s*(\d+)/.exec(size[1]) || [])[1]),
        max: num((a(/@(?:field:)?(?:Max|DecimalMax)\s*\(\s*(?:value\s*=\s*)?"?(-?[\d.]+)/) || [])[1]) ?? num((size && /max\s*=\s*(\d+)/.exec(size[1]) || [])[1]),
        email: /@(field:)?Email\b/.test(p),
        positive: /@(field:)?Positive\b/.test(p),
        positiveOrZero: /@(field:)?PositiveOrZero\b/.test(p),
        pattern: (a(/@(?:field:)?Pattern\s*\(\s*(?:regexp\s*=\s*)?"([^"]*)"/) || [])[1] || "",
        past: /@(field:)?Past(OrPresent)?\b/.test(p),
        future: /@(field:)?Future(OrPresent)?\b/.test(p),
      };
      const t = f[2].trim();
      const type = /^(String|Char)/.test(t) ? "string" : /^(Int|Long|Short|Byte|BigInteger)\b/.test(t) ? "int" : /^(Double|Float|BigDecimal)\b/.test(t) ? "number" : /^Boolean/.test(t) ? "boolean" : /^(LocalDate|LocalDateTime|Instant|OffsetDateTime|ZonedDateTime|Date)\b/.test(t) ? "date" : /^UUID/.test(t) ? "uuid" : /^(List|Set|Collection|Array)/.test(t) ? "array" : "object";
      fields.push({ name: f[1], type, kotlinType: t + (f[3] || ""), ...c });
    }
    if (fields.length) out.push({ name, file: `${rel}:${text.slice(0, m.index).split("\n").length}`, fields });
  }
  return out;
}

// zod object schemas: field chains → type and constraints.
export function zodModels(rel, text) {
  const out = [];
  for (const m of text.matchAll(/(?:const|let)\s+(\w+)\s*=\s*z\s*\.\s*object\s*\(\s*\{/g)) {
    const body = balanced(text, m.index + m[0].length - 1);
    const fields = [];
    for (const p of splitTop(body)) {
      const f = /^["']?(\w+)["']?\s*:\s*z\s*\.\s*(?:coerce\s*\.\s*)?(\w+)\s*\(([^)]*)\)([\s\S]*)$/.exec(p);
      if (!f) continue;
      const chain = f[4];
      const g = (re) => (re.exec(chain) || [])[1];
      const base = f[2];
      const type = base;
      fields.push({
        name: f[1],
        type: type === "number" && /\.int\(/.test(chain) ? "int" : ["string", "number", "boolean", "date", "enum", "array"].includes(type) ? type : "object",
        required: !/\.(optional|nullish|default)\(/.test(chain),
        notBlank: /\.(min\(\s*1\b|nonempty\()/.test(chain) || /\.trim\(\)[\s\S]*\.min\(\s*1\b/.test(chain),
        min: num(g(/\.(?:min|gte)\(\s*(-?[\d.]+)/)) ?? num(g(/\.length\(\s*(\d+)/)),
        max: num(g(/\.(?:max|lte)\(\s*(-?[\d.]+)/)) ?? num(g(/\.length\(\s*(\d+)/)),
        email: /\.email\(/.test(chain),
        url: /\.url\(/.test(chain),
        uuid: /\.uuid\(/.test(chain),
        positive: /\.positive\(/.test(chain),
        positiveOrZero: /\.nonnegative\(/.test(chain),
        pattern: g(/\.regex\(\s*\/((?:\\\/|[^/])+)\//) || "",
        values: type === "enum" ? [...f[3].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]) : undefined,
      });
    }
    if (fields.length) out.push({ name: m[1], file: `${rel}:${text.slice(0, m.index).split("\n").length}`, fields });
  }
  return out;
}

const longStr = (n) => (n > 12 ? `"a" × ${n}` : JSON.stringify("a".repeat(n)));

// Sample values for one field: valid (normal + boundaries) and invalid (with the reason). Synthetic only.
export function samples(f) {
  const valid = [];
  const invalid = [];
  if (f.required) invalid.push({ value: "missing / null", why: "required" });
  if (f.type === "string") {
    if (f.email) {
      valid.push('"user01@example.com"');
      invalid.push({ value: '"not-an-email"', why: "email format" });
    } else if (f.url) {
      valid.push('"https://example.com/path"');
      invalid.push({ value: '"example"', why: "url format" });
    } else if (f.uuid) {
      valid.push('"00000000-0000-4000-8000-000000000001"');
      invalid.push({ value: '"123"', why: "uuid format" });
    } else if (f.pattern) {
      valid.push(`TODO: a value matching /${f.pattern}/`);
      invalid.push({ value: `TODO: a value not matching /${f.pattern}/`, why: "pattern" });
    } else valid.push(JSON.stringify(`Sample ${f.name}`.slice(0, f.max || 40)));
    if (f.notBlank) invalid.push({ value: '"   "', why: "blank" });
    if (f.min > 1) {
      valid.push(`${longStr(f.min)} (min length)`);
      invalid.push({ value: longStr(f.min - 1), why: `shorter than ${f.min}` });
    }
    if (f.max) {
      valid.push(`${longStr(f.max)} (max length)`);
      invalid.push({ value: longStr(f.max + 1), why: `longer than ${f.max}` });
    }
  } else if (f.type === "int" || f.type === "number") {
    const step = f.type === "int" ? 1 : 0.01;
    const lo = f.min ?? (f.positive ? step : f.positiveOrZero ? 0 : undefined);
    valid.push(String(lo ?? 1));
    if (f.max !== undefined) valid.push(`${f.max} (max)`);
    if (lo !== undefined) invalid.push({ value: String(+(lo - step).toFixed(2)), why: f.min !== undefined ? `below min ${f.min}` : f.positive ? "not positive" : "negative" });
    if (f.max !== undefined) invalid.push({ value: String(+(f.max + step).toFixed(2)), why: `above max ${f.max}` });
    if (f.type === "int") invalid.push({ value: "1.5", why: "not an integer" });
    invalid.push({ value: '"abc"', why: "not a number" });
  } else if (f.type === "boolean") valid.push("true", "false");
  else if (f.type === "enum") {
    valid.push(...(f.values || []).slice(0, 3).map((v) => JSON.stringify(v)));
    invalid.push({ value: '"UNKNOWN"', why: "not in the enum" });
  } else if (f.type === "date") {
    valid.push(f.past ? '"2025-01-15"' : f.future ? '"2027-01-15"' : '"2026-01-15"');
    if (f.past) invalid.push({ value: "a future date", why: "must be in the past" });
    if (f.future) invalid.push({ value: "a past date", why: "must be in the future" });
    invalid.push({ value: '"15/01/2026"', why: "date format" });
  } else if (f.type === "uuid") {
    valid.push('"00000000-0000-4000-8000-000000000001"');
    invalid.push({ value: '"123"', why: "uuid format" });
  } else if (f.type === "array") {
    valid.push("[one item]");
    if (f.min) invalid.push({ value: "[]", why: `fewer than ${f.min} items` });
  } else valid.push("{ … }");
  return { valid, invalid };
}

const strings = (s) => [...(s || "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
const joinPath = (a, b) => ("/" + [a, b].filter(Boolean).join("/")).replace(/\/+/g, "/").replace(/(.)\/$/, "$1");

export function ktEndpoints(rel, text) {
  const out = [];
  const lines = text.split("\n");
  let pending = null;
  let prefixes = [];
  lines.forEach((ln, i) => {
    if (/^\s*(?:(?:public|internal|open|abstract|final|data)\s+)*(?:class|interface)\s+\w+/.test(ln)) {
      prefixes = pending || [];
      pending = null;
      return;
    }
    const m = /@(Get|Post|Put|Delete|Patch|Request)Mapping\b(\s*\(([^)]*)\))?/.exec(ln);
    if (!m) return;
    const rest = lines.slice(i + 1, i + 5).find((l) => l.trim() && !/^\s*@/.test(l)) || "";
    if (m[1] === "Request" && /^\s*(?:(?:public|internal|open|abstract|final)\s+)*(?:class|interface)\b/.test(rest)) {
      pending = strings(m[3]);
      return;
    }
    let verb = m[1].toUpperCase();
    if (verb === "REQUEST") verb = (/RequestMethod\.(\w+)/.exec(m[3] || "") || [, "ANY"])[1];
    const fn = (lines.slice(i, i + 6).join(" ").match(/fun\s+(\w+)/) || [])[1] || "";
    const subs = strings((m[3] || "").replace(/(produces|consumes|headers|params)\s*=\s*(\[[^\]]*\]|"[^"]*")/g, ""));
    for (const p of prefixes.length ? prefixes : [""]) for (const s2 of subs.length ? subs : [""]) out.push({ kind: "endpoint", name: `${verb} ${joinPath(p, s2)}`, fn, file: `${rel}:${i + 1}` });
  });
  return out;
}

export function nextRoute(rel) {
  const m = /^(?:src\/)?app\/(.*?)(?:^|\/)?(page|route)\.(?:t|j)sx?$/.exec(rel);
  if (!m) return null;
  const url = "/" + m[1].split("/").filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith("@")).join("/");
  return { url: url.replace(/\/$/, "") || "/", kind: m[2] };
}

export function nextEntries(rel, text) {
  const r = nextRoute(rel);
  const out = [];
  if (r?.kind === "page") out.push({ kind: "page", name: r.url, file: rel });
  if (r?.kind === "route") for (const m of text.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) out.push({ kind: "route", name: `${m[1]} ${r.url}`, file: `${rel}:${text.slice(0, m.index).split("\n").length}` });
  if (/^\s*["']use server["']/m.test(text)) for (const m of text.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)) out.push({ kind: "action", name: m[1], file: `${rel}:${text.slice(0, m.index).split("\n").length}` });
  return out;
}

const isCodeFile = (r) => /\.(kt|java|tsx?|jsx?|mjs)$/.test(r) && !/\.(test|spec)\.\w+$|(^|\/)src\/test\//.test(r);

export function indexCode(root, rels) {
  const entries = [];
  const models = [];
  const entities = [];
  for (const rel of rels.filter(isCodeFile)) {
    const text = fs.readFileSync(path.join(root, rel), "utf8");
    if (/\.(kt|java)$/.test(rel)) {
      if (/@(Rest)?Controller\b/.test(text)) entries.push(...ktEndpoints(rel, text));
      models.push(...ktModels(rel, text));
      const ent = /@Entity\b[\s\S]*?class\s+(\w+)/.exec(text);
      if (ent) entities.push({ kind: "entity", name: ent[1], file: rel });
    } else {
      entries.push(...nextEntries(rel, text));
      models.push(...zodModels(rel, text));
    }
  }
  return { entries, models, entities };
}

// ---------- matching ----------

const STOP = new Set(["the", "and", "for", "with", "that", "this", "when", "then", "given", "should", "must", "can", "will", "user", "users", "able", "page", "into", "from", "have", "has", "are", "not", "all", "any", "its", "get", "set", "new", "use", "data", "show", "see", "list", "item", "items", "api", "src", "main", "kotlin", "app", "com", "test", "index", "route", "page", "tsx"]);
export function tokens(s) {
  return uniq(String(s).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.replace(/(ies)$/, "y").replace(/(?<=[^s])s$/, "")));
}

// Tokens found in more than half of the items (with 4+ items) carry no signal: usually the domain word ("order").
export function commonTokens(lists) {
  if (lists.length < 4) return new Set();
  const df = new Map();
  for (const l of lists) for (const w of new Set(l)) df.set(w, (df.get(w) || 0) + 1);
  return new Set([...df].filter(([, n]) => n > lists.length / 2).map(([w]) => w));
}

export function candidates(ac, idx, max) {
  const all = [...idx.entries, ...idx.models.map((m) => ({ kind: "model", name: m.name, file: m.file })), ...idx.entities].map((e) => ({ ...e, t: tokens(`${e.name} ${e.fn || ""}`) }));
  const common = commonTokens(all.map((e) => e.t));
  const t = new Set(tokens(ac.text).filter((w) => !common.has(w)));
  return all.map(({ t: et, ...e }) => ({ ...e, score: et.filter((w) => t.has(w)).length })).filter((e) => e.score).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, max);
}

// ---------- behaviours added by a change ----------

// Signatures of behaviour in one file; added = new − old.
export function behaviours(rel, text) {
  if (!text) return [];
  const out = [];
  const add = (kind, name, line) => out.push({ kind, name, line });
  const lineOf = (i) => text.slice(0, i).split("\n").length;
  if (/\.(kt|java)$/.test(rel)) {
    for (const e of /@(Rest)?Controller\b/.test(text) ? ktEndpoints(rel, text) : []) add("endpoint", e.name, Number(e.file.split(":").pop()));
    for (const m of ktModels(rel, text)) for (const f of m.fields) add("field", `${m.name}.${f.name}${f.required ? " (required)" : ""}`, Number(m.file.split(":").pop()));
    for (const m of text.matchAll(/@(?:field:)?(NotNull|NotBlank|NotEmpty|Size|Email|Min|Max|Pattern|Positive|PositiveOrZero|Past|Future|DecimalMin|DecimalMax)\b(\([^)]*\))?[\s\S]{0,120}?va[lr]\s+(\w+)/g)) add("validation", `${m[3]}: @${m[1]}${m[2] || ""}`, lineOf(m.index));
    for (const m of text.matchAll(/throw\s+(\w+(?:Exception|Error))\s*\(/g)) add("error", m[1], lineOf(m.index));
    for (const m of text.matchAll(/HttpStatus\.(\w+)|ResponseEntity\.(status\(\s*\d+|badRequest|notFound|noContent|unprocessableEntity)/g)) add("status", m[1] || m[2], lineOf(m.index));
    for (const m of text.matchAll(/@(PreAuthorize|Secured|RolesAllowed)\s*\((.*)\)\s*$|\.has(?:Any)?(?:Role|Authority)\(([^)]*)\)/gm)) add("auth", m[1] ? `@${m[1]}(${m[2]})` : `has…(${m[3]})`, lineOf(m.index));
    for (const m of text.matchAll(/\.send\(\s*"([^"]+)"|@KafkaListener\s*\([^)]*topics\s*=\s*\[?\s*"([^"]+)"/g)) add("event", m[1] ? `publish ${m[1]}` : `consume ${m[2]}`, lineOf(m.index));
    for (const m of text.matchAll(/@Value\(\s*"\$\{([\w.-]+)/g)) add("config", m[1], lineOf(m.index));
    for (const m of text.matchAll(/@Scheduled\b/g)) add("job", "@Scheduled", lineOf(m.index));
  } else if (/\.(tsx?|jsx?|mjs)$/.test(rel)) {
    for (const e of nextEntries(rel, text)) add(e.kind, e.name, Number(String(e.file).split(":")[1] || 1));
    for (const m of zodModels(rel, text)) for (const f of m.fields) add("field", `${m.name}.${f.name}${f.required ? " (required)" : ""}`, Number(m.file.split(":").pop()));
    for (const m of text.matchAll(/status\s*:\s*(\d{3})/g)) add("status", m[1], lineOf(m.index));
    for (const m of text.matchAll(/\b(notFound|unauthorized|forbidden)\(\)|redirect\(\s*["'`]([^"'`]+)/g)) add(m[2] ? "redirect" : "status", m[1] || m[2], lineOf(m.index));
    for (const m of text.matchAll(/throw\s+new\s+(\w+)\s*\(/g)) add("error", m[1], lineOf(m.index));
    for (const m of text.matchAll(/process\.env\.(\w+)/g)) add("env", m[1], lineOf(m.index));
    for (const m of text.matchAll(/\b(?:role|roles|permission|isAdmin|hasRole|can)\b[^\n;]{0,40}?(?:===\s*["'`][^"'`]*["'`]|includes\([^)]*\)|\()/g)) add("auth", m[0].trim().slice(0, 50), lineOf(m.index));
  } else if (/(^|\/)(application|bootstrap)[\w-]*\.(ya?ml|properties)$/.test(rel)) {
    const stack = [];
    text.split("\n").forEach((raw, i) => {
      const m = /^(\s*)([\w.-]+)\s*[:=](.*)$/.exec(raw);
      if (!m || /^\s*#/.test(raw)) return;
      while (stack.length && stack[stack.length - 1].indent >= m[1].length) stack.pop();
      stack.push({ indent: m[1].length, key: m[2] });
      if (m[3].replace(/#.*/, "").trim()) add("config", stack.map((s) => s.key).join("."), i + 1);
    });
  } else if (/(^|\/)db\/(migration|changelog)\//.test(rel)) add("migration", path.posix.basename(rel), 1);
  return out;
}

export function changeBehaviours(root, range, max) {
  const files = changedFiles(root, range.from, range.to).filter((f) => f.status !== "D" && !/\.(test|spec)\.\w+$|(^|\/)src\/test\//.test(f.path));
  const added = [];
  for (const f of files) {
    const before = new Set(behaviours(f.path, readAt(root, range.from, f.old || f.path)).map((b) => `${b.kind}|${b.name}`));
    for (const b of behaviours(f.path, readAt(root, range.to, f.path))) if (!before.has(`${b.kind}|${b.name}`)) added.push({ ...b, file: `${f.path}:${b.line}` });
  }
  const seen = new Set();
  return { files: files.length, added: added.filter((b) => !seen.has(`${b.kind}|${b.name}`) && seen.add(`${b.kind}|${b.name}`)).slice(0, max * 8), paths: files.map((f) => f.path) };
}

export function analyze(root, { ac = "", mode = "auto", base, commit, max = 6 } = {}) {
  const rels = walk(root);
  const stack = detectStack(rels);
  const items = parseAC(ac);
  const idx = indexCode(root, rels);
  const perAc = items.map((it) => ({ ...it, candidates: candidates(it, idx, max) }));
  const used = new Set(perAc.flatMap((a) => a.candidates.filter((c) => c.kind === "model").map((c) => c.name)));
  const models = idx.models.filter((m) => used.has(m.name)).map((m) => ({ ...m, fields: m.fields.map((f) => ({ ...f, samples: samples(f) })) }));
  let change = null;
  if (mode !== "plan") {
    const range = resolveRange(root, { mode, base, commit });
    if (range.from) {
      const c = changeBehaviours(root, range, max);
      const bt = c.added.map((b) => tokens(b.name));
      const common = commonTokens([...bt, ...items.map((it) => tokens(it.text))]);
      const acTokens = items.map((it) => ({ id: it.id, t: new Set(tokens(it.text).filter((w) => !common.has(w))) }));
      const added = c.added.map((b, i) => ({ ...b, mentionedBy: acTokens.filter((a) => bt[i].some((w) => a.t.has(w))).map((a) => a.id) }));
      const changedTokens = new Set(bt.flat().filter((w) => !common.has(w)));
      const untouched = acTokens.filter((a) => ![...a.t].some((w) => changedTokens.has(w))).map((a) => a.id);
      change = { label: range.label, files: c.files, added, uncovered: added.filter((b) => !b.mentionedBy.length).length, untouched };
    } else change = { label: range.error || (range.needsChoice ? `both committed and uncommitted changes: pass --mode ${range.options.join("|")}` : "no changes against the base"), files: 0, added: [], uncovered: 0, untouched: [], needsChoice: !!range.needsChoice };
  }
  return { root, stack, items: perAc, models, counts: { endpoints: idx.entries.length, models: idx.models.length, entities: idx.entities.length }, change };
}

export function formatText(r) {
  const o = [`# AC plan scan: ${r.root}`, "", `Stack: ${r.stack} · code index: ${r.counts.endpoints} endpoints/routes/actions, ${r.counts.models} request models, ${r.counts.entities} entities`, ""];
  if (!r.items.length) o.push("No AC given (pass --ac <file> or --ac - with the text on stdin).", "");
  for (const it of r.items) {
    o.push(`## ${it.id}`, it.text.split("\n").map((l) => `> ${l}`).join("\n"));
    if (!it.gwt) o.push("- form: free text (rewrite as Given/When/Then)");
    else if (it.missingThen) o.push("- ⚠️ Given/When without Then: expected result missing");
    if (it.vague.length) o.push(`- ⚠️ vague: ${it.vague.join(", ")} → ask for a number or a rule`);
    if (it.numbers.length) o.push(`- numbers: ${it.numbers.join(", ")} (test the boundaries)`);
    for (const c of it.checks) o.push(`- check (${c.topic}): ${c.cases.join("; ")}`);
    o.push(it.candidates.length ? `- code candidates: ${it.candidates.map((c) => `${c.kind} ${c.name} (${c.file})`).join("; ")}` : "- code candidates: none by name (new code, or the AC uses other words: search by meaning)");
    o.push("");
  }
  if (r.models.length) {
    o.push("## Request models and sample values (synthetic)");
    for (const m of r.models) {
      o.push(`### ${m.name} (${m.file})`);
      for (const f of m.fields) o.push(`- ${f.name}: ${f.type}${f.required ? ", required" : ""}${f.max !== undefined ? `, max ${f.max}` : ""}${f.min !== undefined ? `, min ${f.min}` : ""} · valid ${f.samples.valid.join(" | ")} · invalid ${f.samples.invalid.map((x) => `${x.value} (${x.why})`).join(" | ") || "-"}`);
    }
    o.push("");
  }
  if (r.change) {
    o.push("## Code changes vs AC", `- range: ${r.change.label} · files: ${r.change.files}`);
    for (const b of r.change.added) o.push(`- ${b.mentionedBy.length ? `✅ ${b.mentionedBy.join(",")}` : "❓ no AC"} · ${b.kind}: ${b.name} (${b.file})`);
    if (r.change.added.length) o.push(`- behaviours with no AC by name: ${r.change.uncovered} (check by meaning; propose new AC for real gaps)`);
    if (r.change.untouched.length) o.push(`- AC with no matching change by name: ${r.change.untouched.join(", ")} (not done yet, or named differently)`);
    o.push("");
  }
  return o.join("\n");
}

export function main(argv = process.argv.slice(2), out = process.stdout, readStdin = () => fs.readFileSync(0, "utf8")) {
  const a = { root: "", ac: "", mode: "auto", base: undefined, commit: undefined, json: false, max: 6 };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === "--ac") a.ac = argv[++i];
    else if (v === "--mode") a.mode = argv[++i];
    else if (v === "--base") a.base = argv[++i];
    else if (v === "--commit") a.commit = argv[++i];
    else if (v === "--max") a.max = Number(argv[++i]) || 6;
    else if (v === "--json") a.json = true;
    else if (!a.root) a.root = v;
  }
  if (!a.root) {
    out.write("Usage: node ac-scan.mjs <repo> [--ac <file>|-] [--mode auto|plan|branch|wip|wip-only|commit] [--base <ref>] [--commit <sha>] [--json] [--max <n>]\n");
    return 2;
  }
  const root = path.resolve(a.root);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    out.write(`Not a directory: ${root}\n`);
    return 2;
  }
  let acText = "";
  if (a.ac === "-") acText = readStdin();
  else if (a.ac) {
    if (!fs.existsSync(a.ac)) {
      out.write(`AC file not found: ${a.ac}\n`);
      return 2;
    }
    acText = fs.readFileSync(a.ac, "utf8");
  }
  const r = analyze(root, { ac: acText, mode: a.mode, base: a.base, commit: a.commit, max: a.max });
  out.write(a.json ? JSON.stringify(r, null, 2) + "\n" : formatText(r));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main();
}
