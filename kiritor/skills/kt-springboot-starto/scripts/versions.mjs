// Version helpers shared by nocode-kt-upgrade-plan and nocode-next-upgrade-plan (identical copies, checked by a test).
// parse / cmp / line compare loose versions ("3.2.1", "v18.17", "2022.0.4", "15.0.0-rc.1"); satisfies() handles npm
// ranges (^ ~ >= < = x * hyphen ||); fetchText() reads a URL with curl (honours the proxy settings), or returns null.
import { execFileSync } from "node:child_process";

export function parse(v) {
  const m = /(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(?:[-.]?([0-9A-Za-z.-]+))?/.exec(String(v ?? "").trim().replace(/^[v=]+/, ""));
  if (!m) return null;
  const n = (s) => (s === undefined || s === "x" || s === "*" ? null : Number(s));
  return { major: Number(m[1]), minor: n(m[2]), patch: n(m[3]), pre: /^\d|^(release|final|ga)$/i.test(m[4] || "") ? "" : m[4] || "" };
}

export function cmp(a, b) {
  const x = typeof a === "string" ? parse(a) : a;
  const y = typeof b === "string" ? parse(b) : b;
  if (!x || !y) return 0;
  for (const k of ["major", "minor", "patch"]) {
    const d = (x[k] ?? 0) - (y[k] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  if (x.pre && !y.pre) return -1;
  if (!x.pre && y.pre) return 1;
  return x.pre < y.pre ? -1 : x.pre > y.pre ? 1 : 0;
}

// "3.2.5" → "3.2"; "15.1.0" → "15" when majorOnly.
export function line(v, majorOnly = false) {
  const p = parse(v);
  if (!p) return "";
  return majorOnly ? String(p.major) : `${p.major}.${p.minor ?? 0}`;
}

function comparator(c, v) {
  const m = /^(\^|~|>=|<=|>|<|=)?\s*(.+)$/.exec(c.trim());
  const op = m[1] || "";
  const p = parse(m[2]);
  if (!p) return true;
  const lo = { major: p.major, minor: p.minor ?? 0, patch: p.patch ?? 0, pre: p.pre };
  const bump = (k) => (k === "major" ? { major: p.major + 1, minor: 0, patch: 0, pre: "0" } : { major: p.major, minor: (p.minor ?? 0) + 1, patch: 0, pre: "0" });
  if (op === ">=") return cmp(v, lo) >= 0;
  if (op === ">") return cmp(v, lo) > 0;
  if (op === "<=") return cmp(v, lo) <= 0;
  if (op === "<") return cmp(v, lo) < 0;
  if (op === "^") {
    const hi = p.major > 0 || p.minor === null ? bump("major") : p.minor > 0 || p.patch === null ? bump("minor") : { ...lo, patch: lo.patch + 1, pre: "0" };
    return cmp(v, lo) >= 0 && cmp(v, hi) < 0;
  }
  if (op === "~") return cmp(v, lo) >= 0 && cmp(v, p.minor === null ? bump("major") : bump("minor")) < 0;
  // plain or "=": partial versions act like x-ranges
  if (p.minor === null) return v.major === p.major;
  if (p.patch === null) return v.major === p.major && v.minor === p.minor;
  return cmp(v, lo) === 0;
}

export function satisfies(version, range) {
  const v = parse(version);
  if (!v) return false;
  const r = String(range ?? "").trim();
  if (!r || r === "*" || r === "x" || r === "latest") return true;
  return r.split("||").some((part) => {
    const s = part.trim();
    if (!s || s === "*") return true;
    const h = /^(\S+)\s+-\s+(\S+)$/.exec(s);
    if (h) return comparator(`>=${h[1]}`, v) && comparator(parse(h[2]).patch === null ? `<${parse(h[2]).major}.${(parse(h[2]).minor ?? -1) + 1}` : `<=${h[2]}`, v);
    return s.replace(/(>=|<=|>|<|=|\^|~)\s+/g, "$1").split(/\s+/).every((c) => comparator(c, v));
  });
}

export function fetchText(url, timeoutSec = 15) {
  try {
    return execFileSync("curl", ["-fsSL", "--max-time", String(timeoutSec), url], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 32 * 1024 * 1024 });
  } catch {
    return null;
  }
}
