import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Coverage gate: `npm run test:coverage` fails below these numbers.
// Do not add files to `coverage.exclude` to reach the number: write the test.
const THRESHOLD = 95; // {95|100}: chosen in docs/conventions/testing.md

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/**/*.d.ts",
        "src/test/**", // test helpers
      ],
      reporter: ["text", "html", "lcov", "json-summary"],
      thresholds: {
        lines: THRESHOLD,
        statements: THRESHOLD,
        functions: THRESHOLD,
        branches: THRESHOLD,
      },
    },
  },
});
