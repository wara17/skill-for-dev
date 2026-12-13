# kiritor

ชุดเครื่องมือสำหรับงาน dev รวม skill หลายตัวไว้ใน plugin เดียว ติดตั้งครั้งเดียวได้ทุกตัว เรียกด้วย `/kiritor:<ชื่อ skill>`

| skill | ทำอะไร |
|---|---|
| `next-js-starto` | วางกฎกลางให้ AI ในโปรเจกต์ Next.js (ดูหัวข้อถัดไป) |
| `skill-explainer` | อ่าน skill อื่นแล้วเขียนคู่มือ: วิธีเรียก, สิ่งที่จะถาม, พรอมต์พร้อมใช้, ตัวอย่างผลลัพธ์, ช่องโหว่ และ template พรอมต์เสริม (ดู [`skill-explainer`](#kiritorskill-explainer)) |

จะเพิ่ม skill ใหม่ ดู [เพิ่ม skill ใหม่ใน kiritor](#เพิ่ม-skill-ใหม่ใน-kiritor)

**อ่านวิธีใช้ `next-js-starto` แบบทีละขั้นที่ [USAGE.md](USAGE.md)**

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
| `docs/conventions/testing.md` | กฎ unit test และ coverage gate (95% หรือ 100%) ว่าไฟล์แบบไหนเทสอย่างไร |
| `docs/conventions/mfe.md` | เฉพาะแอปที่เป็น micro frontend: รูปแบบ, บทบาท host/child, เจ้าของ cookie, รูปแบบ message และกฎความปลอดภัย |
| ไฟล์โค้ดตั้งต้น (เลือกได้) | env, HTTP client ทั้งฝั่ง browser และ server, session helper, QueryProvider, AntdProvider + theme, ESLint boundaries, `features/_example` พร้อม **unit test ทุกไฟล์** และ vitest config ที่ตั้ง coverage gate ไว้ |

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

## Unit test และ code coverage

- **ใช้เครื่องมือ test ที่โปรเจกต์มีอยู่:** ถ้าเจอ vitest ใช้ vitest ถ้าเจอ Jest ใช้ Jest (ไม่ย้ายให้ถ้าไม่ได้สั่ง) จะถามเฉพาะกรณีที่ยังไม่มีเลย: vitest (แนะนำ) หรือ Jest ส่วน Playwright/Cypress เป็น e2e ไม่นับเป็น unit test
- ถาม coverage gate: **95%** (แนะนำ) หรือ **100%** แล้วเขียนลง config (`THRESHOLD`) และกฎใน AGENTS.md
- **ลำดับการทำงาน:** TDD สำหรับ logic (schema, server data, Server Action, Route Handler, hook) และ bug fix (เขียน test ที่ fail ก่อน) ส่วน UI เขียนโค้ดก่อนแล้วเขียน test ตามในงานเดียวกัน
- ทุก template มี test มาด้วย รวมแล้ว 23 ไฟล์ 70 test ได้ coverage **100%** ทั้ง statements, branches, functions และ lines **ทั้งบน vitest และ Jest** (โปรเจกต์ Jest ใช้ `scripts/vitest-to-jest.mjs` แปลงให้อัตโนมัติ)
- `npm run test:coverage` จะ fail ถ้า coverage ต่ำกว่า gate (ทดสอบแล้ว: ลบ test ของ actions ออกไฟล์เดียว → lines 92.64% → exit 1)
- กฎที่เขียนให้ AI: ทุกการแก้โค้ดต้องมี test มาด้วย, ห้ามใช้ `exclude` หรือ `/* v8 ignore */` เพื่อดัน coverage, งานถือว่าเสร็จเมื่อ lint + typecheck + test:coverage + build ผ่าน
- โปรเจกต์เดิมที่ coverage ยังต่ำ: เลือกได้ระหว่าง ratchet (ล็อกค่าปัจจุบันแล้วค่อยๆ ขยับขึ้นอัตโนมัติ + บังคับ 95% เฉพาะโค้ดใหม่ตามโฟลเดอร์) หรือบังคับทั้งโปรเจกต์ทันที ดู `references/testing.md`
- ตัว skill เองก็มี test: สคริปต์ทั้ง 2 ตัวมี 37 test, coverage 100% และมีสคริปต์ตรวจ template แบบครบวงจรทั้ง vitest และ Jest (ดู [TESTING.md](TESTING.md))

## สิ่งที่ต้องรู้ก่อนใช้

- **antd + Next 16 `cacheComponents`:** ทดสอบแล้วว่า build พังทุก route เพราะ antd เรียก `Math.random()`/`Date.now()` ตอน render skill จะแนะนำให้ปิด `cacheComponents` (ปิด `partialPrefetching` ด้วย) แล้วเขียนกฎ caching แบบไม่ใช้ cacheComponents ทดสอบได้ใหม่เมื่อ antd หรือ Next ออกตัวแก้
- **skill เดิมที่ถูกแทน:** `nextjs-project-setup` และ `nextjs-antd-setup` ให้ถอนการติดตั้งเมื่อมั่นใจตัวนี้แล้ว ไม่งั้น AI จะเจอ skill หน้าที่ซ้ำกันสองตัว
- **skill เดิมที่ยังต้องใช้:** `nextjs-login-flow` สำหรับลงมือทำ login จริง และ `codebase-summary-nextjs` สำหรับสร้าง CODEBASE.md
- **ไม่ทำในตัวนี้:** สร้างหน้า feature จริง, ทำ login, ย้ายโค้ดเก่าให้ตรงกฎ (จะแค่ลิสต์ไว้ให้) และอัปเกรด Next

## ผลทดสอบ

วิธีใช้แบบทีละขั้นอยู่ที่ [USAGE.md](USAGE.md) ส่วนผลทดสอบล่าสุดอยู่ที่ [TESTING.md](TESTING.md)

## `/kiritor:skill-explainer`

อ่าน skill ตัวอื่นทั้ง SKILL.md, `references/`, `scripts/` และ templates แล้วเขียนคู่มือการใช้งาน เพื่อให้เรียก skill นั้นได้ถูกตั้งแต่รอบแรก และรู้ว่าต้องเขียนพรอมต์เสริมตรงไหน skill นี้อ่านอย่างเดียว ไม่รัน skill เป้าหมาย

```
/kiritor:skill-explainer next-js-starto
```

```
/kiritor:skill-explainer .claude/skills/dev-workflow save
```

คู่มือที่ได้มี 11 หัวข้อ: สรุปว่าทำ/ไม่ทำอะไร, ใช้เมื่อไหร่, สิ่งที่ต้องเตรียมก่อนรัน, argument และค่า default, จุดที่ skill จะหยุดถาม, ขั้นตอน, พรอมต์พร้อมใช้, ตัวอย่างผลลัพธ์, ช่องโหว่ (พร้อมพรอมต์เสริมทีละข้อ), template พรอมต์เสริม และไฟล์ที่ใช้เป็นแหล่งอ้างอิง ถ้าใส่ `save` จะบันทึกเป็น `GUIDE.md` ไว้ในโฟลเดอร์ของ skill เป้าหมาย

`scripts/skill-inventory.mjs` ลิสต์ไฟล์ทั้งหมดของ skill พร้อมจำนวนบรรทัด และตรวจลิงก์: ไฟล์ที่ markdown อ้างถึงแต่ไม่มีอยู่จริง (broken) และไฟล์ที่ไม่มี markdown ไหนอ้างถึง (unlinked) มี test 11 ตัวที่ `tests/kiritor/skill-inventory.test.mjs` และ test ตัวหนึ่งในนั้นตรวจว่า skill ทุกตัวใน kiritor ไม่มีลิงก์เสีย

ตัวอย่างผลลัพธ์จริงเมื่อรันกับ `next-js-starto`: [examples/skill-explainer/next-js-starto.GUIDE.md](examples/skill-explainer/next-js-starto.GUIDE.md)

สร้างไฟล์ `.skill` ใหม่หลังแก้ skill:

```bash
cd kiritor/skills && rm -f ../skill-explainer.skill && zip -r -X ../skill-explainer.skill skill-explainer
```

## เพิ่ม skill ใหม่ใน kiritor

1. สร้างโฟลเดอร์ `kiritor/skills/<ชื่อ>/` ที่มี `SKILL.md` (frontmatter ต้องมี `name` และ `description` ถ้ารับ argument ให้ใส่ `argument-hint` ด้วย) ส่วน `references/`, `scripts/` และ `assets/` ใส่ตามที่ต้องใช้
2. ไฟล์ทุกไฟล์ในโฟลเดอร์ต้องมี markdown อ้างถึง test `tests/kiritor/skill-inventory.test.mjs` จะตรวจ skill ทุกตัวใน `kiritor/skills/` เอง และจะ fail ถ้าเจอลิงก์เสีย (broken) หรือไฟล์ที่ไม่มีใครอ้างถึง (unlinked)
3. ถ้ามี script ให้เขียน test ไว้ที่ `tests/kiritor/<script>.test.mjs` แล้วรักษา coverage ไว้ที่ 95% ขึ้นไป
4. เพิ่มแถวในตารางด้านบนสุดของไฟล์นี้ และเพิ่มหัวข้อ `/kiritor:<ชื่อ>` ของ skill
5. แก้ `description` ใน `kiritor/.claude-plugin/plugin.json` และ `.claude-plugin/marketplace.json` แล้วขึ้น `version`
6. ลอง `/kiritor:skill-explainer <ชื่อ>` แล้วดูหัวข้อ "ช่องโหว่" ว่ามีอะไรที่ควรเติมลงใน SKILL.md
7. สร้างไฟล์ `.skill` ใหม่ทุกตัว แล้วตรวจ plugin:

```bash
cd kiritor/skills && for s in */; do s=${s%/}; rm -f ../$s.skill; zip -q -r -X ../$s.skill $s; done
```

```bash
node --test tests/kiritor/*.test.mjs && claude plugin validate ./kiritor && claude plugin validate .
```
