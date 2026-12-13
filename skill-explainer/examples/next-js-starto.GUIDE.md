# คู่มือใช้งาน `/kiritor:next-js-starto`

> สร้างโดย `/skill-explainer:skill-explainer next-js-starto` จาก `kiritor/skills/next-js-starto/` เมื่อ 2026-12-13
> ตัวอย่างในหัวข้อ 8 มาจากเนื้อหาของ skill ไม่ได้รัน skill จริง ยกเว้นผลของ `detect-stack.mjs` ที่รันกับโปรเจกต์ทดสอบเปล่าใน scratch folder (สคริปต์อ่านอย่างเดียว)

## 1. สรุป

skill นี้อ่านโปรเจกต์ Next.js แล้วสรุปเป็นตาราง Stack Decision ถามเฉพาะเรื่องที่ดูจากโค้ดเองไม่ออก แล้วเขียน "กฎกลาง" ให้ AI ทุกตัว ได้แก่ `AGENTS.md`, `CLAUDE.md`, Copilot pointer และ `docs/conventions/*` พร้อมโค้ดตั้งต้นที่เลือกได้ เพื่อให้งาน AI ครั้งต่อๆ ไปเขียนโค้ดแบบเดียวกัน รันครั้งเดียวต่อโปรเจกต์ และรันซ้ำเมื่อ stack เปลี่ยน

| ทำ | ไม่ทำ |
|---|---|
| สแกนโปรเจกต์ (อ่านอย่างเดียว ไม่พิมพ์ค่า secret) | สร้างหน้า feature จริง |
| แสดงตารางการตัดสินใจ ✅ ⚠️ ❓ ➕ ➡️ ⏭️ | ทำ login flow (ส่งต่อให้ login skill) |
| ถามทุกข้อในข้อความเดียว | ย้ายโค้ดเก่าให้ตรงกฎ (ทำแค่ลิสต์ไว้เป็น "migration candidates") |
| เขียนไฟล์กฎและโค้ดตั้งต้น **หลังจากคุณยืนยันแล้ว** | อัปเกรด Next |
| รัน typecheck, lint, test:coverage และ build แล้วรายงานผล | ทับไฟล์เดิม ("Never overwrite. For an existing file, merge") |

## 2. ใช้เมื่อไหร่ / ไม่ควรใช้เมื่อไหร่

- **ใช้เมื่อ:** เริ่มโปรเจกต์ Next ใหม่, เพิ่งรับโปรเจกต์ Next ที่มีโค้ดแล้วแต่ยังไม่มีกฎ AI, หรือเปลี่ยน UI library / auth model / Next major
- **ไม่ใช้เมื่อ:**
  - จะเพิ่ม feature หรือแก้บัค → สั่งงานตามปกติ หรือใช้ `dev-workflow`
  - จะทำ login จริง → `nextjs-login-flow`
  - ต้องการแค่ CODEBASE.md → `codebase-summary-nextjs`
  - มี `nextjs-project-setup` / `nextjs-antd-setup` ติดตั้งอยู่: skill เตือนให้ถอนตัวเก่าออก ไม่อย่างนั้น AI จะเจอสอง skill ที่ทำหน้าที่ซ้ำกัน

## 3. ก่อนรัน

- [ ] เปิด Claude Code ที่ root ของโปรเจกต์ Next (หรือ root ของ monorepo)
- [ ] ควร commit งานที่ค้างไว้ก่อน จะได้ดูทุกอย่างที่ skill แก้ได้ทาง `git diff` (USAGE.md แนะนำไว้ แต่ SKILL.md ไม่ได้บังคับ)
- [ ] ควร `npm install` ให้เรียบร้อยก่อน ถ้ายังไม่ได้ติดตั้ง skill จะอ่านเอกสารของ Next รุ่นที่ใช้อยู่ไม่ได้ และกฎที่ขึ้นกับ version จะถูกทำเครื่องหมาย `TODO` ไว้
- [ ] มี Node สำหรับรัน `scripts/detect-stack.mjs`

ติดตั้ง:
```bash
claude plugin marketplace add wara17/skill-for-dev
```
```bash
claude plugin install kiritor@skill-for-dev
```

## 4. วิธีเรียก

```
/kiritor:next-js-starto [claude|copilot|both] [new|existing|refresh]
```

| argument | ค่าที่ใส่ได้ | default | หมายเหตุ |
|---|---|---|---|
| target | `claude` / `copilot` / `both` | `both` (ไม่ถาม) | `claude` = ไม่สร้าง `.github/copilot-instructions.md` · `copilot` = ไม่สร้าง CLAUDE.md |
| mode | `new` / `existing` / `refresh` | ตรวจเอง (ไม่ถาม) | ส่วนใหญ่ไม่ต้องใส่ ใช้ `refresh` เมื่ออยากบังคับให้เป็นการรันซ้ำ |

skill ตรวจเองได้ ไม่ต้องบอก: โหมด, router, UI library, HTTP client, test runner, monorepo, สัญญาณ MFE, ความเสี่ยงด้านความปลอดภัย (token ใน localStorage, `NEXT_PUBLIC_` ที่ชื่อเหมือน secret, antd ที่ใช้คู่กับ `cacheComponents`)

## 5. สิ่งที่ skill จะถาม

skill หยุดรอคุณ **2 ครั้ง** (ครั้งที่ 0 มีเฉพาะ monorepo)

| จุดที่หยุด | ถามอะไร | ตัวเลือก (แนะนำอยู่แรก) | ตอบตัวอย่าง |
|---|---|---|---|
| 0. monorepo เท่านั้น | จะตั้งค่าแอปไหน | ลิสต์แอป Next ที่เจอ | `apps/web` |
| 1. หลังแสดงตาราง | ทุกข้อที่เป็น ❓ ในข้อความเดียว มีเลขข้อกำกับ | ดูแถวด้านล่าง | `1a 2a 3a 4 ทั้งหมด` |
| ↳ UI library (โปรเจกต์ใหม่) | ใช้ library ไหน | ตาม `references/ui/ui-core.md` | `antd` |
| ↳ UI import policy (antd) | flexible / strict | ถามเฉพาะเมื่อดูจากโค้ดไม่ออก | `strict` |
| ↳ HTTP client ซ้ำ | เก็บตัวไหนไว้ | ตัวที่เจอ | `ใช้ src/lib/api/client.ts` |
| ↳ backend / auth | DB ใน Next เอง หรือ backend แยก (BFF) | - | `backend แยก, ใช้ cookie` |
| ↳ test runner | **vitest** / jest (ถามเฉพาะเมื่อยังไม่มี) | vitest | `vitest` |
| ↳ coverage gate | **95%** / 100% / อื่นๆ | 95% | `95` |
| ↳ rollout (โค้ดเดิมมี test น้อย) | **A. gate โค้ดใหม่ + ratchet ส่วนที่เหลือ** / B. gate ทั้งโปรเจกต์ทันที | A | `A` |
| ↳ MFE (ถ้าตรวจเจอ) | แบบไหน, host/child, domain เดียวกันไหม, ใครเป็นเจ้าของ login, theme ใช้ร่วมกันไหม | - | `iframe, child, domain เดียวกัน, host เป็นเจ้าของ login, theme ร่วม` |
| ↳ ไฟล์ AI เดิม | ย้ายเนื้อหาใน CLAUDE.md / copilot-instructions เข้า AGENTS.md ไหม | - | `ย้าย` |
| 2. ยืนยันแผน | ดูตารางสุดท้าย, ไฟล์ที่จะสร้าง/แก้, package ที่จะติดตั้ง, TODO | ต้องพิมพ์ยืนยันชัดเจน | `ยืนยัน แต่ไม่ต้องทำ _example` |

## 6. ขั้นตอนที่ skill ทำ

1. **Scan**: รัน `detect-stack.mjs` แล้วอ่าน package.json, tsconfig, next.config, folder tree และไฟล์ feature 2–3 ไฟล์ — *อ่านอย่างเดียว*
2. **Decide**: แสดงตาราง Stack Decision แล้วถาม ❓ ทั้งหมดในข้อความเดียว — *อ่านอย่างเดียว, หยุดรอ*
3. **Confirm**: แสดงแผน — *อ่านอย่างเดียว, หยุดรอการยืนยัน* ("Never edit or create project files before the user confirms")
4. **Write**: เขียนไฟล์กฎ + starter code ที่คุณอนุมัติ + ติดตั้ง package — *เขียนไฟล์ / ติดตั้ง*
5. **Verify**: ตรวจว่า path ที่อ้างถึงมีอยู่จริง, รัน typecheck, lint, `test:coverage` และ build, แล้วลองตอบโจทย์ "users page" ด้วยกฎที่เพิ่งเขียน — *รันคำสั่ง*
6. **Report**: สรุปโหมด, ตาราง, ไฟล์ที่สร้าง/แก้, ผลของคำสั่งที่รัน, TODO และขั้นต่อไป

## 7. พรอมต์พร้อมใช้

**สั้นสุด**
```
/kiritor:next-js-starto
```

**ครบ (ตอบล่วงหน้า skill จะถามน้อยลง)**
```
/kiritor:next-js-starto claude
คำตอบล่วงหน้า:
- UI: antd, import policy strict, theme กลางที่ src/ui/theme.ts
- backend แยก (Spring) ใช้ BFF, session เก็บใน HttpOnly cookie
- test: vitest, coverage gate 95%, โค้ดเดิมใช้ rollout A
- starter: ทำทุกตัวยกเว้น features/_example (ใช้ src/features/orders เป็นตัวอย่างอ้างอิง)
- เขียนไฟล์กฎเป็นภาษาอังกฤษ
```

**กรณีพิเศษ: monorepo + MFE**
```
/kiritor:next-js-starto
เป็น monorepo ตั้งค่า apps/billing ก่อน
แอปนี้เป็น iframe child ของ apps/portal, domain เดียวกัน, portal เป็นเจ้าของ login
cookie ชื่อ session, message contract ใช้ร่วมกับแอปอื่น
```

**กรณีพิเศษ: รันซ้ำหลังเปลี่ยน UI**
```
/kiritor:next-js-starto refresh
เปลี่ยนจาก antd เป็น shadcn + Tailwind แล้ว อัปเดตเฉพาะ ui.md กับ block kiritor
```

## 8. ตัวอย่างผลลัพธ์ (จากเนื้อหา skill ไม่ได้รันจริง)

### ผลสแกน (`detect-stack.mjs`, รันจริงกับโปรเจกต์ทดสอบเปล่า: Next 16.5.1 + antd + axios + `cacheComponents: true` + token ใน localStorage)
```
# Stack scan: demo
- next 16.5.1 · react 19.3.0 · typescript 5.9.0 (strict: true) · pm: unknown
- router: app (app: src/app, pages: -) · src/: app, lib
- UI: antd
- HTTP: axios · axios.create in: -
- unit test runner: none → ask: vitest (recommended) or jest · coverage gate set: false
## Risks
- token in localStorage/sessionStorage: src/lib/auth.ts
- antd with cacheComponents on (build breaks): true
```

### ตารางที่จะเห็นในแชทจากผลสแกนนี้ (ตาม `references/decision-matrix.md`)
```
Stack Decision: demo (Next 16.5.1, App Router, pm: unknown), mode: new

| Topic              | Found                   | Recommended                     | Status |
|--------------------|-------------------------|---------------------------------|--------|
| UI library         | antd 6.7.3              | antd adapter                    | ✅ |
| antd + cacheComp   | cacheComponents: true   | cacheComponents: false          | ⚠️ |
| Theme              | -                       | src/ui/theme.ts                 | ➕ |
| UI import policy   | 0 direct / 0 via @/ui   | flexible / strict               | ❓ |
| HTTP client        | axios (no instance)     | one client in src/lib/api       | ➕ |
| Backend / auth     | -                       | own DB or separate backend?     | ❓ |
| Session storage    | token in localStorage   | HttpOnly cookie                 | ⚠️ |
| Login flow         | -                       | nextjs-login-flow               | ➡️ |
| Validation         | -                       | zod                             | ➕ |
| Testing            | none                    | vitest / jest, gate 95% / 100%  | ❓ |
| TS strict          | true                    | keep                            | ✅ |
```
ตามด้วยคำถาม เช่น
```
1. UI import policy: a) flexible (โปรเจกต์เล็ก–กลาง, ทีมรู้จัก antd) b) strict (โปรเจกต์ใหญ่, มี design system กลาง)
2. Backend: a) backend แยก (BFF) b) DB อยู่ใน Next
3. Unit test runner: a) vitest (แนะนำ) b) jest
4. Coverage gate: a) 95% (แนะนำ) b) 100%
5. Starter code: เลือกจาก API client / UI provider / example feature / ESLint boundaries
```

### ไฟล์ที่ได้
| ไฟล์ | สร้าง/แก้ | เนื้อหา |
|---|---|---|
| `AGENTS.md` | สร้าง หรือเพิ่ม block | กฎหลักไม่เกินประมาณ 80 บรรทัด อยู่ใน `<!-- BEGIN:kiritor -->` |
| `CLAUDE.md` | สร้าง/แก้ | บรรทัดแรกคือ `@AGENTS.md` ส่วนเนื้อหาเดิมอยู่ครบ |
| `.github/copilot-instructions.md` | สร้าง | 3 บรรทัด ชี้ไปที่ AGENTS.md (ข้ามถ้า target เป็น `claude`) |
| `docs/codebase/STRUCTURE.md` | สร้าง | folder tree + ตารางว่าไฟล์ไหนวางที่ไหน |
| `docs/conventions/stack-decisions.md` | สร้าง | ตารางการตัดสินใจ + เหตุผล + migration candidates + TODO |
| `docs/conventions/{data-fetching,auth-security,ui,clean-code,testing}.md` | สร้าง | ตัดเหลือเฉพาะเครื่องมือที่โปรเจกต์ใช้จริง |
| `docs/conventions/mfe.md` | สร้าง (เฉพาะ MFE) | style, role, cookie, message contract |
| `src/lib/api/*`, `src/ui/antd/*`, `src/config/env.ts`, `features/_example/**`, `eslint/boundaries.mjs`, `vitest.config.mts` … | สร้าง (เฉพาะที่อนุมัติ) | โค้ดตั้งต้น + test ทุกไฟล์ |

### ตัวอย่างไฟล์หลัก (`AGENTS.md`, ย่อมาจาก `references/output-files.md`)
```markdown
<!-- BEGIN:kiritor -->
# Project rules
## Stack
Next.js 16.5.1 (App Router) · React 19.3 · TypeScript strict · npm
UI: antd · Data: Server Components + TanStack Query v5 · Validation: zod · Auth: BFF + HttpOnly cookie
## Before you write code
1. Placing or moving a file → read `docs/codebase/STRUCTURE.md`.
2. Fetching or changing data → read `docs/conventions/data-fetching.md`.
...
## Core rules
- Server Components by default; `"use client"` only on small interactive leaves.
- Tokens never in browser JS: HttpOnly cookies only.
- Every new/changed file has a test next to it (vitest). Coverage gate 95%.
- Done = lint + typecheck + test:coverage + build pass.
<!-- END:kiritor -->
```

### รายงานตอนจบ (ตัวเลขเป็นตัวอย่าง)
```
Mode: new · Files created: <n> · Changed: next.config.ts (cacheComponents: false)
typecheck ✅ lint ✅ test:coverage ✅ 100% build ✅
TODO: login flow → run /nextjs-login-flow when the backend auth spec is ready
Next: uninstall nextjs-project-setup / nextjs-antd-setup; re-run after changing UI, auth or Next major
```

## 9. ช่องโหว่และข้อจำกัด

| เรื่อง | skill ว่าไว้ไหม | ถ้าไม่บอกเพิ่มจะเกิดอะไร | พรอมต์เสริม |
|---|---|---|---|
| โปรเจกต์ JavaScript ล้วน (ไม่มี TypeScript) | skill ไม่ได้ระบุ (template เป็น `.ts/.tsx` ทั้งหมด และกฎเขียนว่า "TypeScript strict") | อาจได้ไฟล์ TS ปนเข้าไปในโปรเจกต์ JS หรือได้คำแนะนำให้เปิด strict | `โปรเจกต์นี้เป็น JS ห้ามเพิ่มไฟล์ .ts ให้แปลง starter เป็น .js/.jsx หรือข้าม starter` |
| ไม่มี lockfile (`pm: unknown`) | skill ไม่ได้ระบุ | คำสั่งใน AGENTS.md (`{pm} run …`) และคำสั่งติดตั้งอาจเดา package manager | `ใช้ pnpm` |
| มีงานค้างที่ยังไม่ commit | SKILL.md ไม่ได้ระบุ (USAGE.md แนะนำให้ commit ก่อน) | ไฟล์ที่ skill แก้จะปนกับงานของคุณใน diff | commit ก่อน หรือ `อย่าแก้ไฟล์ที่อยู่ใน git status` |
| บังคับโหมด `new` / `existing` | อยู่ใน `argument-hint` แต่ไม่ได้อธิบาย (SKILL.md บอกว่า "detect it, do not ask") | ไม่รู้ว่าจะ override โหมดที่ตรวจได้หรือไม่ | ระบุเหตุผล เช่น `ถือเป็น new แม้มีโค้ด เพราะจะรื้อทั้งหมด` |
| Next ก่อน 15 (เช่น 13/14) | บอกไว้แค่เรื่อง proxy (16+) กับ middleware (รุ่นเก่ากว่า) | กฎเรื่อง Server Actions / caching อาจไม่ตรงกับรุ่นที่ใช้ | `ใช้ Next 14.2 ห้ามใช้ API ที่มีเฉพาะ 15+ ให้อ่าน node_modules/next/dist/docs` |
| Pages Router อย่างเดียว | ระบุว่าทำได้แค่บางส่วน: กฎ data-fetching จะเป็น `TODO: Pages Router` | จะไม่มีกฎ data fetching | `เขียนกฎ getServerSideProps + SWR ให้ด้วย` |
| UI library ที่ไม่มี adapter (เช่น MUI, Chakra) | ระบุว่าใช้แค่ ui-core แล้วถามกฎหลัก 3–5 ข้อ | skill จะหยุดถามกลางทาง | ใส่กฎ 3–5 ข้อมาพร้อมคำสั่งตั้งแต่แรก |
| i18n, Storybook, Tailwind แบบไม่มี shadcn | skill ไม่ได้ระบุ | จะไม่มีกฎเรื่องเหล่านี้ใน conventions | `เพิ่มกฎ i18n (next-intl): ข้อความทุกตัวอยู่ใน messages/*.json` |
| ภาษาของไฟล์กฎ | ระบุไว้: อังกฤษเป็นค่าเริ่มต้น | ได้ไฟล์กฎภาษาอังกฤษ | `เขียน docs/conventions เป็นภาษาไทย` |
| ลงมือทำ login จริง | ไม่ทำ ส่งต่อไป (➡️) | จะได้แค่กฎ ยังไม่มี login | รัน `nextjs-login-flow` ทีหลัง |
| ไฟล์ broken / unlinked ใน skill | inventory: ไม่มี | - | - |

## 10. Template พรอมต์เสริม

```
/kiritor:next-js-starto <claude|copilot|both> <refresh ถ้ารันซ้ำ>
บริบทเพิ่ม:
- package manager: <npm|pnpm|yarn|bun>
- ภาษา: <TypeScript|JavaScript>, Next <version>, router <app|pages>
- backend: <DB ใน Next | backend แยกที่ ...>, login เป็นของ <แอปนี้|host>
- monorepo app / MFE role: <apps/x, host|child, multi-zones|iframe>
ข้อจำกัด:
- ห้ามแก้: <ไฟล์/โฟลเดอร์>
- ห้ามติดตั้ง package เพิ่ม / ติดตั้งได้เฉพาะ: <...>
คำตอบล่วงหน้า:
- UI: <library>, import policy <flexible|strict>, theme <path>
- test: <vitest|jest>, gate <95|100>%, rollout <A|B>
- starter: <ทุกตัว | รายการ>, ตัวอย่างอ้างอิง: <path feature จริง>
- ภาษาไฟล์กฎ: <อังกฤษ|ไทย>
เรื่องที่ skill ไม่ครอบคลุม:
- <i18n / Storybook / อื่นๆ: กฎที่ต้องการ>
```

## 11. แหล่งที่อ่าน

- `kiritor/skills/next-js-starto/SKILL.md` (106 บรรทัด)
- `references/decision-matrix.md` (55), `starter-code.md` (33), `output-files.md` (87), `testing.md` (110), `mfe.md` (55)
- `scripts/detect-stack.mjs` (317): header, lockfile/monorepo detection, รันจริงกับโปรเจกต์ทดสอบ
- `kiritor/USAGE.md` (160), `kiritor/README.md` (100)
- inventory: `node skill-explainer/skills/skill-explainer/scripts/skill-inventory.mjs kiritor/skills/next-js-starto` → 65 ไฟล์, broken 0, unlinked 0
