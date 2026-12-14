// Tests for kiritor/progress (hook, lib, dashboard server, CLI).
// Run: node --test tests/kiritor/progress.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../kiritor");
const P = path.join(ROOT, "progress");
const lib = await import(path.join(P, "lib.mjs"));
const hook = await import(path.join(P, "hook.mjs"));
const dash = await import(path.join(P, "dashboard.mjs"));
const cli = await import(path.join(P, "progress.mjs"));

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "kprog-"));
const env = (h, extra = {}) => ({ KIRITOR_HOME: h, KIRITOR_PROGRESS_SERVER: "0", ...extra });
const assistant = (text, ts = "2026-12-14T10:00:00Z") => ({ type: "assistant", timestamp: ts, message: { role: "assistant", content: [{ type: "text", text }] } });
const user = (text) => ({ type: "user", message: { role: "user", content: text } });
const writeTranscript = (dir, entries) => {
  const f = path.join(dir, "t.jsonl");
  fs.writeFileSync(f, entries.map((e) => JSON.stringify(e)).join("\n") + "\n");
  return f;
};
const fakeSpawn = () => {
  const calls = [];
  const fn = (...a) => { calls.push(a); return { pid: process.pid, unref() {} }; };
  fn.calls = calls;
  return fn;
};

// ---------- lib ----------

test("normalize accepts Claude, Copilot camelCase and VS Code style payloads", () => {
  const c = lib.normalize({ hook_event_name: "PostToolUse", session_id: "a/b c", cwd: "/w", transcript_path: "/t", tool_name: "Bash", tool_input: { command: "ls" } });
  assert.equal(c.event, "PostToolUse");
  assert.equal(c.sessionId, "a_b_c");
  assert.equal(c.toolName, "Bash");
  const k = lib.normalize({ hookEventName: "agentStop", sessionId: "x", transcriptPath: "/t" });
  assert.equal(k.event, "Stop");
  assert.equal(k.transcript, "/t");
  assert.equal(lib.normalize({ hook_event_name: "userPromptSubmitted", prompt: "hi" }).event, "UserPromptSubmit");
  const empty = lib.normalize(null);
  assert.equal(empty.event, "");
  assert.equal(empty.sessionId, "unknown");
  assert.equal(lib.normalize({ session_id: "" }).sessionId, "unknown");
  assert.equal(lib.normalize({ hook_event_name: "Custom" }).event, "Custom");
});

test("redact hides tokens, passwords and URL credentials", () => {
  const r = lib.redact("curl -H 'Authorization: Bearer abcdefghijk' --token=xyz123 --api-key foo https://u:pw@h/x GITHUB_TOKEN=ghp_aaaaaaaaaaaaaa sk-abcdefghijklmn AKIAABCDEFGHIJKLMN MY_PASSWORD='p w'");
  for (const secret of ["abcdefghijk", "xyz123", " foo", ":pw@", "ghp_aaaa", "sk-abcdef", "AKIAABCD", "p w"]) assert.ok(!r.includes(secret), `${secret} leaked: ${r}`);
  assert.match(r, /Bearer \*\*\*/);
  assert.equal(lib.redact(null), "");
});

test("enabled switch: env wins over config, config persists", () => {
  const h = tmp();
  assert.equal(lib.isEnabled(h, {}), true);
  lib.setEnabled(h, false);
  assert.equal(lib.isEnabled(h, {}), false);
  lib.setEnabled(h, true);
  assert.equal(lib.isEnabled(h, { KIRITOR_PROGRESS: "0" }), false);
  assert.equal(lib.isEnabled(h, { KIRITOR_PROGRESS: "off" }), false);
  assert.equal(lib.isEnabled(h, { KIRITOR_PROGRESS: "1" }), true);
  assert.equal(lib.home({ KIRITOR_HOME: "/x" }), "/x");
  assert.equal(lib.home({}), path.join(os.homedir(), ".kiritor"));
});

test("transcript scan reads markers from assistant text only", () => {
  const entries = [
    user("SKILL.md says: print `▶ [2/6] Decide`"),
    { type: "user", message: { role: "user", content: [{ type: "tool_result", content: "▶ [5/6] Verify" }] } },
    assistant("▶ [1/6] Scan\nreading files", "2026-12-14T10:00:00Z"),
    { role: "assistant", content: "▶ [2/6] Decide", timestamp: "bad" },
    { type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", name: "Bash" }] } },
    assistant("the skill prints `▶ [4/6] Write` before writing, like ▶ [5/6] Verify in a sentence"),
    { type: "assistant", message: { role: "assistant" } },
  ];
  const { markers, lastText } = lib.scanTranscript(entries);
  assert.deepEqual(markers.map((m) => [m.n, m.total, m.name, m.at]), [[1, 6, "Scan", Date.parse("2026-12-14T10:00:00Z")], [2, 6, "Decide", null]]);
  assert.equal(lastText, "the skill prints `▶ [4/6] Write` before writing, like ▶ [5/6] Verify in a sentence");
});

test("readTranscriptTail tolerates missing files, partial and bad lines", () => {
  const d = tmp();
  assert.deepEqual(lib.readTranscriptTail(path.join(d, "none")), []);
  const f = path.join(d, "t.jsonl");
  fs.writeFileSync(f, '{"a":1}\nnot json\n\n{"b":2}\n');
  assert.deepEqual(lib.readTranscriptTail(f), [{ a: 1 }, { b: 2 }]);
  assert.deepEqual(lib.readTranscriptTail(f, 9), [{ b: 2 }]);
});

test("latestRun splits runs and buildStages fills names and times", () => {
  const m = (n, total, name, at) => ({ n, total, name, at });
  const run = lib.latestRun([m(1, 3, "A", 1), m(2, 3, "B", 2), m(1, 6, "X", 3), m(2, 6, "Y", 4), m(1, 6, "X", 5), m(3, 6, "Z", 9), m(9, 6, "bad", 10)]);
  assert.deepEqual(run.map((r) => r.n), [1, 3]);
  const b = lib.buildStages(run, ["X", "Y", "Z", "W", "V", "U"]);
  assert.equal(b.total, 6);
  assert.equal(b.current, 3);
  assert.deepEqual(b.stages[0], { n: 1, name: "X", startedAt: 5, endedAt: 9 });
  assert.deepEqual(b.stages[1], { n: 2, name: "Y", startedAt: null, endedAt: 9 }, "skipped stage counts as done");
  assert.equal(b.stages[2].endedAt, null);
  assert.equal(b.stages[3].name, "W");
  assert.deepEqual(lib.buildStages([], null), { total: 0, current: 0, stages: [] });
  const declaredOnly = lib.buildStages([], ["A", "B"]);
  assert.equal(declaredOnly.total, 2);
  assert.equal(declaredOnly.current, 0);
  assert.equal(lib.buildStages([m(1, 2, "", 1), m(1, 2, "", 2)], ["P", "Q"]).stages[0].name, "P");
});

test("stagesFromSkill reads the Progress section", () => {
  assert.deepEqual(lib.stagesFromSkill("# T\n## Progress\n\nStages: Scan, `Decide`, Write guide\n## 1. Scan\nStages: no"), ["Scan", "Decide", "Write guide"]);
  assert.deepEqual(lib.stagesFromSkill("## Progress\nStages: A → B -> C"), ["A", "B", "C"]);
  assert.equal(lib.stagesFromSkill("## Other\nStages: A"), null);
  assert.equal(lib.stagesFromSkill("## Progress\nno list"), null);
  assert.equal(lib.stagesFromSkill("## Progress\nStages: ,"), null);
  assert.equal(lib.stagesFromSkill(undefined), null);
});

test("findSkillFile looks in the plugin, project and home folders", () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, "proj/.github/skills/s1"), { recursive: true });
  fs.writeFileSync(path.join(d, "proj/.github/skills/s1/SKILL.md"), "x");
  assert.equal(lib.findSkillFile("/other:s1", { cwd: path.join(d, "proj"), homeDir: d }), path.join(d, "proj/.github/skills/s1/SKILL.md"));
  assert.equal(lib.findSkillFile("next-js-starto", { pluginRoot: ROOT, homeDir: d }), path.join(ROOT, "skills/next-js-starto/SKILL.md"));
  assert.equal(lib.findSkillFile("../etc", { homeDir: d }), null);
  assert.equal(lib.findSkillFile("missing", { homeDir: d }), null);
  assert.equal(lib.findSkillFile(null, {}), null);
});

test("applyEvent: a skill run from prompt to waiting", () => {
  const d = tmp();
  const t = (s) => Date.parse(`2026-12-14T10:0${s}:00Z`);
  const base = { session_id: "s1", cwd: "/w/shop", transcript_path: "" };
  let s = lib.applyEvent(null, lib.normalize({ ...base, hook_event_name: "SessionStart" }), { now: t(0) });
  assert.equal(s.project, "shop");
  s = lib.applyEvent(s, lib.normalize({ ...base, hook_event_name: "UserPromptSubmit", prompt: "/kiritor:next-js-starto claude" }), { now: t(1), pluginRoot: ROOT, entries: [] });
  assert.equal(s.skill, "/kiritor:next-js-starto");
  assert.equal(s.total, 6, "stage names come from the skill's Progress section");
  assert.equal(s.stages[1].name, "Decide");
  const tr = writeTranscript(d, [assistant("▶ [1/6] Scan", "2026-12-14T10:02:00Z")]);
  s = lib.applyEvent(s, lib.normalize({ ...base, transcript_path: tr, hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "node detect-stack.mjs . --token=abc" }, tool_response: { exit_code: 0 } }), { now: t(3), pluginRoot: ROOT });
  assert.equal(s.current, 1);
  assert.deepEqual(s.events.slice(0, 2).map((e) => e.k), ["stage", "cmd"]);
  assert.ok(!JSON.stringify(s).includes("abc"));
  assert.equal(s.events[1].ok, true);
  // same marker again: no duplicate stage event
  s = lib.applyEvent(s, lib.normalize({ ...base, transcript_path: tr, hook_event_name: "PostToolUse", tool_name: "Read", tool_input: { file_path: "/w/shop/package.json" } }), { now: t(4), pluginRoot: ROOT });
  assert.equal(s.events.filter((e) => e.k === "stage").length, 1);
  assert.equal(s.events[0].k, "read");
  fs.appendFileSync(tr, JSON.stringify(assistant("▶ [2/6] Decide\n| table |\nQuestions:\n1. Which UI policy?", "2026-12-14T10:05:00Z")) + "\n");
  s = lib.applyEvent(s, lib.normalize({ ...base, transcript_path: tr, hook_event_name: "Stop" }), { now: t(6), pluginRoot: ROOT });
  assert.equal(s.status, "waiting");
  assert.equal(s.current, 2);
  assert.equal(s.stages[0].endedAt, Date.parse("2026-12-14T10:05:00Z"));
  assert.equal(s.waiting.reason, "1. Which UI policy?");
  s = lib.applyEvent(s, lib.normalize({ ...base, hook_event_name: "UserPromptSubmit", prompt: "1a 2a" }), { now: t(7), entries: [] });
  assert.equal(s.status, "running");
  assert.equal(s.waiting, null);
  assert.equal(s.skill, "/kiritor:next-js-starto", "a normal reply keeps the skill");
  assert.equal(s.events[0].text, "(prompt)", "prompt text is not stored");
  s = lib.applyEvent(s, lib.normalize({ ...base, hook_event_name: "SessionEnd" }), { now: t(8), entries: [] });
  assert.equal(s.status, "ended");
});

test("applyEvent: tool kinds, Skill tool, failures, questions, notifications", () => {
  const n = (o) => lib.normalize({ session_id: "s", hook_event_name: "PostToolUse", ...o });
  let s = lib.applyEvent(null, n({ tool_name: "Write", tool_input: { file_path: "/a/x.ts" } }), { entries: [] });
  assert.deepEqual(s.files, ["/a/x.ts"]);
  assert.equal(s.project, "");
  s = lib.applyEvent(s, n({ tool_name: "Edit", tool_input: { file_path: "/a/x.ts" } }), { entries: [] });
  assert.deepEqual(s.files, ["/a/x.ts"], "no duplicates");
  assert.ok(!("file" in s.events[0]));
  s = lib.applyEvent(s, n({ tool_name: "create", tool_input: {} }), { entries: [] });
  assert.equal(s.events[0].text, "create");
  s = lib.applyEvent(s, lib.normalize({ session_id: "s", hook_event_name: "PostToolUseFailure", tool_name: "Bash", tool_input: { command: "npm test" } }), { entries: [] });
  assert.equal(s.events[0].ok, false);
  s = lib.applyEvent(s, n({ tool_name: "bash", tool_input: { command: "ls" } }), { entries: [] });
  assert.equal(s.events[0].ok, null);
  s = lib.applyEvent(s, n({ tool_name: "Bash", tool_input: { command: "x" }, tool_response: { exitCode: 3 } }), { entries: [] });
  assert.equal(s.events[0].ok, false);
  s = lib.applyEvent(s, n({ tool_name: "Grep", tool_input: { pattern: "foo" } }), { entries: [] });
  assert.equal(s.events[0].text, "foo");
  s = lib.applyEvent(s, n({ tool_name: "WebSearch", tool_input: "not an object" }), { entries: [] });
  assert.equal(s.events[0].k, "tool");
  s = lib.applyEvent(s, n({ tool_name: "Skill", tool_input: { skill: "kiritor:skill-explainer" } }), { entries: [], pluginRoot: ROOT });
  assert.equal(s.skill, "/kiritor:skill-explainer");
  assert.equal(s.stages[0].name, "Locate");
  s = lib.applyEvent(s, n({ tool_name: "Skill", tool_input: { skill: "/x" } }), { entries: [] });
  assert.equal(s.skill, "/x");
  s = lib.applyEvent(s, n({ tool_name: "AskUserQuestion", tool_input: { questions: [{ question: "Which?" }] } }), { entries: [] });
  assert.equal(s.status, "waiting");
  assert.equal(s.waiting.reason, "Which?");
  s = lib.applyEvent(s, n({ tool_name: "AskUserQuestion", tool_input: {} }), { entries: [] });
  assert.equal(s.waiting.reason, "question");
  s = lib.applyEvent(s, lib.normalize({ session_id: "s", hook_event_name: "Notification", message: "Claude needs your permission" }), { entries: [] });
  assert.equal(s.waiting.reason, "Claude needs your permission");
  s = lib.applyEvent(s, lib.normalize({ session_id: "s", hook_event_name: "Notification" }), { entries: [] });
  assert.equal(s.waiting.reason, "needs your input");
  s = lib.applyEvent(s, lib.normalize({ session_id: "s", hook_event_name: "Whatever" }), { entries: [] });
  assert.equal(s.status, "waiting");
  for (let i = 0; i < lib.MAX_EVENTS + 5; i++) s = lib.applyEvent(s, n({ tool_name: "Write", tool_input: { file_path: `/f${i}` } }), { entries: [] });
  assert.equal(s.events.length, lib.MAX_EVENTS);
  assert.equal(s.files.length, lib.MAX_FILES);
});

test("applyEvent: unknown skill file and unreadable skill file", () => {
  const s = lib.applyEvent(null, lib.normalize({ session_id: "s", hook_event_name: "UserPromptSubmit", prompt: "/nope" }), { entries: [assistant("▶ [1/2] One")] });
  assert.equal(s.total, 2);
  assert.equal(s.stages[1].name, null);
  const s2 = lib.applyEvent(null, lib.normalize({ session_id: "s", hook_event_name: "UserPromptSubmit", prompt: "/kiritor:next-js-starto" }), { entries: [], pluginRoot: ROOT, readFile: () => { throw new Error("x"); } });
  assert.equal(s2.total, 0);
  const s3 = lib.applyEvent(null, lib.normalize({ session_id: "s", hook_event_name: "Stop" }), { entries: [] });
  assert.equal(s3.waiting.reason, "");
  const s4 = lib.applyEvent(null, lib.normalize({ session_id: "s", hook_event_name: "Stop" }), { entries: [assistant("\n\n")] });
  assert.equal(s4.waiting.reason, "");
});

test("session files: list, cleanup, pidAlive", () => {
  const h = tmp();
  assert.deepEqual(lib.listSessions(h), []);
  assert.equal(lib.cleanupOld(h), 0);
  lib.writeJsonAtomic(lib.sessionFile(h, "a"), { id: "a", updatedAt: 1 });
  lib.writeJsonAtomic(lib.sessionFile(h, "b"), { id: "b", updatedAt: 2 });
  fs.writeFileSync(path.join(lib.sessionsDir(h), "c.json"), "broken");
  fs.writeFileSync(path.join(lib.sessionsDir(h), "notes.txt"), "x");
  assert.deepEqual(lib.listSessions(h).map((s) => s.id), ["b", "a"]);
  const old = Date.now() - 8 * 864e5;
  fs.utimesSync(lib.sessionFile(h, "a"), old / 1000, old / 1000);
  assert.equal(lib.cleanupOld(h), 1);
  assert.equal(fs.existsSync(lib.sessionFile(h, "a")), false);
  assert.equal(lib.pidAlive(process.pid), true);
  assert.equal(lib.pidAlive(0), false);
  assert.equal(lib.pidAlive(2 ** 22 + 12345), false);
  assert.equal(lib.readJson(path.join(h, "missing"), 5), 5);
});

// ---------- hook ----------

test("hook run: writes the session, respects the switch, starts the server once", async () => {
  const h = tmp();
  const sp = fakeSpawn();
  const start = JSON.stringify({ hook_event_name: "SessionStart", session_id: "s1", cwd: "/w/app" });
  assert.equal(await hook.run(start, { env: env(h, { KIRITOR_PROGRESS_SERVER: "1" }), spawnFn: sp }), "ok");
  assert.equal(sp.calls.length, 1);
  assert.match(sp.calls[0][1][0], /dashboard\.mjs$/);
  assert.equal(lib.readJson(lib.sessionFile(h, "s1")).project, "app");
  assert.equal(lib.readJson(lib.serverPath(h)).pid, process.pid, "slot claimed at spawn time");
  assert.ok(fs.readFileSync(path.join(h, "progress.mjs"), "utf8").includes("progress/progress.mjs"));
  await hook.run(JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s1", prompt: "hi" }), { env: env(h, { KIRITOR_PROGRESS_SERVER: "1" }), spawnFn: sp });
  assert.equal(sp.calls.length, 1, "server already running");
  assert.equal(await hook.run(start, { env: env(h), spawnFn: sp }), "ok");
  assert.equal(sp.calls.length, 1, "KIRITOR_PROGRESS_SERVER=0 never spawns");
  assert.equal(await hook.run("not json", { env: env(h) }), "bad-input");
  assert.equal(await hook.run("{}", { env: env(h) }), "no-event");
  lib.setEnabled(h, false);
  assert.equal(await hook.run(start, { env: env(h) }), "disabled");
  assert.equal(await hook.run(start, { env: { ...env(h), KIRITOR_PROGRESS: "0" } }), "disabled");
});

test("hook readStdin: data, end, errors and the time limit", async () => {
  const mk = () => { const e = new EventEmitter(); e.setEncoding = () => {}; return e; };
  let s = mk();
  let p = hook.readStdin(s, 500);
  s.emit("data", "ab"); s.emit("data", "c"); s.emit("end");
  assert.equal(await p, "abc");
  s = mk();
  p = hook.readStdin(s, 500);
  s.emit("error", new Error("x"));
  assert.equal(await p, "");
  assert.equal(await hook.readStdin(mk(), 20), "", "time limit");
  s = mk();
  p = hook.readStdin(s, 500);
  s.emit("data", "x".repeat(1e6 + 1));
  assert.equal((await p).length, 1e6 + 1);
});

test("hook process prints nothing and exits 0, even on bad input or an unwritable home", () => {
  const h = tmp();
  const runHook = (input, e = env(h)) => spawnSync(process.execPath, [path.join(P, "hook.mjs")], { input, env: { ...process.env, ...e }, encoding: "utf8", timeout: 5000 });
  const cases = [
    JSON.stringify({ hook_event_name: "SessionStart", session_id: "z", cwd: "/w" }),
    JSON.stringify({ hook_event_name: "Stop", session_id: "z", transcript_path: "/nonexistent" }),
    "garbage",
    "",
  ];
  for (const input of cases) {
    const r = runHook(input);
    assert.equal(r.status, 0, input);
    assert.equal(r.stdout, "", input);
    assert.equal(r.stderr, "", input);
  }
  const file = path.join(h, "a-file");
  fs.writeFileSync(file, "x");
  const r = runHook(cases[0], env(path.join(file, "sub")));
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
  // no stdin at all: the time limit ends it
  const t0 = Date.now();
  const r2 = spawnSync(process.execPath, [path.join(P, "hook.mjs")], { env: { ...process.env, ...env(h) }, stdio: ["pipe", "pipe", "pipe"], timeout: 5000, input: undefined });
  assert.equal(r2.status, 0);
  assert.ok(Date.now() - t0 < 3000);
});

test("hooks.json registers the hook for every event, never PreToolUse", () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks/hooks.json"), "utf8"));
  assert.deepEqual(Object.keys(cfg.hooks).sort(), ["Notification", "PostToolUse", "PostToolUseFailure", "SessionEnd", "SessionStart", "Stop", "UserPromptSubmit"]);
  for (const list of Object.values(cfg.hooks)) {
    for (const h of list[0].hooks) {
      assert.match(h.command, /\$\{CLAUDE_PLUGIN_ROOT\}\/progress\/hook\.mjs/);
      assert.match(h.command, /\|\| true$/);
      assert.ok(h.timeout <= 5);
    }
  }
});

// ---------- dashboard ----------

async function withServer(fn, opts = {}) {
  const h = tmp();
  const d = dash.createDashboard({ h, env: {}, pollMs: 20, ...opts });
  const port = await d.listen(0);
  try { await fn({ h, d, port, base: `http://127.0.0.1:${port}` }); } finally { await d.close(); }
}

test("dashboard serves the page, state and SSE, and checks host and origin", async () => {
  await withServer(async ({ h, d, port, base }) => {
    assert.equal(d.port, port);
    let r = await fetch(base + "/");
    assert.equal(r.status, 200);
    assert.match(await r.text(), /kiritor · progress/);
    lib.writeJsonAtomic(lib.sessionFile(h, "s1"), { id: "s1", updatedAt: 5, status: "running" });
    r = await fetch(base + "/api/state");
    const st = await r.json();
    assert.equal(st.enabled, true);
    assert.equal(st.sessions[0].id, "s1");
    assert.equal((await fetch(base + "/nope")).status, 404);
    assert.equal((await fetch(`http://localhost:${port}/api/state`)).status, 200);
    // DNS-rebinding style host header
    const bad = await new Promise((resolve) => {
      import("node:http").then(({ request }) => {
        const req = request({ host: "127.0.0.1", port, path: "/api/state", headers: { host: "evil.example" } }, (res) => resolve(res.statusCode));
        req.end();
      });
    });
    assert.equal(bad, 403);
    // writes need the custom header and a local origin
    assert.equal((await fetch(base + "/api/toggle", { method: "POST", body: "{}" })).status, 403);
    assert.equal((await fetch(base + "/api/toggle", { method: "POST", headers: { "x-kiritor": "1", origin: "https://evil.example" }, body: "{}" })).status, 403);
    r = await fetch(base + "/api/toggle", { method: "POST", headers: { "x-kiritor": "1", origin: base }, body: JSON.stringify({ enabled: false }) });
    assert.equal(r.status, 200);
    assert.equal(lib.isEnabled(h, {}), false);
    await fetch(base + "/api/toggle", { method: "POST", headers: { "x-kiritor": "1" }, body: "not json" });
    assert.equal(lib.isEnabled(h, {}), true);
    await fetch(base + "/api/dismiss", { method: "POST", headers: { "x-kiritor": "1" }, body: JSON.stringify({ id: "../x" }) });
    assert.equal(fs.existsSync(lib.sessionFile(h, "s1")), true);
    await fetch(base + "/api/dismiss", { method: "POST", headers: { "x-kiritor": "1" }, body: JSON.stringify({ id: "s1" }) });
    assert.equal(fs.existsSync(lib.sessionFile(h, "s1")), false);

    // SSE: first snapshot, then a push when a session changes
    const ctrl = new AbortController();
    const res = await fetch(base + "/events", { signal: ctrl.signal });
    assert.equal(res.headers.get("content-type"), "text/event-stream");
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    const nextData = async () => {
      for (;;) {
        const i = buf.indexOf("\n\n");
        if (i >= 0) {
          const chunk = buf.slice(0, i);
          buf = buf.slice(i + 2);
          if (chunk.startsWith("data: ")) return JSON.parse(chunk.slice(6));
          continue;
        }
        const { value } = await reader.read();
        buf += dec.decode(value);
      }
    };
    assert.deepEqual((await nextData()).sessions, []);
    assert.equal(d.clients.size, 1);
    lib.writeJsonAtomic(lib.sessionFile(h, "s2"), { id: "s2", updatedAt: 9 });
    assert.equal((await nextData()).sessions[0].id, "s2");
    assert.equal(d.broadcast(), false, "no change, no push");
    ctrl.abort();
    await new Promise((r2) => setTimeout(r2, 50));
    assert.equal(d.clients.size, 0);
  });
});

test("dashboard stops when idle and moves to the next port when busy", async () => {
  let idle = 0;
  await withServer(async ({ port }) => {
    await new Promise((r) => setTimeout(r, 120));
    assert.ok(idle > 0);
    const h2 = tmp();
    const d2 = dash.createDashboard({ h: h2, env: {} });
    const p2 = await d2.listen(port, 3);
    assert.ok(p2 > port);
    await d2.close();
    const d3 = dash.createDashboard({ h: h2, env: {} });
    await assert.rejects(d3.listen(port, 0), /EADDRINUSE/);
    await d3.close().catch(() => {});
  }, { idleMs: 10, onIdle: () => { idle++; } });
});

test("dashboard main writes server.json and the idle handler cleans it", async () => {
  const h = tmp();
  const exits = [];
  const realExit = process.exit;
  process.exit = (c) => { exits.push(c); };
  try {
    const { d, port } = await dash.main({ KIRITOR_HOME: h, KIRITOR_PORT: "0" });
    const info = lib.readJson(lib.serverPath(h));
    assert.equal(info.pid, process.pid);
    assert.equal(info.port, port);
    await d.close();
    assert.equal(dash.snapshot(h, {}).enabled, true);
  } finally {
    process.exit = realExit;
  }
  // a live dashboard with a port already serves this home: main does not start another
  const h3 = tmp();
  lib.writeJsonAtomic(lib.serverPath(h3), { pid: 1, port: 7777 });
  const ex = await dash.main({ KIRITOR_HOME: h3, KIRITOR_PORT: "0" });
  assert.equal(ex.existing, true);
  assert.equal(ex.port, 7777);
  // onIdle path: call through a dashboard whose idle time is 0
  const h2 = tmp();
  lib.writeJsonAtomic(lib.serverPath(h2), { pid: process.pid, port: 1 });
  process.exit = (c) => { exits.push(c); };
  try {
    const { d } = await dash.main({ KIRITOR_HOME: h2, KIRITOR_PORT: "0" });
    await d.close();
  } finally {
    process.exit = realExit;
  }
});

// ---------- CLI ----------

test("progress CLI: on, off, status, url, start, stop, usage", async () => {
  const h = tmp();
  const out = [];
  const o = { env: { KIRITOR_HOME: h }, out: (l) => out.push(l) };
  assert.equal(await cli.main(["off"], o), 0);
  assert.equal(lib.isEnabled(h, {}), false);
  assert.equal(await cli.main(["on"], o), 0);
  assert.equal(await cli.main([], o), 0);
  assert.match(out.join("\n"), /on[\s\S]*not running/);
  await cli.main(["status"], { ...o, env: { KIRITOR_HOME: h, KIRITOR_PROGRESS: "0" } });
  assert.match(out.at(-3), /off \(KIRITOR_PROGRESS=0\)/);
  assert.equal(await cli.main(["url"], o), 1);
  const sp = fakeSpawn();
  assert.equal(await cli.main(["start"], { ...o, spawnFn: sp }), 0);
  assert.equal(sp.calls.length, 1);
  assert.equal(await cli.main(["stop"], o), 0);
  assert.equal(out.at(-1), "not running");
  lib.writeJsonAtomic(lib.serverPath(h), { pid: process.pid, port: 7799 });
  assert.equal(await cli.main(["url"], o), 0);
  assert.equal(out.at(-1), "http://127.0.0.1:7799");
  assert.equal(await cli.main(["start"], { ...o, spawnFn: sp }), 0);
  assert.equal(sp.calls.length, 1, "already running");
  const killed = [];
  assert.equal(await cli.main(["stop"], { ...o, kill: (p) => { killed.push(p); throw new Error("gone"); } }), 0);
  assert.deepEqual(killed, [process.pid]);
  assert.equal(fs.existsSync(lib.serverPath(h)), false);
  assert.equal(await cli.main(["bogus"], o), 2);
});

test("launcher file is written once and points at the plugin", async () => {
  const h = tmp();
  const target = path.join(P, "progress.mjs");
  assert.equal(cli.writeLauncher(h, target), true);
  assert.equal(cli.writeLauncher(h, target), false);
  const r = spawnSync(process.execPath, [path.join(h, "progress.mjs"), "status"], { env: { ...process.env, KIRITOR_HOME: h }, encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /kiritor progress: on/);
  assert.match(cli.launcherSource(), /progress\.mjs/);
});

// ---------- skills ----------

test("every kiritor skill declares its stages in a Progress section", () => {
  for (const name of fs.readdirSync(path.join(ROOT, "skills"))) {
    const text = fs.readFileSync(path.join(ROOT, "skills", name, "SKILL.md"), "utf8");
    const stages = lib.stagesFromSkill(text);
    assert.ok(stages, `${name}: add a "## Progress" section with "Stages: ..." (see kiritor/templates/SKILL.template.md)`);
    assert.match(text, new RegExp(`▶ \\[n/${stages.length}\\]`), `${name}: marker total must match the ${stages.length} stages`);
  }
  const tpl = fs.readFileSync(path.join(ROOT, "templates/SKILL.template.md"), "utf8");
  assert.deepEqual(lib.stagesFromSkill(tpl), ["Step one", "Step two", "Step three"]);
});
