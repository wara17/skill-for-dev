# Adapter: shadcn/ui + Tailwind

Verify against the installed Tailwind major (v4 uses CSS-first config `@theme`; v3 uses tailwind.config) and the project's `components.json`.

## Setup, only what is missing, after confirmation

- shadcn components are copied into the repo (path from `components.json`, usually `src/components/ui`). Add new ones with the shadcn CLI (`npx shadcn@latest add <name>`), not by hand.
- Theme = CSS variables in the global CSS (colors, radius). Brand values only from the project/Figma/user.
- `cn()` helper in `lib/utils` (clsx + tailwind-merge). Reuse it; do not create another.

## Rules to write (section `## shadcn/ui + Tailwind` in ui.md)

- Generated primitives in `components/ui/*` are owned code but treat them as the design system: change them only to change the system for everyone. Feature-specific variants go in a wrapper in the feature or `components/`.
- Variants with `cva`; class merging with `cn()`. No string concatenation of classes.
- Colors/spacing from theme tokens (`bg-primary`, `text-muted-foreground`), not arbitrary values (`bg-[#3b82f6]`) unless a one-off is approved.
- Keep class lists readable: extract repeated combos into a component, not `@apply` everywhere.
- Forms: shadcn `Form` (react-hook-form + zod resolver); same zod schema validated again on the server.
- Interactive Radix-based components need `"use client"`; keep them as leaves.
- Icons: the set chosen in `components.json` (usually lucide-react). Do not mix icon libraries.
