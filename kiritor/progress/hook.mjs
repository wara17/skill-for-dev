#!/usr/bin/env node
// kiritor progress hook. Claude Code / Copilot CLI run this on SessionStart, UserPromptSubmit,
// PostToolUse, PostToolUseFailure, Notification, Stop and SessionEnd (see ../hooks/hooks.json).
// Rules: never print anything (stdout of some events goes into the model's context = tokens),
// always exit 0 (exit 2 can block a tool or force the agent to continue), finish fast.

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  home, isEnabled, normalize, applyEvent, readJson, writeJsonAtomic, sessionFile, cleanupOld, serverPath, pidAlive,
} from "./lib.mjs";
import { writeLauncher } from "./progress.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const HARD_LIMIT_MS = 1500;

export function readStdin(stream = process.stdin, limitMs = 1000) {
  return new Promise((resolve) => {
    let data = "";
    const done = () => resolve(data);
    const t = setTimeout(done, limitMs);
    stream.setEncoding?.("utf8");
    stream.on("data", (c) => { data += c; if (data.length > 1e6) { clearTimeout(t); done(); } });
    stream.on("end", () => { clearTimeout(t); done(); });
    stream.on("error", () => { clearTimeout(t); done(); });
  });
}

// Start the dashboard in the background if it is not running. Never waits for it.
export function ensureServer(h, { spawnFn = spawn, env = process.env } = {}) {
  if (env.KIRITOR_PROGRESS_SERVER === "0") return false;
  const info = readJson(serverPath(h));
  if (info && pidAlive(info.pid)) return false;
  const child = spawnFn(process.execPath, [path.join(here, "dashboard.mjs")], {
    detached: true,
    stdio: "ignore",
    env: { ...env, KIRITOR_HOME: h },
  });
  child.unref?.();
  // claim the slot right away so the next event does not start a second server
  if (child.pid) writeJsonAtomic(serverPath(h), { pid: child.pid, port: null, startedAt: Date.now() });
  return true;
}

export async function run(raw, { env = process.env, now = Date.now(), spawnFn = spawn } = {}) {
  const h = home(env);
  if (!isEnabled(h, env)) return "disabled";
  let payload;
  try { payload = JSON.parse(raw); } catch { return "bad-input"; }
  const n = normalize(payload);
  if (!n.event) return "no-event";
  const file = sessionFile(h, n.sessionId);
  const next = applyEvent(readJson(file), n, { now, pluginRoot: path.dirname(here) });
  writeJsonAtomic(file, next);
  if (n.event === "SessionStart") {
    cleanupOld(h, now);
    writeLauncher(h, path.join(here, "progress.mjs"));
  }
  // the server stops itself when idle; bring it back when work starts again
  if (n.event === "SessionStart" || n.event === "UserPromptSubmit") ensureServer(h, { spawnFn, env });
  return "ok";
}

/* c8 ignore start */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const kill = setTimeout(() => process.exit(0), HARD_LIMIT_MS);
  readStdin()
    .then((raw) => run(raw))
    .catch(() => {})
    .finally(() => { clearTimeout(kill); process.exit(0); });
}
/* c8 ignore stop */
