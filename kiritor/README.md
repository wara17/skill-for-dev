# kiritor

ชุดเครื่องมือสำหรับงาน dev ตอนนี้มี skill เดียวคือ `next-js-starto`

## `/kiritor:next-js-starto` ทำอะไร

รันครั้งแรกในโปรเจกต์ Next.js เพื่อวาง "กฎกลาง" ให้ AI ทุกตัว (Claude, Copilot) และทุก skill ที่ใช้ทีหลังเขียนโค้ดไปทางเดียวกัน

1. **อ่านโปรเจกต์** ด้วยสคริปต์ `scripts/detect-stack.mjs` (อ่านอย่างเดียว ไม่พิมพ์ค่า secret ออกมา)
2. **แสดงตาราง Stack Decision** ว่าเจออะไร แนะนำอะไร และสถานะของแต่ละเรื่อง (✅ ⚠️ ❓ ➕ ➡️ ⏭️)
3. **ถามเฉพาะเรื่องที่ดูจากโค้ดเองไม่ออก** โดยรวมไว้ในรอบเดียว ตัวเลือกที่แนะนำอยู่ข้อแรก
4. **สรุปแผนแล้วรอยืนยัน** ระหว่างนี้ยังไม่แตะไฟล์ใดๆ
5. **เขียนไฟล์ ตรวจ แล้วรายงาน** มีการลองตอบ test prompt ด้วยกฎที่เพิ่งเขียน เพื่อเช็คว่ากฎชัดพอ

### ไฟล์ที่ได้

| ไฟล์ | หน้าที่ |
|---|---|
| `AGENTS.md` | กฎหลักแบบสั้น อยู่ใน block `<!-- BEGIN:kiritor -->` (block อื่น เช่นของ Next.js เองยังอยู่ครบ) |
| `CLAUDE.md` | มีแค่ `@AGENTS.md` |
| `.github/copilot-instructions.md` | ชี้ไปที่ AGENTS.md |
| `docs/codebase/STRUCTURE.md` | ไฟล์ไหนวางที่ไหน และ import ข้ามกันทางไหนได้บ้าง |
| `docs/conventions/stack-decisions.md` | ตารางการตัดสินใจ เหตุผล รายการไฟล์ที่ควรย้ายตามกฎใหม่ และ TODO |
| `docs/conventions/data-fetching.md` | กรณีไหนใช้ Server Component, TanStack Query, Server Action หรือ Route Handler |
| `docs/conventions/auth-security.md` | กฎ cookie, token, Server Action, env และ log |
| `docs/conventions/ui.md` | กฎ UI กลาง + adapter ของ library ที่ใช้จริงเท่านั้น (ตอนนี้มี antd และ shadcn/Tailwind) |
| `docs/conventions/clean-code.md` | กฎและตัวอย่างโค้ดดี/ไม่ดี |
| ไฟล์โค้ดตั้งต้น (เลือกได้) | env, HTTP client ทั้งฝั่ง browser และ server, session helper, QueryProvider, AntdProvider + theme, ESLint boundaries, `features/_example` |

ถ้าโปรเจกต์มีของบางอย่างอยู่แล้ว จะใช้ของเดิมและบันทึกไว้ในกฎ ไม่สร้างซ้ำและไม่ลบของเดิม

### โหมด

- **new:** โปรเจกต์ใหม่ จะเสนอโครงทั้งหมดให้
- **existing:** ยึดของเดิม และชี้จุดที่เขียนปนกันหรือมีความเสี่ยงให้
- **refresh:** รันซ้ำได้ จะแก้เฉพาะของใน block kiritor ส่วนที่คุณเขียนเองอยู่ครบ

พิมพ์ระบุ target ได้ เช่น `/kiritor:next-js-starto claude` ถ้าไม่ระบุจะสร้างไฟล์ให้ทั้ง Claude และ Copilot

## วิธีติดตั้ง

### แบบ 1: ติดตั้งเป็น plugin ใน Claude Code (แนะนำ)

ได้คำสั่ง `/kiritor:next-js-starto` และอัปเดตตาม repo ได้

```bash
claude plugin marketplace add wara17/skill-for-dev
```

```bash
claude plugin install kiritor@skill-for-dev
```

repo นี้เป็น private เครื่องที่ติดตั้งจึงต้องมีสิทธิ์อ่าน repo ผ่าน git หรือ `gh` ก่อน ถ้าแค่อยากลองโดยไม่ติดตั้ง ใช้ `claude --plugin-dir ./kiritor` ได้

### แบบ 2: ใช้ไฟล์ `.skill`

`kiritor/next-js-starto.skill` คือไฟล์ zip ธรรมดา แตกไฟล์แล้ววางได้เลย ไม่ต้อง copy แปะทีละไฟล์

```bash
mkdir -p .claude/skills && unzip kiritor/next-js-starto.skill -d .claude/skills/
```

จะได้ `.claude/skills/next-js-starto/` แบบนี้คำสั่งจะเป็น `/next-js-starto` (ไม่มี `kiritor:` นำหน้า เพราะไม่ได้ติดตั้งผ่าน plugin)
- ใช้กับทุกโปรเจกต์ในเครื่อง: แตกลง `~/.claude/skills/` แทน
- Copilot (VS Code agent skills): แตกลง `.github/skills/` หรือ `.claude/skills/` ของโปรเจกต์ แต่ตำแหน่งที่ Copilot อ่านเปลี่ยนตามรุ่น ให้เช็คเอกสารของ VS Code รุ่นที่ใช้ก่อน

ต้องแตกทั้งโฟลเดอร์ เพราะ skill ใช้ `references/`, `scripts/` และ `assets/` ประกอบด้วย จะเอาไปแค่ SKILL.md ไม่ได้

สร้างไฟล์ `.skill` ใหม่หลังแก้ skill:

```bash
cd kiritor/skills && rm -f ../next-js-starto.skill && zip -r -X ../next-js-starto.skill next-js-starto
```

## สิ่งที่ต้องรู้ก่อนใช้

- **antd + Next 16 `cacheComponents`:** ทดสอบแล้วว่า build พังทุก route เพราะ antd เรียก `Math.random()`/`Date.now()` ตอน render skill จะแนะนำให้ปิด `cacheComponents` (ปิด `partialPrefetching` ด้วย) แล้วเขียนกฎ caching แบบไม่ใช้ cacheComponents ทดสอบได้ใหม่เมื่อ antd หรือ Next ออกตัวแก้
- **skill เดิมที่ถูกแทน:** `nextjs-project-setup` และ `nextjs-antd-setup` ให้ถอนการติดตั้งเมื่อมั่นใจตัวนี้แล้ว ไม่งั้น AI จะเจอ skill หน้าที่ซ้ำกันสองตัว
- **skill เดิมที่ยังต้องใช้:** `nextjs-login-flow` สำหรับลงมือทำ login จริง และ `codebase-summary-nextjs` สำหรับสร้าง CODEBASE.md
- **ไม่ทำในตัวนี้:** สร้างหน้า feature จริง, ทำ login, ย้ายโค้ดเก่าให้ตรงกฎ (จะแค่ลิสต์ไว้ให้) และอัปเกรด Next

## ผลทดสอบ (2026-12-13, Next 16.5.1, antd 6.7.3, TanStack Query 5.108, zod 4.6)

| ทดสอบ | ผล |
|---|---|
| `claude plugin validate` ทั้ง plugin และ marketplace (`--strict`) | ผ่าน |
| ไฟล์โค้ดตั้งต้นในโปรเจกต์ Next จริง: typecheck, lint, build | ผ่าน |
| กฎ ESLint: import `axios` นอก `src/lib/api` และ `antd` นอก `src/ui` (strict) | ถูกบล็อกตามที่ตั้งใจ |
| Runtime กับ mock backend: SSR, ค้นหาผ่าน TanStack → Route Handler, ลบผ่าน Server Action, ไม่มี cookie แล้วได้ 401 | ผ่าน (ใช้ Playwright) |
| detector กับ 3 แบบ: โปรเจกต์ว่าง, scaffold ใหม่, โปรเจกต์เก่าที่ตั้งใจใส่ปัญหาไว้ | จับปัญหาได้ครบ |
| รัน skill จริงแบบ headless บนโปรเจกต์เก่า | แสดงตารางและถามคำถาม ไม่แก้ไฟล์ใดเลย |
| รัน skill จริงบนโปรเจกต์ใหม่ (antd strict + TanStack + BFF) | เขียนไฟล์ครบ, lint/typecheck/build ผ่าน |
| รันซ้ำแบบ refresh | ไม่สร้าง block ซ้ำ และส่วนที่ผู้ใช้เขียนเองอยู่ครบ |
| แตก `.skill` ลง `.claude/skills/` | Claude Code เห็น skill และเรียกด้วย `/next-js-starto` ได้ |
