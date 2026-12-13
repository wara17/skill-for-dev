// Import boundary rules. Add to eslint.config.mjs:
//   import boundaries from "./eslint/boundaries.mjs";
//   export default defineConfig([...existing, ...boundaries]);
// Keep only the blocks that match the project's decisions.
// Server/client separation is enforced by `import "server-only"`, not by ESLint.

const httpRule = {
  // Components and features must use the shared client in src/lib/api.
  name: "axios",
  message: "Use the HTTP client in src/lib/api.",
};

// Strict UI policy only: blocks antd and its deep paths outside src/ui.
const antdPattern = {
  group: ["antd", "antd/*", "@ant-design/*"],
  message: "Strict UI policy: import UI from @/ui.",
};

const boundaries = [
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/api/**", "src/ui/**"],
    rules: {
      "no-restricted-imports": ["error", { paths: [httpRule] /* , patterns: [antdPattern] */ }],
    },
  },
];

export default boundaries;
export { antdPattern, httpRule };
