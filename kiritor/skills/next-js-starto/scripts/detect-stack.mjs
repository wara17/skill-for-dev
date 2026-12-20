#!/usr/bin/env node
// Read-only scan of a Next.js repo. Prints facts for the Stack Decision table.
// Usage: node detect-stack.mjs [projectRoot] [--json]
// Never prints secret values: for .env files it reports variable NAMES only.
// Also importable: detectStack(root) → result object, formatText(result) → markdown.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lockedVersion } from "./next-upgrade.mjs";
import { NEXT } from "./next-rules.mjs";
import { parse, cmp } from "./versions.mjs";
import { NEXT_GATES, REACT_GATES, nextEra, starterSupport } from "./next-gates.mjs";

const IGNORE = new Set(["node_modules", ".next", ".git", "dist", "build", "out", "coverage", ".turbo", ".vercel"]);
const CODE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
export const MAX_FILES = 5000;

export function stripJsonComments(t) {
  return t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1").replace(/,\s*([}\]])/g, "$1");
}

const shortList = (arr, n = 5) => (arr.length > n ? [...arr.slice(0, n), `…(+${arr.length - n})`] : arr);

export function detectStack(rootArg = ".", { maxFiles = MAX_FILES } = {}) {
  const root = path.resolve(rootArg);
  const exists = (p) => fs.existsSync(path.join(root, p));
  const readText = (p) => {
    try { return fs.readFileSync(path.join(root, p), "utf8"); } catch { return null; }
  };
  const readJson = (p) => {
    const t = readText(p);
    if (t == null) return null;
    try { return JSON.parse(t); } catch {
      // tsconfig allows comments and trailing commas
      try { return JSON.parse(stripJsonComments(t)); } catch { return null; }
    }
  };

  const pkg = readJson("package.json");
  if (!pkg) {
    return { root, error: "package.json not found or unreadable", emptyProject: true, files: fs.existsSync(root) ? fs.readdirSync(root).filter((f) => !f.startsWith(".")) : [] };
  }
  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  const ver = (name) => deps[name] ?? null;
  const has = (name) => name in deps;
  const anyOf = (names) => names.filter(has);

  // ---------- walk source files ----------
  const files = [];
  (function walk(dir) {
    if (files.length >= maxFiles) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (IGNORE.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (CODE_EXT.has(path.extname(e.name))) files.push(full);
    }
  })(root);
  const rel = (f) => path.relative(root, f).split(path.sep).join("/");

  const counters = {
    useClient: 0,
    antdDirectImports: [],
    uiEntryImports: [],
    axiosCreate: [],
    fetchInUseEffect: [],
    queryClientProvider: [],
    configProvider: [],
    antdRegistry: [],
    appUseApp: 0,
    staticAntdMessage: [],
    tokenInWebStorage: [],
    serverActions: [],
    serverOnlyImports: 0,
    routeHandlers: [],
    zodSchemas: 0,
    cnUtil: [],
    iframes: [],
    postMessageStar: [],
    messageListenerNoOriginCheck: [],
    parentWindowUse: [],
    testFiles: 0,
  };


  for (const f of files) {
    let src;
    try { src = fs.readFileSync(f, "utf8"); } catch { continue; }
    const r = rel(f);
    const head = src.slice(0, 300);
    if (/^\s*(['"])use client\1/m.test(head)) counters.useClient++;
    if (/^\s*(['"])use server\1/m.test(head)) counters.serverActions.push(r);
    if (/from\s+['"]antd['"]/.test(src) && !/^(src\/)?ui\//.test(r)) counters.antdDirectImports.push(r);
    if (/from\s+['"](@\/ui|@\/components\/ui|~\/ui)(\/[^'"]*)?['"]/.test(src)) counters.uiEntryImports.push(r);
    if (/axios\.create\s*\(/.test(src)) counters.axiosCreate.push(r);
    if (/useEffect\s*\(\s*(async\s*)?\(\)\s*=>\s*\{[\s\S]{0,400}?(\bfetch\s*\(|\baxios\b|\.(get|post|put|patch|delete)\s*\()/.test(src)) counters.fetchInUseEffect.push(r);
    if (/QueryClientProvider/.test(src) && /<QueryClientProvider/.test(src)) counters.queryClientProvider.push(r);
    if (/<ConfigProvider/.test(src)) counters.configProvider.push(r);
    if (/<AntdRegistry/.test(src)) counters.antdRegistry.push(r);
    if (/App\.useApp\s*\(/.test(src)) counters.appUseApp++;
    if (/\b(message|notification|Modal)\.(success|error|info|warning|open|confirm)\s*\(/.test(src) && /from\s+['"]antd['"]/.test(src) && !/useApp/.test(src)) counters.staticAntdMessage.push(r);
    if (/(localStorage|sessionStorage)\.(setItem|getItem)\s*\(\s*[^)]*(token|jwt|auth)/i.test(src)) counters.tokenInWebStorage.push(r);
    if (/import\s+['"]server-only['"]/.test(src)) counters.serverOnlyImports++;
    if (/(^|\/)route\.(ts|js)$/.test(r) && /(^|\/)app\//.test(r)) counters.routeHandlers.push(r);
    counters.zodSchemas += (src.match(/\bz\.object\s*\(/g) ?? []).length;
    if (/export\s+function\s+cn\s*\(/.test(src)) counters.cnUtil.push(r);
    if (/<iframe\b/i.test(src)) counters.iframes.push(r);
    if (/postMessage\s*\([^)]*,\s*['"`]\*['"`]/.test(src)) counters.postMessageStar.push(r);
    if (/addEventListener\s*\(\s*['"]message['"]/.test(src) && !/\.origin\b/.test(src)) counters.messageListenerNoOriginCheck.push(r);
    if (/window\.(parent|top)\b/.test(src)) counters.parentWindowUse.push(r);
    if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(r)) counters.testFiles++;
  }

  // ---------- structure ----------
  const appDir = ["src/app", "app"].find(exists) ?? null;
  const pagesDir = ["src/pages", "pages"].find(exists) ?? null;
  const srcDir = exists("src");
  const topSrc = srcDir ? fs.readdirSync(path.join(root, "src"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  const proxyFile = ["src/proxy.ts", "proxy.ts", "src/proxy.js", "proxy.js"].find(exists) ?? null;
  const middlewareFile = ["src/middleware.ts", "middleware.ts", "src/middleware.js", "middleware.js"].find(exists) ?? null;
  const lockfile = [["pnpm-lock.yaml", "pnpm"], ["yarn.lock", "yarn"], ["bun.lockb", "bun"], ["bun.lock", "bun"], ["package-lock.json", "npm"]].find(([f]) => exists(f));
  const tsconfig = readJson("tsconfig.json");
  const nextConfig = ["next.config.ts", "next.config.mjs", "next.config.js"].find(exists) ?? null;
  const nextConfigText = nextConfig ? readText(nextConfig) ?? "" : "";

  // ---------- monorepo ----------
  const workspaces = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages ?? [];
  const isMonorepo = workspaces.length > 0 || exists("pnpm-workspace.yaml") || exists("turbo.json") || exists("nx.json") || exists("lerna.json");
  const nextApps = [];
  if (isMonorepo) {
    for (const base of ["apps", "packages", "services", "frontends"]) {
      const dir = path.join(root, base);
      if (!fs.existsSync(dir)) continue;
      for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!d.isDirectory()) continue;
        const pj = readJson(`${base}/${d.name}/package.json`);
        const all = { ...(pj?.dependencies ?? {}), ...(pj?.devDependencies ?? {}) };
        if (all.next) nextApps.push({ path: `${base}/${d.name}`, next: all.next, name: pj.name ?? d.name });
      }
    }
  }

  // ---------- micro-frontend signals ----------
  const cfg = nextConfigText;
  const externalRewrites = (cfg.match(/destination\s*:\s*[`'"](https?:\/\/|\$\{)[^`'"]*[`'"]/g) ?? []).length;
  const mfe = {
    externalRewrites,                                   // multi-zones host routing paths to other apps
    assetPrefix: /assetPrefix\s*:/.test(cfg),           // multi-zones child zone
    basePath: (cfg.match(/basePath\s*:\s*[`'"]([^`'"]+)/) ?? [])[1] ?? null,
    serverActionsAllowedOrigins: /allowedOrigins/.test(cfg),
    frameHeaders: /frame-ancestors|X-Frame-Options/i.test(cfg) || /frame-ancestors|X-Frame-Options/i.test(readText("src/proxy.ts") ?? readText("proxy.ts") ?? readText("src/middleware.ts") ?? readText("middleware.ts") ?? ""),
    iframes: counters.iframes,
    usesWindowParent: counters.parentWindowUse,
    moduleFederation: anyOf(["@module-federation/nextjs-mf", "@module-federation/enhanced", "@originjs/vite-plugin-federation"]),
    singleSpa: anyOf(["single-spa", "single-spa-react"]),
  };
  const mfeRoles = [];
  if (mfe.externalRewrites > 0) mfeRoles.push("multi-zones host (rewrites paths to other apps)");
  if (mfe.assetPrefix) mfeRoles.push("multi-zones zone (assetPrefix)");
  if (mfe.iframes.length) mfeRoles.push("iframe host (embeds other apps)");
  if (mfe.usesWindowParent.length) mfeRoles.push("iframe child (talks to window.parent)");
  if (mfe.moduleFederation.length) mfeRoles.push("module federation");
  if (mfe.singleSpa.length) mfeRoles.push("single-spa");

  // env var NAMES only
  const envFiles = fs.readdirSync(root).filter((f) => /^\.env/.test(f));
  const publicSecretLike = [];
  for (const f of envFiles) {
    for (const line of (readText(f) ?? "").split(/\r?\n/)) {
      const m = line.match(/^\s*(NEXT_PUBLIC_[A-Z0-9_]*(SECRET|PRIVATE|PASSWORD|TOKEN|API_KEY)[A-Z0-9_]*)\s*=/);
      if (m) publicSecretLike.push(`${f}: ${m[1]}`);
    }
  }

  // ---------- unit test runner (e2e tools do not count) ----------
  const CONFIG_EXT = ["ts", "mts", "cts", "js", "mjs", "cjs"];
  const vitestConfig = CONFIG_EXT.map((e) => `vitest.config.${e}`).find(exists) ?? null;
  const jestConfig = [...CONFIG_EXT.map((e) => `jest.config.${e}`), "jest.config.json"].find(exists) ?? null;
  const usesVitest = has("vitest") || !!vitestConfig;
  const usesJest = has("jest") || !!jestConfig || pkg.jest != null;
  const unitRunner = usesVitest && usesJest ? "both" : usesVitest ? "vitest" : usesJest ? "jest" : null;
  const runnerConfigText = [vitestConfig, jestConfig].filter(Boolean).map(readText).join("\n") + JSON.stringify(pkg.jest ?? {});
  const testRunner = {
    unit: unitRunner,
    config: vitestConfig ?? jestConfig ?? (pkg.jest ? "package.json#jest" : null),
    coverageGate: /thresholds\s*:|coverageThreshold/.test(runnerConfigText),
    e2e: anyOf(["@playwright/test", "cypress"]),
    testFiles: counters.testFiles,
  };

  // ---------- versions: installed (lockfile) over declared range ----------
  let lock = null;
  if (lockfile?.[0] === "package-lock.json") lock = { kind: "npm", json: readJson("package-lock.json") };
  else if (lockfile && lockfile[0] !== "bun.lockb") lock = { kind: lockfile[1], text: readText(lockfile[0]) };
  const versionOf = (name) => {
    const declared = ver(name);
    const installed = lockedVersion(lock, name);
    const p = parse(installed || declared || "");
    return { declared, installed, effective: p ? `${p.major}.${p.minor ?? 0}` : "", from: installed ? lockfile[0] : declared ? "package.json range" : "" };
  };
  const nextV = versionOf("next");
  const reactV = versionOf("react");
  const nodeSources = [pkg.engines?.node && `engines ${pkg.engines.node}`, exists(".nvmrc") && `.nvmrc ${readText(".nvmrc").trim()}`, exists(".node-version") && `.node-version ${readText(".node-version").trim()}`].filter(Boolean);
  const nextMajor = parse(nextV.effective)?.major;
  const req = nextMajor ? NEXT[Math.min(Math.max(nextMajor, 13), 16)] : null;
  const gateOpen = (g, v) => (v ? cmp(v, g.since) >= 0 && (!g.until || cmp(v, g.until) < 0) : null);
  const versions = {
    next: nextV, react: reactV, node: nodeSources,
    era: nextEra(cmp, nextV.effective),
    unknown: !nextV.effective,
    beyondTable: !!nextMajor && nextMajor > 16,
    requires: req ? { node: req.node, react: req.react } : null,
    gates: NEXT_GATES.map((g) => ({ ...g, open: gateOpen(g, nextV.effective) })),
    reactGates: REACT_GATES.map((g) => ({ ...g, open: gateOpen(g, reactV.effective) })),
    starterCode: starterSupport(cmp, nextV.effective, reactV.effective),
  };

  const aiFiles = ["AGENTS.md", "CLAUDE.md", ".github/copilot-instructions.md", "docs/codebase/STRUCTURE.md", "docs/codebase/CODEBASE.md", "docs/conventions/stack-decisions.md"].filter(exists);
  const eslintConfig = ["eslint.config.mjs", "eslint.config.js", "eslint.config.ts", ".eslintrc.json", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc"].find(exists) ?? null;

  return {
    root,
    project: {
      name: pkg.name ?? null,
      packageManager: lockfile?.[1] ?? "unknown",
      scripts: Object.keys(pkg.scripts ?? {}),
      next: ver("next"), react: ver("react"), typescript: ver("typescript"),
      tsStrict: tsconfig?.compilerOptions?.strict ?? null,
      pathAlias: tsconfig?.compilerOptions?.paths ? Object.keys(tsconfig.compilerOptions.paths) : [],
      sourceFiles: files.length,
    },
    versions,
    structure: {
      router: appDir && pagesDir ? "both (mid-migration)" : appDir ? "app" : pagesDir ? "pages" : "none",
      appDir, pagesDir, srcDir, srcFolders: topSrc,
      proxyFile, middlewareFile, nextConfig,
      cacheComponents: /cacheComponents\s*:\s*true/.test(nextConfigText),
    },
    ui: {
      libraries: anyOf(["antd", "@mui/material", "@chakra-ui/react", "@mantine/core", "tailwindcss", "@radix-ui/react-slot", "@headlessui/react", "styled-components", "@emotion/react"]),
      shadcn: exists("components.json"),
      antd: has("antd") ? {
        version: ver("antd"),
        nextjsRegistry: ver("@ant-design/nextjs-registry"),
        directImportFiles: counters.antdDirectImports.length,
        uiEntryImportFiles: counters.uiEntryImports.length,
        configProvider: counters.configProvider,
        antdRegistry: counters.antdRegistry,
        usesAppUseApp: counters.appUseApp > 0,
        staticMessageCalls: shortList(counters.staticAntdMessage),
      } : null,
      cnUtil: counters.cnUtil,
      uiEntryImportFiles: counters.uiEntryImports.length,
    },
    data: {
      httpClients: anyOf(["axios", "ky", "ofetch", "@apollo/client", "graphql-request", "urql"]),
      axiosInstances: counters.axiosCreate,
      serverState: anyOf(["@tanstack/react-query", "swr"]),
      tanstackVersion: ver("@tanstack/react-query"),
      queryClientProvider: counters.queryClientProvider,
      fetchInUseEffect: shortList(counters.fetchInUseEffect),
      fetchInUseEffectCount: counters.fetchInUseEffect.length,
      routeHandlers: shortList(counters.routeHandlers, 8),
      serverActionFiles: shortList(counters.serverActions, 8),
      useClientFiles: counters.useClient,
    },
    forms: anyOf(["react-hook-form", "formik", "@tanstack/react-form"]),
    validation: anyOf(["zod", "yup", "valibot", "joi"]),
    zodObjectCount: counters.zodSchemas,
    clientState: anyOf(["zustand", "@reduxjs/toolkit", "redux", "jotai", "recoil", "valtio", "mobx"]),
    auth: {
      libraries: anyOf(["next-auth", "@auth/core", "better-auth", "@clerk/nextjs", "iron-session", "jose", "@supabase/ssr", "@kinde-oss/kinde-auth-nextjs"]),
      usesServerOnly: counters.serverOnlyImports > 0 || has("server-only"),
    },
    testing: anyOf(["jest", "vitest", "@playwright/test", "cypress", "@testing-library/react", "msw"]),
    testRunner,
    tooling: { eslintConfig, prettier: has("prettier") || exists(".prettierrc") || exists(".prettierrc.json"), biome: has("@biomejs/biome") },
    aiFiles,
    monorepo: { isMonorepo, workspaces, nextApps },
    mfe: { roles: mfeRoles, ...mfe },
    risks: {
      tokenInWebStorage: shortList(counters.tokenInWebStorage),
      publicEnvLooksSecret: publicSecretLike,
      multipleAxiosInstances: counters.axiosCreate.length > 1,
      mixedAntdImportStyle: counters.antdDirectImports.length > 0 && counters.uiEntryImports.length > 0,
      antdWithCacheComponents: has("antd") && /cacheComponents\s*:\s*true/.test(nextConfigText),
      postMessageWildcard: shortList(counters.postMessageStar),
      messageListenerWithoutOriginCheck: shortList(counters.messageListenerNoOriginCheck),
      iframeChildWithoutFrameAncestors: counters.parentWindowUse.length > 0 && !mfe.frameHeaders,
      multiZonesWithoutAllowedOrigins: (externalRewrites > 0 || mfe.assetPrefix) && counters.serverActions.length > 0 && !mfe.serverActionsAllowedOrigins,
      middlewareOnNext16: !!middlewareFile && /^[\^~]?(1[6-9]|[2-9]\d)/.test(ver("next") ?? ""),
    },
  };
}

export function formatText(result) {
  if (result.emptyProject) {
    return `# Stack scan\n\n- root: ${result.root}\n- package.json: NOT FOUND → treat as a new/empty project\n- top-level entries: ${result.files.join(", ") || "(none)"}`;
  }
  const j = (v) => (Array.isArray(v) ? (v.length ? v.join(", ") : "-") : v ?? "-");
  const p = result.project, s = result.structure, u = result.ui, d = result.data, k = result.risks;
  const lines = [
    `# Stack scan: ${p.name ?? "(unnamed)"}`,
    "",
    `- next ${j(p.next)} · react ${j(p.react)} · typescript ${j(p.typescript)} (strict: ${j(p.tsStrict)}) · pm: ${p.packageManager}`,
    "",
    "## Versions",
    `- next ${result.versions.next.installed || result.versions.next.declared || "?"} (${result.versions.next.from || "not found"}) · react ${result.versions.react.installed || result.versions.react.declared || "?"} (${result.versions.react.from || "not found"}) · ${result.versions.era}`,
    result.versions.unknown ? "- ⚠️ Next version not found (no `next` dependency, or `latest`/workspace range): ask the user before choosing version-gated rules" : null,
    result.versions.beyondTable ? "- ⚠️ newer than this skill's gate table (16): read the release notes for the newer majors" : null,
    result.versions.requires ? `- needs Node ≥ ${result.versions.requires.node}, React ≥ ${result.versions.requires.react} (App Router) · Node in repo: ${j(result.versions.node)}` : null,
    `- starter code: ${result.versions.starterCode}`,
    ...result.versions.gates.map((g) => `- ${g.open === null ? "❔" : g.open ? "✅" : "⛔"} ${g.feature} (Next ${g.since})`),
    ...result.versions.reactGates.map((g) => `- ${g.open === null ? "❔" : g.open ? "✅" : "⛔"} ${g.feature} (React ${g.since}${g.until ? `–<${g.until}` : "+"})`),
    "",
    `- scripts: ${j(p.scripts)}`,
    `- router: ${s.router} (app: ${j(s.appDir)}, pages: ${j(s.pagesDir)}) · src/: ${s.srcDir ? j(s.srcFolders) : "no"}`,
    `- proxy.ts: ${j(s.proxyFile)} · middleware: ${j(s.middlewareFile)} · cacheComponents: ${s.cacheComponents}`,
    `- UI: ${j(u.libraries)}${u.shadcn ? " + shadcn (components.json)" : ""}`,
    u.antd ? `  - antd ${u.antd.version}, registry ${j(u.antd.nextjsRegistry)}, direct-import files ${u.antd.directImportFiles}, @/ui-import files ${u.antd.uiEntryImportFiles}, ConfigProvider in ${j(u.antd.configProvider)}, App.useApp: ${u.antd.usesAppUseApp}, static message/modal calls: ${j(u.antd.staticMessageCalls)}` : null,
    `- HTTP: ${j(d.httpClients)} · axios.create in: ${j(d.axiosInstances)}`,
    `- server state: ${j(d.serverState)} · QueryClientProvider in: ${j(d.queryClientProvider)} · fetch-in-useEffect files: ${d.fetchInUseEffectCount}`,
    `- route handlers: ${j(d.routeHandlers)} · "use server" files: ${j(d.serverActionFiles)} · "use client" files: ${d.useClientFiles}`,
    `- forms: ${j(result.forms)} · validation: ${j(result.validation)} · client state: ${j(result.clientState)}`,
    `- auth: ${j(result.auth.libraries)} · server-only used: ${result.auth.usesServerOnly}`,
    `- unit test runner: ${result.testRunner.unit ?? "none → ask: vitest (recommended) or jest"}${result.testRunner.config ? ` (${result.testRunner.config})` : ""} · coverage gate set: ${result.testRunner.coverageGate} · test files: ${result.testRunner.testFiles} · e2e: ${j(result.testRunner.e2e)}`,
    `- testing libs: ${j(result.testing)} · eslint: ${j(result.tooling.eslintConfig)} · prettier: ${result.tooling.prettier} · biome: ${result.tooling.biome}`,
    `- existing AI files: ${j(result.aiFiles)}`,
    `- monorepo: ${result.monorepo.isMonorepo ? `yes, Next apps: ${result.monorepo.nextApps.map((a) => `${a.path} (next ${a.next})`).join(", ") || "none found under apps/ packages/"} → run this skill per app` : "no"}`,
    `- micro-frontend: ${result.mfe.roles.length ? result.mfe.roles.join("; ") : "none detected"}${result.mfe.basePath ? ` · basePath ${result.mfe.basePath}` : ""} · iframe files: ${j(result.mfe.iframes)} · frame-ancestors/X-Frame-Options set: ${result.mfe.frameHeaders}`,
    "",
    "## Risks",
    `- token in localStorage/sessionStorage: ${j(k.tokenInWebStorage)}`,
    `- NEXT_PUBLIC_ vars that look secret: ${j(k.publicEnvLooksSecret)}`,
    `- multiple axios instances: ${k.multipleAxiosInstances}`,
    `- mixed antd import style: ${k.mixedAntdImportStyle}`,
    `- postMessage with "*" target: ${j(k.postMessageWildcard)}`,
    `- "message" listener without origin check: ${j(k.messageListenerWithoutOriginCheck)}`,
    `- iframe child without frame-ancestors header: ${k.iframeChildWithoutFrameAncestors}`,
    `- multi-zones + Server Actions without allowedOrigins: ${k.multiZonesWithoutAllowedOrigins}`,
    `- middleware file on Next 16+: ${k.middlewareOnNext16}`,
    `- antd with cacheComponents on (build breaks): ${k.antdWithCacheComponents}`,
  ].filter((l) => l !== null);
  return lines.join("\n");
}

export function main(argv = process.argv.slice(2), log = console.log) {
  const asJson = argv.includes("--json");
  const root = argv.find((a) => !a.startsWith("--")) ?? ".";
  const result = detectStack(root);
  log(asJson ? JSON.stringify(result, null, 2) : formatText(result));
  return result;
}

const invokedDirectly = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) main();
