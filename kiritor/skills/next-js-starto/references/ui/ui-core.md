# UI core (library-agnostic)

Always written into docs/conventions/ui.md, followed by the chosen adapter's section. Never include an adapter the project does not use: rules for an unused library make the AI import it.

## Choosing a library (ask only on a new project with nothing detected)

```
Which UI approach?
1. Ant Design (adapter: antd)                      → admin/back-office, data-heavy tables and forms
2. shadcn/ui + Tailwind (adapter: shadcn-tailwind) → custom design, marketing + app
3. MUI (no adapter yet: core rules + your 3–5 key rules)
4. Company design system / custom (core rules + your rules)
5. Not decided yet (core rules only; re-run later)
```

Detection: `antd` → antd · `components.json` or `@radix-ui/*` + tailwind → shadcn-tailwind · antd + tailwind together → ❓ which one owns components (usually antd) and which only does layout.

## Core rules

1. Before creating a component, check `ui/`, `components/`, then the UI library. Reuse or extend; do not duplicate.
2. Design values (color, spacing, radius, font) come from the theme/tokens. Do not hardcode a value that has a token.
3. Theme lives in one place (`src/ui/theme.ts` or the library's equivalent). Brand values only from the project, Figma or the user; otherwise leave the library default and a TODO.
4. `"use client"` on the smallest interactive component, not on pages/layouts.
5. Every data component handles loading, empty and error states.
6. Accessibility: semantic elements, labels on inputs, alt on images, keyboard reachable actions, visible focus.
7. Layout with CSS Modules or the project's styling tool; no inline style objects for anything reused.
8. Figma (if used): Figma MCP output is reference only. Fetch context and a screenshot for the specific node, translate to project components and tokens, ask when behavior is not specified.
9. Ask before adding a new UI dependency.
