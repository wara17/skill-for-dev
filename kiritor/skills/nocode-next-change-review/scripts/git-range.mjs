// Shared git range helpers for the kiritor change-review skills (read-only git only).
// Kept identical in nocode-kt-change-review and nocode-next-change-review by a test.
// Exports: WORKTREE, git, detectBase, gitState, resolveRange, changedFiles, readAt.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const WORKTREE = "WORKTREE";

export function git(root, args) {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}
const short = (root, ref) => git(root, ["rev-parse", "--short", ref]).trim();

export function detectBase(root, given) {
  const cands = [];
  if (given) cands.push(given);
  else {
    const head = git(root, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"]);
    if (head) cands.push(head.trim().replace(/^refs\/remotes\//, ""));
    cands.push("origin/main", "main", "origin/master", "master", "origin/develop", "develop");
  }
  for (const c of cands) if (git(root, ["rev-parse", "--verify", "--quiet", `${c}^{commit}`])) return c;
  return null;
}

export function gitState(root, base) {
  const dirty = (git(root, ["status", "--porcelain", "--", "."]) || "").trim().length > 0;
  const mergeBase = base ? (git(root, ["merge-base", base, "HEAD"]) || "").trim() || null : null;
  const ahead = mergeBase ? Number((git(root, ["rev-list", "--count", `${mergeBase}..HEAD`]) || "0").trim()) : 0;
  const branch = (git(root, ["rev-parse", "--abbrev-ref", "HEAD"]) || "").trim();
  return { dirty, mergeBase, ahead, branch };
}

// Returns { mode, from, to, label } or { needsChoice, options } or { error }.
export function resolveRange(root, { mode = "auto", base, commit } = {}) {
  if (git(root, ["rev-parse", "--git-dir"]) === null) return { error: `Not a git repository: ${root}` };
  if (!git(root, ["rev-parse", "--verify", "--quiet", "HEAD"])) return { error: "Repository has no commits yet" };
  if (commit && mode === "auto") mode = "commit";
  const needBase = mode === "branch" || mode === "wip" || mode === "auto";
  const baseRef = needBase ? detectBase(root, base) : null;
  if (needBase && !baseRef) return { error: `Base branch not found${base ? `: ${base}` : " (tried origin/HEAD, main, master, develop)"}. Pass --base <ref>.` };
  const st = gitState(root, baseRef);
  if (mode === "auto") {
    if (st.dirty && st.ahead) return { needsChoice: true, state: st, base: baseRef, options: ["wip", "branch", "wip-only"] };
    if (st.dirty) mode = "wip-only";
    else if (st.ahead) mode = "branch";
    else return { nothing: true, state: st, base: baseRef };
  }
  if (mode === "branch") {
    if (!st.ahead) return { nothing: true, state: st, base: baseRef };
    return { mode, from: st.mergeBase, to: "HEAD", base: baseRef, label: `${baseRef}@${short(root, st.mergeBase)} (merge-base) ↔ HEAD@${short(root, "HEAD")} (${st.ahead} commit${st.ahead > 1 ? "s" : ""})` };
  }
  if (mode === "wip") return { mode, from: st.mergeBase, to: WORKTREE, base: baseRef, label: `${baseRef}@${short(root, st.mergeBase)} (merge-base) ↔ working tree` };
  if (mode === "wip-only") {
    if (!st.dirty) return { nothing: true, state: st };
    return { mode, from: "HEAD", to: WORKTREE, label: `HEAD@${short(root, "HEAD")} ↔ working tree (uncommitted only)` };
  }
  if (mode === "commit") {
    if (!commit) return { error: "--mode commit needs --commit <sha> or <from>..<to>" };
    let from;
    let to;
    if (commit.includes("..")) [from, to] = commit.split(/\.\.\.?/);
    else {
      to = commit;
      from = `${commit}^`;
    }
    for (const r of [from, to]) if (!git(root, ["rev-parse", "--verify", "--quiet", `${r}^{commit}`])) return { error: `Unknown commit: ${r}` };
    return { mode, from, to, label: `${short(root, from)} ↔ ${short(root, to)}` };
  }
  return { error: `Unknown mode: ${mode}` };
}

// Paths are relative to `root`, which may be a subfolder of the repo (monorepo app); changes outside it are left out.
export function changedFiles(root, from, to) {
  const args = ["diff", "--relative", "--name-status", "-M", from];
  if (to !== WORKTREE) args.push(to);
  const out = git(root, args) || "";
  const files = [];
  for (const line of out.split("\n").filter(Boolean)) {
    const parts = line.split("\t");
    const s = parts[0][0];
    if (s === "R" || s === "C") files.push({ status: s, old: parts[1], path: parts[2] });
    else files.push({ status: s, old: s === "A" ? null : parts[1], path: parts[1] });
  }
  if (to === WORKTREE) {
    for (const p of (git(root, ["ls-files", "--others", "--exclude-standard"]) || "").split("\n").filter(Boolean)) {
      if (!files.some((f) => f.path === p)) files.push({ status: "A", old: null, path: p, untracked: true });
    }
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function readAt(root, ref, p) {
  if (!p) return null;
  if (ref === WORKTREE) {
    try {
      return fs.readFileSync(path.join(root, p), "utf8");
    } catch {
      return null;
    }
  }
  return git(root, ["show", `${ref}:./${p}`]);
}
