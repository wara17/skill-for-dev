import nextJest from "next/jest.js";

// Coverage gate: `npm run test:coverage` fails below these numbers.
// Do not add paths to the coverage ignore lists to reach the number: write the test.
const THRESHOLD = 95; // {95|100}: chosen in docs/conventions/testing.md

const createJestConfig = nextJest({ dir: "./" });

export default createJestConfig({
  // jsdom plus Node's fetch/Request/Response/TextEncoder (plain jest-environment-jsdom lacks them)
  testEnvironment: "jest-fixed-jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  testMatch: ["<rootDir>/src/**/*.test.{ts,tsx}"],
  clearMocks: true,
  restoreMocks: true,
  collectCoverageFrom: ["src/**/*.{ts,tsx}", "!src/**/*.test.{ts,tsx}", "!src/**/*.d.ts", "!src/test/**"],
  coverageProvider: "v8",
  coverageReporters: ["text", "html", "lcov", "json-summary"],
  coverageThreshold: {
    global: { lines: THRESHOLD, statements: THRESHOLD, functions: THRESHOLD, branches: THRESHOLD },
  },
});
