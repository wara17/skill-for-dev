# kiritor

ชุดเครื่องมือสำหรับงาน dev รวม skill หลายตัวไว้ใน plugin เดียว (กฎสำหรับ AI ที่จะเพิ่ม skill อยู่ใน [`AGENTS.md`](../AGENTS.md) ที่ root ของ repo) ติดตั้งครั้งเดียวได้ทุกตัว เรียกด้วย `/kiritor:<ชื่อ skill>`

| skill | ทำอะไร |
|---|---|
| `next-js-starto` | วางกฎกลางให้ AI ในโปรเจกต์ Next.js (ดูหัวข้อถัดไป) |
| `skill-explainer` | อ่าน skill อื่น (ตัวเดียว, หลายตัวเพื่อเทียบกัน หรือหลายตัวที่ทำงานต่อกัน) แล้วเขียนคู่มือ: วิธีเรียก, สิ่งที่จะถาม, พรอมต์พร้อมใช้, ตัวอย่างผลลัพธ์, ช่องโหว่ และ template พรอมต์เสริม (ดู [`skill-explainer`](#kiritorskill-explainer)) |

นอกจาก skill แล้ว plugin นี้มี **แดชบอร์ดติดตามความคืบหน้า** ที่ทำงานเองหลังติดตั้ง ดู [แดชบอร์ด progress](#แดชบอร์ด-progress)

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
| `AGENTS.md` | กฎหลักแบบสั้น อยู่ใน block `<!-- BEGIN:kiritor -->` (block อื่น เช่นของ Next.js เองยังอยู่ครบ) block นี้ไม่เกิน 50 บรรทัด ทั้งไฟล์ไม่เกิน 100 บรรทัด รายละเอียดอยู่ใน `docs/conventions/` |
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

## วิธีติดตั้งและใช้งาน

| ใช้กับ | อ่าน |
|---|---|
| Claude Code | [README-claude.md](README-claude.md) |
| GitHub Copilot (CLI และ VS Code) | [README-copilot.md](README-copilot.md) |

สรุปสั้นๆ: ทั้งสองตัวใช้ marketplace เดียวกัน (`wara17/skill-for-dev`) และ plugin เดียวกัน (`kiritor@skill-for-dev`)

```bash
claude plugin marketplace add wara17/skill-for-dev && claude plugin install kiritor@skill-for-dev
```

```bash
copilot plugin marketplace add wara17/skill-for-dev && copilot plugin install kiritor@skill-for-dev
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

`scripts/skill-inventory.mjs` ลิสต์ไฟล์ทั้งหมดของ skill พร้อมจำนวนบรรทัด และตรวจลิงก์: ไฟล์ที่ markdown อ้างถึงแต่ไม่มีอยู่จริง (broken) และไฟล์ที่ไม่มี markdown ไหนอ้างถึง (unlinked) และเดาไฟล์ในโปรเจกต์ที่ skill อ่านหรือเขียน มี test 20 ตัวที่ `tests/kiritor/skill-inventory.test.mjs` และ test ตัวหนึ่งในนั้นตรวจว่า skill ทุกตัวใน kiritor ไม่มีลิงก์เสีย

ตัวอย่างผลลัพธ์จริงเมื่อรันกับ `next-js-starto`: [examples/skill-explainer/next-js-starto.GUIDE.md](examples/skill-explainer/next-js-starto.GUIDE.md)

### อธิบายหลาย skill พร้อมกัน

| เขียนแบบนี้ | ได้อะไร |
|---|---|
| `/kiritor:skill-explainer dev-workflow dev-workflow-th` | **เทียบกัน**: ควรใช้ตัวไหนในกรณีไหน, ตารางเทียบ, ส่วนที่ซ้ำกัน, ปัญหาถ้าติดตั้งพร้อมกัน และคู่มือย่อของแต่ละตัว |
| `/kiritor:skill-explainer requirement-version-resolver > codebase-summary-kt-springboot > dev-workflow` | **ต่อกันตามลำดับที่เขียน**: แผนภาพการทำงาน, ไฟล์ที่ส่งต่อกัน (ใครเขียน ใครอ่าน path ตรงกันไหม), จุดที่หยุดถามตลอดสาย, รอยต่อที่ต้องระวัง, พรอมต์รวมตัวเดียว และคู่มือย่อของแต่ละตัว |
| `/kiritor:skill-explainer chain dev-workflow codebase-summary-kt-springboot requirement-version-resolver` | เหมือนแบบบน แต่ให้ skill หาลำดับเอง จากไฟล์ที่แต่ละตัวเขียนและอ่าน และจากการที่ skill หนึ่งเรียกอีกตัว แล้วบอกว่าลำดับมาจากไหน |

ปกติจะอ่านทีละตัวใน session เดียว ถ้าใส่ `parallel` จะให้ subagent อ่านตัวละตัวพร้อมกัน ซึ่งเร็วขึ้นแต่ใช้ token มากขึ้น

ตัวอย่างคู่มือแบบต่อกัน: [examples/skill-explainer/dev-chain.CHAIN-GUIDE.md](examples/skill-explainer/dev-chain.CHAIN-GUIDE.md)

### อ่านเป็นหน้าเว็บ (`html`)

ใส่ `html` ต่อท้ายคำสั่ง แล้วจะได้ไฟล์ HTML ไฟล์เดียวไว้เปิดใน browser มีสารบัญด้านข้าง ตารางที่อ่านง่าย (แถวที่มี ⚠️ หรือ 🔴 จะมีสีเตือน) ปุ่ม Copy บนกล่องคำสั่งและพรอมต์ และสลับโหมดมืดตามเครื่อง เปิดได้แบบ offline และพิมพ์ออกมาได้

```
/kiritor:skill-explainer requirement-version-resolver > codebase-summary-kt-springboot > dev-workflow html
```

แปลงคู่มือ markdown ที่มีอยู่แล้วเป็น HTML เองก็ได้:

```bash
node kiritor/skills/skill-explainer/scripts/guide-html.mjs kiritor/examples/skill-explainer/dev-chain.CHAIN-GUIDE.md
```

ตัวอย่าง: [dev-chain.CHAIN-GUIDE.html](examples/skill-explainer/dev-chain.CHAIN-GUIDE.html) และ [next-js-starto.GUIDE.html](examples/skill-explainer/next-js-starto.GUIDE.html) (ดาวน์โหลดแล้วเปิดใน browser เพราะ GitHub จะแสดงเป็น source)

สคริปต์ inventory รับหลายโฟลเดอร์ได้ แล้วพิมพ์ส่วน "Links between skills" ต่อท้าย (`--chain` = ใช้ลำดับตามที่ใส่):

```bash
node kiritor/skills/skill-explainer/scripts/skill-inventory.mjs <skill-a> <skill-b> <skill-c> --chain
```

สร้างไฟล์ `.skill` ใหม่หลังแก้ skill:

```bash
cd kiritor/skills && rm -f ../skill-explainer.skill && zip -r -X ../skill-explainer.skill skill-explainer
```

## แดชบอร์ด progress

หน้าเว็บบนเครื่องคุณ (`http://127.0.0.1:7777`) บอกว่า AI ทำถึงขั้นไหนแล้ว ขั้นไหนรอคุณตอบ รันคำสั่งอะไร และแก้ไฟล์ไหน แยกการ์ดต่อ session ไม่ต้องรอดูแชทอย่างเดียว

**ไม่ต้องเรียกใช้:** ติดตั้ง plugin แล้ว hook ใน `hooks/hooks.json` ทำงานเองทุก session และเปิด server ให้เองแบบ background ตอนเริ่ม session คุณแค่เปิดหน้าเว็บ

| ส่วน | หน้าที่ | token |
|---|---|---|
| `progress/hook.mjs` | บันทึกเหตุการณ์ลง `~/.kiritor/progress/<session>.json` | 0 (รันนอก AI) |
| `progress/dashboard.mjs` + `dashboard.html` | server เล็กๆ ที่ `127.0.0.1` เท่านั้น ส่งข้อมูลให้หน้าเว็บทันทีที่มีอะไรเปลี่ยน ปิดตัวเองเมื่อไม่มีข้อมูลใหม่และไม่มีใครเปิดหน้าเว็บ 30 นาที | 0 |
| หัวข้อ `## Progress` ใน SKILL.md | ให้ skill พิมพ์ `▶ [n/N] <ขั้น>` เป็นบรรทัดเดียวก่อนเริ่มแต่ละขั้น หน้าเว็บจึงวาดไดอะแกรมขั้นตอนได้ | ประมาณ 10 ต่อขั้น |

**เปิด/ปิด** (ไม่ผ่าน AI จึงไม่เสีย token):

| วิธี | ปิดแค่ไหน |
|---|---|
| สวิตช์มุมขวาบนของหน้าเว็บ | ทั้งเครื่อง |
| `node ~/.kiritor/progress.mjs off` / `on` / `status` / `start` / `stop` | ทั้งเครื่อง |
| `"env": { "KIRITOR_PROGRESS": "0" }` ใน `.claude/settings.json` ของโปรเจกต์ | เฉพาะโปรเจกต์นั้น |
| `KIRITOR_PROGRESS=0 claude` | เฉพาะครั้งนั้น |

ตัวแปรอื่น: `KIRITOR_PORT` (port ตั้งต้น 7777 ถ้าไม่ว่างจะขยับไปตัวถัดไป), `KIRITOR_HOME` (ที่เก็บข้อมูล ตั้งต้น `~/.kiritor`), `KIRITOR_PROGRESS_SERVER=0` (บันทึกอย่างเดียว ไม่เปิด server)

**ไม่กระทบการทำงานของ skill:**
- ใช้แค่ hook ที่รันหลังเหตุการณ์ ไม่ใช้ `PreToolUse` ซึ่งบล็อก tool ได้
- hook ไม่พิมพ์อะไรออกมาเลย เพราะ output ของบาง event จะเข้า context ของ AI
- จบด้วย exit 0 เสมอ (`|| true`) และหยุดเองภายใน 1.5 วินาที
- test ตรวจทุกข้อนี้ รวมกรณี input พังและกรณีเขียนไฟล์ไม่ได้

**ความเป็นส่วนตัว:**
- เก็บชื่อคำสั่งและ path ของไฟล์ ไม่เก็บเนื้อหาไฟล์ output ของคำสั่ง หรือข้อความที่คุณพิมพ์ (เก็บเฉพาะ `/ชื่อ-skill`)
- ค่าที่หน้าตาเหมือน token หรือ password ถูกแทนด้วย `***`
- server รับเฉพาะ `127.0.0.1` และสวิตช์กับปุ่มลบรับคำสั่งเฉพาะจากหน้าเว็บของตัวเอง
- ลบข้อมูลเก่ากว่า 7 วันเอง

**skill ที่ไม่มี `## Progress`** (เช่น skill นอก kiritor) ยังขึ้นเป็นการ์ดแบบ timeline ถ้าอยากได้ไดอะแกรม ให้เพิ่มหัวข้อนี้ใน SKILL.md ของ skill นั้น ไม่ต้องเชื่อมอะไรกับ kiritor

Copilot: ดูข้อจำกัดใน [README-copilot.md](README-copilot.md#แดชบอร์ด-progress-กับ-copilot)

## เพิ่ม skill ใหม่ใน kiritor

1. copy [`templates/SKILL.template.md`](templates/SKILL.template.md) ไปเป็น `kiritor/skills/<ชื่อ>/SKILL.md` แล้วแก้ (frontmatter ต้องมี `name` ที่ตรงกับชื่อโฟลเดอร์ ใช้ได้แค่ตัวเล็ก ตัวเลข และ `-` ไม่อย่างนั้น Copilot จะไม่โหลด skill และต้องมี `description` ถ้ารับ argument ให้ใส่ `argument-hint` ด้วย) ส่วน `references/`, `scripts/` และ `assets/` ใส่ตามที่ต้องใช้
2. คงหัวข้อ `## Progress` ไว้ ใส่รายชื่อขั้นจริงหลัง `Stages:` และให้เลขใน `▶ [n/N]` ตรงกับจำนวนขั้น (test `tests/kiritor/progress.test.mjs` fail ถ้าไม่มีหรือไม่ตรง)
3. ไฟล์ทุกไฟล์ในโฟลเดอร์ต้องมี markdown อ้างถึง test `tests/kiritor/skill-inventory.test.mjs` จะตรวจ skill ทุกตัวใน `kiritor/skills/` เอง และจะ fail ถ้าเจอลิงก์เสีย (broken) หรือไฟล์ที่ไม่มีใครอ้างถึง (unlinked)
4. ถ้ามี script ให้เขียน test ไว้ที่ `tests/kiritor/<script>.test.mjs` แล้วรักษา coverage ไว้ที่ 95% ขึ้นไป
5. เพิ่มแถวในตารางด้านบนสุดของไฟล์นี้ เพิ่มหัวข้อ `/kiritor:<ชื่อ>` ของ skill และเพิ่มคำสั่งแตกไฟล์ `.skill` ใน [README-claude.md](README-claude.md) กับ [README-copilot.md](README-copilot.md)
6. แก้ `description` ใน `kiritor/.claude-plugin/plugin.json` และ `.claude-plugin/marketplace.json` แล้วขึ้น `version`
7. ลอง `/kiritor:skill-explainer <ชื่อ>` แล้วดูหัวข้อ "ช่องโหว่" ว่ามีอะไรที่ควรเติมลงใน SKILL.md
8. สร้างไฟล์ `.skill` ใหม่ทุกตัว แล้วตรวจ plugin:

```bash
cd kiritor/skills && for s in */; do s=${s%/}; rm -f ../$s.skill; zip -q -r -X ../$s.skill $s; done
```

```bash
node --test tests/kiritor/*.test.mjs && claude plugin validate ./kiritor && claude plugin validate .
```
