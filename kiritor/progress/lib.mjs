// Shared logic for the kiritor progress dashboard: state files, event handling, transcript markers.
// Pure Node (no dependencies). Everything here must be safe to call from a hook: never print, never throw out.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const MAX_EVENTS = 200;
export const MAX_FILES = 200;
export const KEEP_DAYS = 7;
export const TAIL_BYTES = 512 * 1024;
export const DEFAULT_PORT = 7777;
// A marker is a line of its own: `▶ [2/6] Decide`. Markers quoted inside a sentence or code span do not count.
export const MARKER_RE = /^[ \t]*(?:▶|►)\s*\[(\d{1,2})\/(\d{1,2})\][ \t]*([^\n`*|]{1,60}?)[ \t]*$/gm;

export const home = (env = process.env) => env.KIRITOR_HOME || path.join(os.homedir(), ".kiritor");
export const sessionsDir = (h) => path.join(h, "progress");
export const configPath = (h) => path.join(h, "config.json");
export const serverPath = (h) => path.join(h, "server.json");

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

// Switch: env KIRITOR_PROGRESS=0 wins (per project / per run), then config.json (whole machine).
export function isEnabled(h, env = process.env) {
  const v = env.KIRITOR_PROGRESS;
  if (v === "0" || v === "off" || v === "false") return false;
  return readJson(configPath(h), {})?.enabled !== false;
}

export function setEnabled(h, enabled) {
  const cfg = readJson(configPath(h), {}) ?? {};
  writeJsonAtomic(configPath(h), { ...cfg, enabled });
}

// Accept Claude Code (snake_case), Copilot camelCase and Copilot VS Code-compatible payloads.
export function normalize(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const pick = (...keys) => keys.map((k) => p[k]).find((v) => v !== undefined && v !== null);
  const event = String(pick("hook_event_name", "hookEventName", "event") ?? "");
  const EVENT_ALIASES = {
    sessionstart: "SessionStart", userpromptsubmit: "UserPromptSubmit", userpromptsubmitted: "UserPromptSubmit",
    posttooluse: "PostToolUse", posttoolusefailure: "PostToolUseFailure", stop: "Stop", agentstop: "Stop",
    notification: "Notification", sessionend: "SessionEnd",
  };
  return {
    event: EVENT_ALIASES[event.toLowerCase()] ?? event,
    sessionId: String(pick("session_id", "sessionId") ?? "unknown").replace(/[^\w.-]/g, "_").slice(0, 80) || "unknown",
    cwd: pick("cwd") ?? "",
    transcript: pick("transcript_path", "transcriptPath") ?? "",
    prompt: pick("prompt", "userPrompt") ?? "",
    toolName: String(pick("tool_name", "toolName") ?? ""),
    toolInput: pick("tool_input", "toolInput", "toolArgs") ?? {},
    toolResponse: pick("tool_response", "toolResponse", "toolResult") ?? null,
    message: pick("message", "notification_type", "notificationType") ?? "",
  };
}

// Hide values that look like secrets before anything is stored.
export function redact(text) {
  return String(text ?? "")
    .replace(/\b(bearer|basic)\s+[\w.~+/=-]{8,}/gi, "$1 ***")
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{10,}|github_pat_\w{10,}|sk-[A-Za-z0-9_-]{10,}|AKIA[0-9A-Z]{12,}|xox[abpr]-[\w-]{10,})/g, "***")
    .replace(/(--?[\w-]*(?:token|password|passwd|secret|api[-_]?key|apikey)[\w-]*[=\s]+)("[^"]*"|'[^']*'|\S+)/gi, "$1***")
    .replace(/\b([A-Z0-9_]*(?:TOKEN|PASSWORD|SECRET|API_KEY|APIKEY)[A-Z0-9_]*=)("[^"]*"|'[^']*'|\S+)/g, "$1***")
    .replace(/(\/\/[^/\s:@]+):[^@\s/]+@/g, "$1:***@");
}

const oneLine = (s, n = 160) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

// Read the end of a transcript file (JSONL). Returns [] on any problem.
export function readTranscriptTail(file, bytes = TAIL_BYTES) {
  try {
    const st = fs.statSync(file);
    const start = Math.max(0, st.size - bytes);
    const fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(st.size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    fs.closeSync(fd);
    const lines = buf.toString("utf8").split("\n");
    if (start > 0) lines.shift(); // first line is probably cut
    const out = [];
    for (const l of lines) {
      if (!l.trim()) continue;
      try { out.push(JSON.parse(l)); } catch { /* skip partial line */ }
    }
    return out;
  } catch {
    return [];
  }
}

const isAssistant = (o) => o?.type === "assistant" || o?.role === "assistant" || o?.message?.role === "assistant" || o?.type === "assistant.message";

function textOf(o) {
  const c = o?.message?.content ?? o?.content ?? o?.data?.content ?? o?.text;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.filter((b) => b && (b.type === "text" || typeof b.text === "string")).map((b) => b.text ?? "").join("\n");
  return "";
}

const timeOf = (o) => {
  const t = Date.parse(o?.timestamp ?? o?.time ?? "");
  return Number.isNaN(t) ? null : t;
};

// Markers and last assistant text, from assistant messages only (never from tool output or the skill's own text).
export function scanTranscript(entries) {
  const markers = [];
  let lastText = "";
  for (const o of entries) {
    if (!isAssistant(o)) continue;
    const text = textOf(o);
    if (!text) continue;
    lastText = text;
    for (const m of text.matchAll(MARKER_RE)) {
      markers.push({ n: Number(m[1]), total: Number(m[2]), name: m[3].trim(), at: timeOf(o) });
    }
  }
  return { markers, lastText };
}

// Keep only the latest run: a run restarts when the total changes or the count goes back to 1.
export function latestRun(markers) {
  let start = 0;
  for (let i = 1; i < markers.length; i++) {
    const prev = markers[i - 1];
    const cur = markers[i];
    if (cur.total !== prev.total || (cur.n === 1 && prev.n > 1)) start = i;
  }
  return markers.slice(start).filter((m) => m.n >= 1 && m.n <= m.total);
}

// Stage names declared by a skill: "Stages: A, B, C" inside its `## Progress` section.
export function stagesFromSkill(text) {
  const sec = /^##\s+Progress\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/m.exec(String(text ?? ""));
  if (!sec) return null;
  const line = /^\s*Stages:\s*(.+)$/m.exec(sec[1]);
  if (!line) return null;
  const names = line[1].split(/,|→|->|>/).map((s) => s.replace(/[`*]/g, "").trim()).filter(Boolean);
  return names.length ? names : null;
}

// Where a skill's SKILL.md may live. pluginRoot is the kiritor folder.
export function findSkillFile(skill, { cwd = "", pluginRoot = "", homeDir = os.homedir() } = {}) {
  const name = String(skill ?? "").replace(/^\//, "").split(":").pop().split(/\s/)[0];
  if (!/^[\w-]+$/.test(name)) return null;
  const candidates = [
    pluginRoot && path.join(pluginRoot, "skills", name, "SKILL.md"),
    cwd && path.join(cwd, ".claude", "skills", name, "SKILL.md"),
    cwd && path.join(cwd, ".github", "skills", name, "SKILL.md"),
    cwd && path.join(cwd, ".agents", "skills", name, "SKILL.md"),
    path.join(homeDir, ".claude", "skills", name, "SKILL.md"),
    path.join(homeDir, ".copilot", "skills", name, "SKILL.md"),
  ].filter(Boolean);
  return candidates.find((f) => fs.existsSync(f)) ?? null;
}

export function buildStages(run, declared) {
  const total = run.length ? run[run.length - 1].total : declared?.length ?? 0;
  if (!total) return { total: 0, current: 0, stages: [] };
  const stages = Array.from({ length: total }, (_, i) => ({ n: i + 1, name: declared?.[i] ?? null, startedAt: null, endedAt: null }));
  for (let i = 0; i < run.length; i++) {
    const m = run[i];
    const s = stages[m.n - 1];
    s.name = m.name || s.name;
    if (s.startedAt == null) s.startedAt = m.at;
    const next = run[i + 1];
    if (next && next.n !== m.n) s.endedAt = next.at;
  }
  const current = run.length ? run[run.length - 1].n : 0;
  // stages before the current one count as done even if their marker was skipped
  for (const s of stages) if (s.n < current && s.endedAt == null) s.endedAt = stages[current - 1].startedAt;
  return { total, current, stages };
}

export function newSession(n, now) {
  return {
    id: n.sessionId,
    cwd: n.cwd,
    project: n.cwd ? path.basename(n.cwd) : "",
    startedAt: now,
    updatedAt: now,
    status: "running",
    skill: null,
    total: 0,
    current: 0,
    stages: [],
    waiting: null,
    events: [],
    files: [],
  };
}

function toolEvent(n) {
  const t = n.toolName.toLowerCase();
  const i = n.toolInput && typeof n.toolInput === "object" ? n.toolInput : {};
  const file = i.file_path ?? i.filePath ?? i.path ?? i.notebook_path ?? "";
  const failed = n.event === "PostToolUseFailure" || n.toolResponse?.is_error === true || n.toolResponse?.success === false;
  if (["bash", "shell", "powershell", "run_in_terminal", "terminal"].includes(t)) {
    const code = n.toolResponse?.exit_code ?? n.toolResponse?.exitCode;
    return { k: "cmd", text: oneLine(redact(i.command ?? i.cmd ?? "")), ok: failed ? false : code == null ? null : code === 0 };
  }
  if (["write", "edit", "multiedit", "notebookedit", "create", "str_replace", "apply_patch", "create_file", "replace_string_in_file"].includes(t)) {
    return { k: "write", text: oneLine(redact(file || t)), file: file || null, ok: failed ? false : null };
  }
  if (["read", "view", "glob", "grep", "ls", "read_file", "list_dir", "search"].includes(t)) {
    return { k: "read", text: oneLine(redact(file || i.pattern || i.query || t)) };
  }
  if (t === "skill") return { k: "skill", text: oneLine(i.skill ?? i.name ?? i.command ?? "") };
  if (t === "askuserquestion") return { k: "ask", text: oneLine((i.questions ?? []).map((q) => q.question).join(" / ") || "question") };
  return { k: "tool", text: oneLine(n.toolName) };
}

const push = (arr, item, max) => {
  arr.unshift(item);
  if (arr.length > max) arr.length = max;
};

// Apply one hook event to a session state. Returns the new state (the input is not modified).
export function applyEvent(prev, n, { now = Date.now(), entries = null, pluginRoot = "", homeDir = os.homedir(), readFile = (f) => fs.readFileSync(f, "utf8") } = {}) {
  const s = prev ? structuredClone(prev) : newSession(n, now);
  s.updatedAt = now;
  if (n.cwd && !s.cwd) { s.cwd = n.cwd; s.project = path.basename(n.cwd); }

  switch (n.event) {
    case "SessionStart":
      s.status = "running";
      break;
    case "UserPromptSubmit": {
      s.status = "running";
      s.waiting = null;
      const p = String(n.prompt).trim();
      const slash = /^\/([\w:-]+)/.exec(p);
      if (slash) { s.skill = "/" + slash[1]; s.total = 0; s.current = 0; s.stages = []; }
      push(s.events, { at: now, k: "prompt", text: oneLine(redact(slash ? p : "(prompt)"), 80) }, MAX_EVENTS);
      break;
    }
    case "PostToolUse":
    case "PostToolUseFailure": {
      s.status = "running";
      s.waiting = null;
      const ev = toolEvent(n);
      if (ev.k === "skill" && ev.text) { s.skill = ev.text.startsWith("/") ? ev.text : "/" + ev.text; s.total = 0; s.current = 0; s.stages = []; }
      if (ev.k === "ask") { s.status = "waiting"; s.waiting = { since: now, reason: ev.text }; }
      if (ev.file && !s.files.includes(ev.file)) { s.files.unshift(ev.file); if (s.files.length > MAX_FILES) s.files.length = MAX_FILES; }
      const { file, ...stored } = ev;
      push(s.events, { at: now, ...stored }, MAX_EVENTS);
      break;
    }
    case "Notification":
      s.status = "waiting";
      s.waiting = { since: s.waiting?.since ?? now, reason: oneLine(n.message || "needs your input") };
      break;
    case "Stop":
      s.status = "waiting";
      s.waiting = { since: now, reason: "" };
      break;
    case "SessionEnd":
      s.status = "ended";
      s.waiting = null;
      break;
    default:
      break;
  }

  // Stage markers come from the transcript (Claude Code gives its path on every event; Copilot on Stop).
  const list = entries ?? (n.transcript ? readTranscriptTail(n.transcript) : null);
  if (list) {
    const { markers, lastText } = scanTranscript(list);
    const run = latestRun(markers);
    let declared = null;
    if (s.skill) {
      const f = findSkillFile(s.skill, { cwd: s.cwd, pluginRoot, homeDir });
      if (f) { try { declared = stagesFromSkill(readFile(f)); } catch { declared = null; } }
    }
    if (run.length || declared) Object.assign(s, buildStages(run, declared));
    const last = run[run.length - 1];
    const prevMarker = prev?.lastMarker ?? null;
    if (last && (!prevMarker || prevMarker.n !== last.n || prevMarker.total !== last.total || prevMarker.name !== last.name)) {
      push(s.events, { at: last.at ?? now, k: "stage", text: `▶ [${last.n}/${last.total}] ${last.name}` }, MAX_EVENTS);
    }
    s.lastMarker = last ?? prevMarker;
    if (n.event === "Stop" && lastText) s.waiting.reason = oneLine(redact(lastText.split("\n").filter((l) => l.trim()).slice(-1)[0] ?? ""), 200);
  }
  return s;
}

export function sessionFile(h, id) {
  return path.join(sessionsDir(h), `${id}.json`);
}

export function cleanupOld(h, now = Date.now(), days = KEEP_DAYS) {
  let removed = 0;
  try {
    for (const f of fs.readdirSync(sessionsDir(h))) {
      const full = path.join(sessionsDir(h), f);
      if (now - fs.statSync(full).mtimeMs > days * 864e5) { fs.rmSync(full, { force: true }); removed++; }
    }
  } catch { /* nothing to clean */ }
  return removed;
}

export function listSessions(h) {
  try {
    return fs.readdirSync(sessionsDir(h))
      .filter((f) => f.endsWith(".json"))
      .map((f) => readJson(path.join(sessionsDir(h), f)))
      .filter(Boolean)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}
