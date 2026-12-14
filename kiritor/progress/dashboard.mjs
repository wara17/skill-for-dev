#!/usr/bin/env node
// kiritor progress dashboard: a tiny local server (no dependencies).
// Serves dashboard.html, the session states as JSON and a Server-Sent Events stream.
// Listens on 127.0.0.1 only. Stops by itself after IDLE_MS without new data and without open pages.
// Usage: node dashboard.mjs   (env: KIRITOR_PORT, KIRITOR_HOME)

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { home, listSessions, isEnabled, setEnabled, sessionFile, serverPath, writeJsonAtomic, readJson, pidAlive, DEFAULT_PORT } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const IDLE_MS = 30 * 60 * 1000;
export const POLL_MS = 1000;

export function snapshot(h, env = process.env) {
  return { enabled: isEnabled(h, env), now: Date.now(), sessions: listSessions(h) };
}

const sig = (snap) => JSON.stringify([snap.enabled, snap.sessions.map((s) => [s.id, s.updatedAt])]);

export function createDashboard({ h = home(), env = process.env, idleMs = IDLE_MS, pollMs = POLL_MS, onIdle = () => {} } = {}) {
  const clients = new Set();
  let last = "";
  let lastActivity = Date.now();
  let port = 0;

  const allowedHost = (req) => {
    const host = String(req.headers.host ?? "");
    return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
  };
  // Custom header + same-origin check: other web pages cannot toggle or delete through the browser.
  const trustedWrite = (req) => {
    if (req.headers["x-kiritor"] !== "1") return false;
    const origin = req.headers.origin;
    return !origin || origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;
  };
  const send = (res, code, type, body) => {
    res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(body);
  };
  const readBody = (req) => new Promise((resolve) => {
    let b = "";
    req.on("data", (c) => { b += c; if (b.length > 1e4) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(b || "{}")); } catch { resolve({}); } });
  });

  const broadcast = (force = false) => {
    const snap = snapshot(h, env);
    const s = sig(snap);
    if (!force && s === last) return false;
    if (s !== last) lastActivity = Date.now();
    last = s;
    const data = `data: ${JSON.stringify(snap)}\n\n`;
    for (const res of clients) res.write(data);
    return true;
  };

  const server = http.createServer(async (req, res) => {
    if (!allowedHost(req)) return send(res, 403, "text/plain", "forbidden");
    const url = new URL(req.url, "http://x");
    if (req.method === "GET" && url.pathname === "/") {
      return send(res, 200, "text/html; charset=utf-8", fs.readFileSync(path.join(here, "dashboard.html")));
    }
    if (req.method === "GET" && url.pathname === "/api/state") {
      return send(res, 200, "application/json", JSON.stringify(snapshot(h, env)));
    }
    if (req.method === "GET" && url.pathname === "/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      res.write(`data: ${JSON.stringify(snapshot(h, env))}\n\n`);
      clients.add(res);
      lastActivity = Date.now();
      req.on("close", () => clients.delete(res));
      return;
    }
    if (req.method === "POST" && (url.pathname === "/api/toggle" || url.pathname === "/api/dismiss")) {
      if (!trustedWrite(req)) return send(res, 403, "text/plain", "forbidden");
      const body = await readBody(req);
      if (url.pathname === "/api/toggle") setEnabled(h, body.enabled !== false);
      else if (typeof body.id === "string" && /^[\w.-]+$/.test(body.id)) fs.rmSync(sessionFile(h, body.id), { force: true });
      broadcast(true);
      return send(res, 200, "application/json", JSON.stringify({ ok: true }));
    }
    return send(res, 404, "text/plain", "not found");
  });

  const timer = setInterval(() => {
    broadcast();
    for (const res of clients) res.write(": ping\n\n");
    if (clients.size === 0 && Date.now() - lastActivity > idleMs) onIdle();
  }, pollMs);
  timer.unref();

  return {
    server,
    clients,
    broadcast,
    listen(p = DEFAULT_PORT, tries = 10) {
      return new Promise((resolve, reject) => {
        const attempt = (cur, left) => {
          server.once("error", (e) => (e.code === "EADDRINUSE" && left > 0 ? attempt(cur + 1, left - 1) : reject(e)));
          server.listen(cur, "127.0.0.1", () => {
            port = server.address().port;
            resolve(port);
          });
        };
        attempt(p, tries);
      });
    },
    close() {
      clearInterval(timer);
      for (const res of clients) res.end();
      return new Promise((r) => server.close(() => r()));
    },
    get port() { return port; },
  };
}

export async function main(env = process.env) {
  const h = home(env);
  const info = readJson(serverPath(h));
  // another dashboard already serves this home: do not start a second one
  if (info && info.pid !== process.pid && info.port && pidAlive(info.pid)) return { d: null, port: info.port, existing: true };
  const d = createDashboard({
    h,
    env,
    onIdle: () => {
      try { if (readJson(serverPath(h))?.pid === process.pid) fs.rmSync(serverPath(h), { force: true }); } catch { /* ignore */ }
      process.exit(0);
    },
  });
  const port = await d.listen(Number(env.KIRITOR_PORT) || info?.port || DEFAULT_PORT);
  writeJsonAtomic(serverPath(h), { pid: process.pid, port, startedAt: Date.now() });
  return { d, port };
}

/* c8 ignore start */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().then(({ port, existing }) => {
    if (process.stdout.isTTY) console.log(`kiritor progress: http://127.0.0.1:${port}${existing ? " (already running)" : ""}`);
    if (existing) process.exit(0);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
/* c8 ignore stop */
