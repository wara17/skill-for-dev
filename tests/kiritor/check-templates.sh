#!/usr/bin/env bash
# End-to-end check of next-js-starto starter templates in a fresh Next.js app.
# Scaffolds Next, copies every template + test, then runs:
#   typecheck → lint → test:coverage (gate 95%) → build
# Usage: [RUNNER=vitest|jest] tests/kiritor/check-templates.sh [workdir]   (needs network for npm)
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
T="$REPO/kiritor/skills/next-js-starto/assets/templates"
WORK="${1:-$(mktemp -d)}"
APP="$WORK/app"
NEXT_VERSION="${NEXT_VERSION:-16.5.1}"
RUNNER="${RUNNER:-vitest}"

echo "› scaffold Next $NEXT_VERSION in $APP (runner: $RUNNER)"
rm -rf "$APP"; mkdir -p "$WORK"
npx -y "create-next-app@$NEXT_VERSION" "$APP" --ts --eslint --app --src-dir --no-tailwind --no-react-compiler \
  --import-alias "@/*" --use-npm --skip-install --disable-git --yes >/dev/null

cd "$APP"
echo "› copy templates"
mkdir -p src/ui src/test
for d in config lib features app; do cp -R "$T/$d" src/; done
cp "$T"/ui/antd/* src/ui/
if [ "$RUNNER" = jest ]; then
  cp "$T/testing/jest.config.mjs" "$T/testing/jest.setup.ts" .
else
  cp "$T/testing/vitest.config.mts" "$T/testing/vitest.setup.ts" .
fi
cp "$T/testing/test/render.tsx" src/test/
cp "$T/eslint/boundaries.mjs" eslint-boundaries.mjs
rm -f src/app/page.module.css

cat > src/app/layout.tsx <<'TSX'
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "@/lib/query/QueryProvider";
import { AntdProvider } from "@/ui/AntdProvider";

export const metadata: Metadata = { title: "next-js-starto template check" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AntdProvider>
          <QueryProvider>{children}</QueryProvider>
        </AntdProvider>
      </body>
    </html>
  );
}
TSX
cat > src/app/page.tsx <<'TSX'
import Link from "next/link";

export default function Home() {
  return <Link href="/example-items">Example items</Link>;
}
TSX
cat > src/app/page.test.tsx <<'TSX'
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("home page", () => {
  it("links to the example feature", () => {
    render(<Home />);
    expect(screen.getByRole("link", { name: "Example items" })).toHaveAttribute("href", "/example-items");
  });
});
TSX

if [ "$RUNNER" = jest ]; then node "$REPO/kiritor/skills/next-js-starto/scripts/vitest-to-jest.mjs" src >/dev/null; fi

# antd needs cacheComponents off (see references/ui/adapters/antd.md)
cat > next.config.ts <<'TS'
import type { NextConfig } from "next";

const nextConfig: NextConfig = { cacheComponents: false, partialPrefetching: false };

export default nextConfig;
TS

# ESLint: add boundaries + ignore coverage output
node - <<'JS'
const fs = require("fs");
let s = fs.readFileSync("eslint.config.mjs", "utf8");
s = s.replace(/(import nextTs[^\n]*\n)/, '$1import boundaries from "./eslint-boundaries.mjs";\n');
s = s.replace(/(\.\.\.nextTs,\n)/, "$1  ...boundaries,\n");
s = s.replace(/("next-env\.d\.ts",\n)/, '$1    "coverage/**",\n');
fs.writeFileSync("eslint.config.mjs", s);
JS

RUNNER="$RUNNER" node - <<'JS'
const fs = require("fs");
const p = JSON.parse(fs.readFileSync("package.json", "utf8"));
const jest = process.env.RUNNER === "jest";
Object.assign(p.scripts, { typecheck: "tsc --noEmit", test: jest ? "jest" : "vitest run", "test:coverage": jest ? "jest --coverage" : "vitest run --coverage" });
fs.writeFileSync("package.json", JSON.stringify(p, null, 2) + "\n");
JS

echo "API_BASE_URL=http://127.0.0.1:9" > .env.local

echo "› install"
npm install --no-audit --no-fund --loglevel=error >/dev/null
npm install --no-audit --no-fund --loglevel=error zod server-only @tanstack/react-query antd @ant-design/nextjs-registry >/dev/null
TL="@testing-library/react @testing-library/user-event @testing-library/jest-dom @testing-library/dom"
if [ "$RUNNER" = jest ]; then
  npm install --no-audit --no-fund --loglevel=error -D jest jest-environment-jsdom jest-fixed-jsdom @types/jest $TL >/dev/null
else
  npm install --no-audit --no-fund --loglevel=error -D vitest @vitest/coverage-v8 @vitejs/plugin-react jsdom $TL "@types/node@^22" >/dev/null
fi

echo "› typecheck";      npm run -s typecheck
echo "› lint";           npm run -s lint
echo "› test:coverage";  npm run -s test:coverage
echo "› build";          npm run -s build >/dev/null
echo "✔ templates OK with $RUNNER in $APP"
