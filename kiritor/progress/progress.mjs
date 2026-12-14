#!/usr/bin/env node
// Switch and launcher for the kiritor progress dashboard. Runs without the AI, so it costs no tokens.
// The hook writes a small launcher to ~/.kiritor/progress.mjs so you do not need the plugin path:
//   node ~/.kiritor/progress.mjs on | off | status | start | stop | url

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { home, isEnabled, setEnabled, readJson, serverPath, pidAlive, DEFAULT_PORT } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

export function launcherSource(target = path.join(here, "progress.mjs")) {
  return `// written by the kiritor plugin; points at the installed plugin\nimport { main } from ${JSON.stringify(pathToFileURL(target).href)};\nprocess.exitCode = await main(process.argv.slice(2));\n`;
}

// Keep ~/.kiritor/progress.mjs pointing at this plugin copy. Returns true when the file was (re)written.
export function writeLauncher(h, target) {
  const file = path.join(h, "progress.mjs");
  const src = launcherSource(target);
  try {
    if (fs.readFileSync(file, "utf8") === src) return false;
  } catch { /* missing */ }
  fs.mkdirSync(h, { recursive: true });
  fs.writeFileSync(file, src);
  return true;
}

export async function main(args = process.argv.slice(2), { env = process.env, out = console.log, spawnFn = spawn, kill = process.kill.bind(process) } = {}) {
  const h = home(env);
  const cmd = args[0] ?? "status";
  const info = readJson(serverPath(h));
  const running = info && pidAlive(info.pid);
  const url = `http://127.0.0.1:${info?.port ?? DEFAULT_PORT}`;
  switch (cmd) {
    case "on":
      setEnabled(h, true);
      out("kiritor progress: on");
      return 0;
    case "off":
      setEnabled(h, false);
      out("kiritor progress: off (hooks do nothing until you turn it on again)");
      return 0;
    case "status":
      out(`kiritor progress: ${isEnabled(h, env) ? "on" : "off"}${env.KIRITOR_PROGRESS ? ` (KIRITOR_PROGRESS=${env.KIRITOR_PROGRESS})` : ""}`);
      out(`dashboard: ${running ? `running at ${url} (pid ${info.pid})` : "not running"}`);
      out(`data: ${h}`);
      return 0;
    case "url":
      out(url);
      return running ? 0 : 1;
    case "start": {
      if (running) { out(`already running: ${url}`); return 0; }
      const child = spawnFn(process.execPath, [path.join(here, "dashboard.mjs")], { detached: true, stdio: "ignore", env: { ...env, KIRITOR_HOME: h } });
      child.unref?.();
      out(`started: open http://127.0.0.1:${env.KIRITOR_PORT || info?.port || DEFAULT_PORT}`);
      return 0;
    }
    case "stop":
      if (!running) { out("not running"); return 0; }
      try { kill(info.pid); } catch { /* already gone */ }
      fs.rmSync(serverPath(h), { force: true });
      out("stopped");
      return 0;
    default:
      out("usage: node ~/.kiritor/progress.mjs on | off | status | start | stop | url");
      return 2;
  }
}

/* c8 ignore start */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().then((code) => { process.exitCode = code; });
}
/* c8 ignore stop */
