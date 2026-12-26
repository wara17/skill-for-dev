# kiritor

ชุดเครื่องมือสำหรับงาน dev รวม skill หลายตัวไว้ใน plugin เดียว ติดตั้งครั้งเดียวได้ทุกตัว เรียกด้วย `/kiritor:<ชื่อ skill>`

| skill | ทำอะไร |
|---|---|
| `next-js-starto` | วางกฎกลางให้ AI ในโปรเจกต์ Next.js และสร้าง CODEBASE.md (ดูหัวข้อถัดไป) |
| `kt-springboot-starto` | วางกฎกลางให้ AI ในโปรเจกต์ Kotlin + Spring Boot และสร้าง CODEBASE.md ในตัวเดียว: สแกน version และการใช้งานจริง (architecture, RestTemplate/RestClient/WebClient/Feign, data access, error, mapping, config, test ฯลฯ พร้อมจำนวนและไฟล์) แล้วเสนอกฎตาม version ของ Spring Boot แบบ 3 ระดับ: โค้ดใหม่ / ของเดิมใช้ต่อได้แต่ห้ามเพิ่ม / ห้ามใช้ (ดู [`kt-springboot-starto`](#kiritorkt-springboot-starto)) |
| `nocode-kt-ia` | วิเคราะห์ผลกระทบ (Impact Analysis) ของการแก้ในโปรเจกต์ Kotlin + Spring Boot โดยไม่แตะโค้ด: ไฟล์ที่โดน, contract API/DB/topic/config, breaking change, ความเสี่ยงพร้อมเหตุผล, ขนาดงาน, test ที่ต้องเพิ่ม และคำถามที่ต้องถามก่อนเริ่ม (ดู [`nocode-kt-ia`](#kiritornocode-kt-ia)) |
| `nocode-kt-change-review` | ตรวจโค้ดที่แก้ไปแล้วใน Kotlin + Spring Boot เทียบกับของเดิม โดยไม่แตะโค้ด: เพิ่มอะไร, แตะ function เดิมตรงไหน, งานเดิมพังไหม, API ไหนต้องเทส, contract ที่เปลี่ยน, ดีขึ้นหรือแย่ลง, ทำครบไหม, ควรแก้อย่างไร และพร้อม merge ไหม (ดู [`nocode-kt-change-review`](#kiritornocode-kt-change-review)) |
| `nocode-next-change-review` | ตรวจโค้ดที่แก้ไปแล้วใน Next.js เทียบกับของเดิม โดยไม่แตะโค้ด: export เดิมที่ถูกแก้, ที่ import ซึ่งยังไม่ได้แก้ตาม, หน้าและ route ที่ต้องเทส (layout ขยายไปทุกหน้าลูก), server/client boundary, rendering และ cache, env, dependency, test และ coverage gate (ดู [`nocode-next-change-review`](#kiritornocode-next-change-review)) |
| `nocode-next-code-review` | รีวิว **security และหลักการเขียนโค้ด** Next.js (ไม่ตัดสิน business logic) โดยไม่แตะโค้ด ทั้งโค้ดที่เป็นอยู่ (ทั้งแอป, โฟลเดอร์, ไฟล์) และงานที่เพิ่งทำ: ดีไหม, ตรงไหนควรแก้, แก้อย่างไร (โค้ดก่อน/หลัง), ข้อดีข้อเสียทั้งของที่เป็นอยู่และของวิธีแก้, ขนาดงาน และลำดับการแก้ (ดู [`nocode-next-code-review`](#kiritornocode-next-code-review)) |
| `nocode-bug-trace` | หาสาเหตุ bug จาก stack trace, log หรือข้อความ error ที่วางมา (Kotlin + Spring Boot, Next.js และ Go แบบเบา) โดยไม่แตะโค้ด ไม่รันแอป: root cause, บรรทัดและ function ที่พัง, blame, commit ที่น่าสงสัยเรียงตามคะแนนพร้อมเหตุผล, pattern ของ error ที่รู้จัก, endpoint/หน้าอื่นบนเส้นเดียวกันที่ต้องเทส, วิธีแก้ และ test ที่ควรเพิ่ม (ดู [`nocode-bug-trace`](#kiritornocode-bug-trace)) |
| `nocode-kt-upgrade-plan` | วางแผนอัปเกรด Spring Boot / Kotlin / Java / lib ในโปรเจกต์ Kotlin + Spring Boot โดยไม่แตะโค้ด: version ที่ใช้อยู่, เป้าหมายและขั้นตอน (2.7 ก่อน 3.x, 3.5 ก่อน 4.x), lib ที่ขวางหรือต้องขึ้นตาม, โค้ด config และ build ที่พัง พร้อม `path:line`, OpenRewrite recipe, ความเสี่ยง, test และขนาดงาน (ดู [`nocode-kt-upgrade-plan`](#kiritornocode-kt-upgrade-plan-และ-kiritornocode-next-upgrade-plan)) |
| `nocode-next-upgrade-plan` | วางแผนอัปเกรด Next.js / React / Node / lib โดยไม่แตะโค้ด: version ที่ติดตั้งจริง, ขั้นตอนทีละ major, lib ที่ขวาง (เช็ค peerDependencies กับ npm ได้), โค้ดที่พังหรือพฤติกรรมเปลี่ยน (async params, cache, middleware → proxy, Turbopack, React 19) พร้อม `path:line`, codemod, ความเสี่ยง, test และขนาดงาน (ดู [`nocode-next-upgrade-plan`](#kiritornocode-kt-upgrade-plan-และ-kiritornocode-next-upgrade-plan)) |
| `nocode-ac-plan` | วิเคราะห์ AC (Acceptance Criteria) ทั้ง Kotlin + Spring Boot และ Next.js โดยไม่แตะโค้ด: แต่ละ AC ต้องทำอะไรบ้าง, ข้อที่กำกวมหรือขาด, test case (ปกติ, ผิด, ขอบเขต, สิทธิ์) และระดับ test, ตัวอย่างข้อมูลปลอมจาก DTO / zod จริง และผลที่ควรได้ ถ้าเขียนโค้ดไปแล้วจะบอกด้วยว่ามีพฤติกรรมไหนที่ยังไม่มี AC และเสนอ AC ใหม่ (ดู [`nocode-ac-plan`](#kiritornocode-ac-plan)) |
| `skill-explainer` | อ่าน skill อื่น (ตัวเดียว, หลายตัวเพื่อเทียบกัน หรือหลายตัวที่ทำงานต่อกัน) แล้วเขียนคู่มือ: วิธีเรียก, สิ่งที่จะถาม, พรอมต์พร้อมใช้, ตัวอย่างผลลัพธ์, ช่องโหว่ และ template พรอมต์เสริม (ดู [`skill-explainer`](#kiritorskill-explainer)) |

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
| `docs/codebase/CODEBASE.md` | สรุปโปรเจกต์: route, feature, data flow, integration, คำสั่งรัน ให้งานถัดไปอ่านแทนการไล่อ่านทั้ง repo (แทน `codebase-summary-nextjs`) |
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
- **ทุกโหมดอ่าน version ก่อน:** อ่าน Next/React ที่ติดตั้งจริงจาก lockfile แล้วเลือกกฎตามยุค เช่น Next 13–14 ไม่ใช้ `await params` และต้องใส่ cache ของ `fetch` เอง, React 18 ใช้ `useFormState`, ต่ำกว่า 16 ใช้ `middleware.ts` โค้ดตั้งต้นให้เฉพาะ Next 15+ ถ้าหา version ไม่เจอจะถาม (`references/version-gates.md`)
- **codebase:** `/kiritor:next-js-starto codebase` อัปเดตแค่ `docs/codebase/CODEBASE.md` ไม่ถาม ไม่แตะกฎ ใช้ก่อนเริ่มงานใหญ่เมื่อไฟล์ไม่มีหรือเก่ากว่า 2 สัปดาห์ (AGENTS.md บอก AI ให้ทำเอง)

พิมพ์ระบุ target ได้ เช่น `/kiritor:next-js-starto claude` ถ้าไม่ระบุจะสร้างไฟล์ให้ทั้ง Claude และ Copilot

## `/kiritor:kt-springboot-starto`

ตัวหลักของโปรเจกต์ Kotlin + Spring Boot ทำสองงานในตัวเดียว:
- **CODEBASE.md / STRUCTURE.md:** บอกว่าโค้ด**เป็นอย่างไร** สร้างใหม่หรืออัปเดตได้ทุกเมื่อที่เก่า (แทน `codebase-summary-kt-springboot`)
- **กฎใน `docs/conventions/` และ block ใน AGENTS.md:** บอกว่าโค้ด**ควรเขียนอย่างไร** เป็นสิ่งที่ทีมตัดสินใจ จะเปลี่ยนเฉพาะตอนรันเต็มหรือ `refresh` ที่ผู้ใช้ยืนยันแล้ว โหมด `codebase` ไม่แตะกฎเลย

### ทำไมต้องดู version

ตัวเลือกที่ "ถูก" ขึ้นกับ Spring Boot ที่ใช้อยู่ เช่น HTTP client:

| Spring Boot | โค้ดใหม่ | ของเดิม (ใช้ต่อได้ แต่ห้ามเพิ่ม) |
|---|---|---|
| < 3.2 | `RestTemplate` (หรือ `WebClient` ถ้าเป็น reactive) | - |
| 3.2 – 3.5 | `RestClient` + `@HttpExchange` | `RestTemplate` |
| 4.x | `RestClient` + HTTP service clients | `RestTemplate` |

**อ่าน version ก่อนเสมอ:** repo เก่า (Boot 1.x–2.x) ได้กฎของรุ่นนั้น ไม่ยัด API ใหม่เข้าไป ส่วนของใหม่จะไปอยู่ในหัวข้อ "Revisit after an upgrade" แทน repo ใหม่กว่าตาราง skill จะสั่งให้อ่าน release notes เพิ่ม ถ้าหา version ไม่เจอ (เช่นมาจาก parent POM ของบริษัท หรือ `settings.gradle`) จะ**ถาม ไม่เดา** แล้วรันใหม่ด้วย `boot=<version>` หลังอัปเกรด `refresh` จะบอกว่ามี gate ไหนเปิดเพิ่มตั้งแต่เขียนกฎครั้งก่อน

skill มีตาราง version gate (`references/version-gates.md`) ครอบคลุมเรื่องอื่นด้วย เช่น jakarta, ProblemDetail, `@ServiceConnection`, `JdbcClient`, virtual threads, `@MockitoBean`, structured logging, Jackson 3 จะไม่แนะนำของที่ใช้ไม่ได้ใน version นั้น และกฎทุกข้อที่ขึ้นกับ version จะเขียน Boot line กำกับไว้ เพื่อให้ `refresh` รู้ว่าต้องกลับมาดูอะไรหลังอัปเกรด

### ขั้นตอน

1. **สแกน** ด้วย `scripts/detect-kt-stack.mjs` (อ่านอย่างเดียว ไม่พิมพ์ค่า config ออกมา พิมพ์แค่ชื่อ key): version, gate ที่เปิด, architecture และ layer ที่ข้ามกันผิด, จำนวนการใช้งานแต่ละแบบพร้อมไฟล์ (เช่น `RestTemplate` 12 / `RestClient` 3), ความเสี่ยง, endpoint, entity, migration, คำสั่ง test/lint และอายุของ CODEBASE.md
2. **ตาราง Decision** พร้อมจำนวน ตัวที่ใช้ปนกันจะเป็น ❓ ให้ทีมเลือก ไม่เลือกแทน ของเก่าที่ยังใช้ได้แต่ไม่ควรเพิ่มจะเป็น 🕰️
3. **ยืนยันแผน** ก่อนเขียนไฟล์
4. **เขียน** AGENTS.md (block ≤ 50 บรรทัด), CLAUDE.md, Copilot pointer, `docs/codebase/CODEBASE.md`, `STRUCTURE.md` และ `docs/conventions/` (stack-decisions, architecture, api-and-errors, integration, data-access, kotlin-style, testing, security)
5. **ตรวจ** ว่า path และคำสั่งมีจริง ไม่มีค่า secret และลองตอบ test prompt ด้วยกฎที่เพิ่งเขียน

### วิธีใช้

```
/kiritor:kt-springboot-starto
```
ครั้งแรก: สแกน ถาม แล้วเขียนทุกไฟล์

```
/kiritor:kt-springboot-starto codebase
```
อัปเดตแค่ CODEBASE.md (แก้เฉพาะ section ที่ไฟล์เปลี่ยนตั้งแต่ commit ล่าสุดในหัวไฟล์ ถ้าเปลี่ยนเกิน 30% จะสร้างใหม่) AGENTS.md จะบอก AI ให้รันเองก่อนงานใหญ่เมื่อไฟล์ไม่มีหรือเก่ากว่า 2 สัปดาห์

```
/kiritor:kt-springboot-starto refresh
```
หลังอัปเกรด Boot หรือเปลี่ยน stack: แสดงเฉพาะสิ่งที่เปลี่ยน เช่นขึ้น 3.4 แล้วเสนอ `@MockBean` → `@MockitoBean` ให้ยืนยันก่อน

```
/kiritor:kt-springboot-starto module=payment-service
```
สำหรับ multi-module

รันสคริปต์ตรงๆ ก็ได้:

```bash
node kiritor/skills/kt-springboot-starto/scripts/detect-kt-stack.mjs <repo> [--json]
```

`scripts/kt-upgrade.mjs`, `scripts/kt-rules.mjs` และ `scripts/versions.mjs` เป็นสำเนาจาก `nocode-kt-upgrade-plan` (ใช้อ่าน version) มี test เช็คว่าเหมือนกัน มี test 16 ตัวที่ `tests/kiritor/kt-starto.test.mjs` (coverage lines 100%, branches 97%)

**ย้ายจาก `codebase-summary-kt-springboot`:** CODEBASE.md เดิมใช้ต่อได้ skill จะอัปเดตต่อจากของเดิม พอใช้ตัวนี้แล้ว ให้ถอน `codebase-summary-kt-springboot` และ `codebase-summary-kotlin-springboot` ออก ไม่อย่างนั้น AI อาจเรียก skill สรุปสองตัว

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

สคริปต์ inventory รับหลายโฟลเดอร์ได้ แล้วพิมพ์ส่วน "Links between skills" ต่อท้าย (`--chain` = ใช้ลำดับตามที่ใส่):

```bash
node kiritor/skills/skill-explainer/scripts/skill-inventory.mjs <skill-a> <skill-b> <skill-c> --chain
```

สร้างไฟล์ `.skill` ใหม่หลังแก้ skill:

```bash
cd kiritor/skills && rm -f ../skill-explainer.skill && zip -r -X ../skill-explainer.skill skill-explainer
```

## `/kiritor:nocode-kt-ia`

ทำ Impact Analysis ก่อนลงมือแก้โปรเจกต์ Kotlin + Spring Boot **อ่านอย่างเดียว ไม่แก้ source, test, config หรือ migration และไม่รัน build/test/app** ไฟล์เดียวที่เขียนได้คือรายงาน และเขียนเฉพาะเมื่อใส่ `save`

```
/kiritor:nocode-kt-ia เพิ่มเหตุผลการยกเลิก order ให้ส่งไปที่ payment ด้วย
```

```
/kiritor:nocode-kt-ia OrderService#cancel table:orders depth=3 save
```

รับได้ทั้งข้อความ requirement, Jira key (ถ้ามี `requirement-version-resolver` จะเรียกให้ก่อน), PR/branch หรือระบุเป้าหมายตรงๆ:

| เขียนแบบนี้ | หมายถึง |
|---|---|
| `OrderService` | class / interface / object / enum |
| `OrderService#cancel` | เฉพาะที่เรียก `.cancel(` และใช้ type นั้น รวม class ที่ implement |
| `/api/orders` | endpoint (เทียบ prefix ทั้ง class + method mapping) |
| `table:orders` | ตาราง: `@Table`/`@Entity`, native query, ไฟล์ migration |
| `config:shop.order.max-items` | config key ใน `application*.yml/properties`, `@Value`, `@ConfigurationProperties` (แสดงแค่ key ไม่แสดงค่า) |
| `topic:order-created` | `@KafkaListener`, `KafkaTemplate.send`, config |

ขั้นตอน: อ่าน `CODEBASE.md` ถ้ามี (ไม่มีก็รัน index) → แปลง requirement เป็นจุดที่ต้องแก้ → สแกนด้วย `scripts/ia-scan.mjs` → อ่านไฟล์จริงแล้วแยก ต้องแก้ / ต้องตรวจ / ไม่กระทบ → ไล่ checklist ของ Kotlin/Spring (`references/kt-spring-checklist.md`) → ให้คะแนนความเสี่ยงตาม `references/risk-rubric.md` → เขียนรายงานตาม `references/report-template.md`

รายงานมี: TL;DR (ความเสี่ยงรวม, ขนาด S/M/L, breaking ไหม, คำแนะนำ), ไฟล์ที่โดนพร้อม `path:line`, contract, breaking change, data/migration, test ที่ต้องแก้/เพิ่ม, ตารางความเสี่ยง, คำถาม 🔴/🟡 และข้อจำกัด ไม่ประเมินเป็นชั่วโมงหรือวัน

ใส่ `quick` จะได้แบบประเมินคร่าวๆ (30–60 บรรทัด) ไว้ใช้ตอนวางแผนหรือแตกงาน

ใส่ `save` จะบันทึกที่ `.task/{slug}-ia.md` ข้างไฟล์ `.task/{slug}-ac.md` ของ `dev-workflow` และใช้แท็ก 🔴/🟡 แบบเดียวกัน จึงส่งต่อให้ `dev-workflow` ทำต่อได้เลย ถ้าจะถอดหรือ revert feature ให้ใช้ `revert-impact-assessment` แทน

สคริปต์ใช้เองได้:

```bash
node kiritor/skills/nocode-kt-ia/scripts/ia-scan.mjs <project-root> --index
```

```bash
node kiritor/skills/nocode-kt-ia/scripts/ia-scan.mjs <project-root> --seed OrderService#cancel --seed table:orders --depth 2
```

สคริปต์สแกนด้วย regex ไม่ใช่ compiler จึงอาจพลาด reflection, ชื่อที่ประกอบจาก string และ consumer นอก repo skill จึงให้อ่านไฟล์ยืนยันทุกรายการ มี test 21 ตัวที่ `tests/kiritor/ia-scan.test.mjs` (coverage lines 99%, branches 97%, functions 96%)

## `/kiritor:nocode-kt-change-review`

ตรวจโค้ดที่**แก้ไปแล้ว** เทียบกับของเดิม ใช้คนเดียวได้ ไม่ต้องรัน `nocode-kt-ia` ก่อน **ไม่แก้โค้ด ไม่ commit ไม่ checkout ไม่ stash** วิธีแก้จะเขียนเป็นข้อเสนอในรายงานเท่านั้น และเขียนไฟล์รายงานเฉพาะเมื่อใส่ `save`

| เขียนแบบนี้ | เทียบอะไรกับอะไร |
|---|---|
| `branch` | ก่อนแก้ (merge-base กับ base) ↔ ทุก commit ใน branch |
| `commit=abc123` / `commit=abc123..def456` | commit เดียว หรือเป็นช่วง |
| `wip` | ก่อนแก้ ↔ โค้ดตอนนี้ (commit แล้ว + ยังไม่ commit + ไฟล์ใหม่ที่ยังไม่ add) |
| `wip-only` | commit ล่าสุด ↔ เฉพาะที่ยังไม่ commit |
| `pr=42` | base ของ PR ↔ head ของ PR |
| ไม่ใส่ | ดูสถานะ git แล้วเลือกให้ ถ้ามีทั้งงานที่ commit แล้วและที่ยังไม่ commit จะถามครั้งเดียว (แนะนำ `wip`) |

"ก่อนแก้" นับจาก merge-base ไม่ใช่ปลาย main งานคนอื่นที่ merge เข้า main ระหว่างนั้นจึงไม่โผล่มา เปลี่ยน base ได้ด้วย `base=develop`

```
/kiritor:nocode-kt-change-review
```

```
/kiritor:nocode-kt-change-review branch JIRA-123 save
```

รายงานมี:
- **งานเดิมยังทำงานได้ไหม:** function เดิมที่ถูกแก้ (signature, annotation, เนื้อใน) เปลี่ยนจากเดิมอย่างไร ตั้งใจหรือเปล่า caller ไหน**ยังไม่ได้แก้ตาม** function หรือ class ที่ลบแต่ยังมีคนเรียก และ test เดิมที่ถูกลบหรือลด assertion
- **API ที่ต้องเทส:** endpoint REST/GraphQL ที่วิ่งไปถึงโค้ดที่ถูกแก้ แยก `direct` (handler เรียกตรง) กับ `possible` (ผ่านชั้นอื่น) บอกว่ามี test ครอบหรือยัง และควรลองเคสอะไร รวม listener และ job ด้วย
- **contract ก่อน → หลัง:** endpoint ที่เพิ่มหรือลบ, entity (เตือนถ้าแก้ entity แต่ไม่มี migration), config key, topic, GraphQL schema, build file
- **ดีขึ้นหรือแย่ลง** ทีละด้านตาม `references/review-axes.md` พร้อมหลักฐาน โดยแยกปัญหาเดิมที่มีอยู่ก่อนแล้วออกมา
- **ทำครบไหม:** เทียบกับ AC (`.task/{slug}-ac.md`) และ IA (`.task/{slug}-ia.md`) ถ้ามี แยกเป็น ขาด / เกิน / ความเสี่ยงที่ IA เตือนไว้
- **ความเสี่ยง, วิธีแก้** (ต้องแก้ก่อน merge / ควรแก้ / แก้ได้ก็ดี) และ**คำตัดสิน**

`run-tests` (เลือกเปิด): รัน test ใน `git worktree` ชั่วคราว แล้วเอา test ของ base มารันกับโค้ดใหม่ เพื่อดูว่างานเดิมยังผ่านไหม ใช้ได้กับ `branch`, `commit` และ `pr` เท่านั้น

`save` จะบันทึกที่ `.task/{slug}-review.md`

สคริปต์ใช้เองได้:

```bash
node kiritor/skills/nocode-kt-change-review/scripts/change-review.mjs <repo> --mode branch
```

`scripts/git-range.mjs` (ส่วนเลือกช่วงที่เทียบ) ใช้ร่วมกับ `nocode-next-change-review` ส่วน `scripts/ia-scan.mjs` และ `references/risk-rubric.md` เป็นสำเนาจาก `nocode-kt-ia` (ไฟล์ `.skill` แต่ละตัวจะได้ใช้ได้ครบในตัวเอง) ถ้าแก้ไฟล์ใน `nocode-kt-ia` ให้ copy มาทับด้วย มี test คอยเช็คว่าสองฝั่งเหมือนกัน มี test 19 ตัวที่ `tests/kiritor/change-review.test.mjs` ใช้ git repo จริง (coverage lines 100%, branches 96%, functions 100%)

## `/kiritor:nocode-next-change-review`

ตัวคู่ของ `nocode-kt-change-review` สำหรับ Next.js (App Router และ Pages Router, TS และ JS) ใช้โหมดเทียบชุดเดียวกัน (`branch`, `commit=`, `wip`, `wip-only`, `pr=`, ไม่ใส่ = เลือกให้) **ไม่แก้โค้ด ไม่ติดตั้งแพ็กเกจในโปรเจกต์ ไม่ commit ไม่ checkout**

```
/kiritor:nocode-next-change-review
```

```
/kiritor:nocode-next-change-review branch run-checks save
```

ต่างจากตัว Kotlin ตรงที่หาผลกระทบผ่าน **import graph** (อ่าน `tsconfig` paths, re-export, `index`, namespace และ dynamic import) แล้วไล่ขึ้นไปจนถึงหน้า, route handler, server action และ middleware รายงานมี:

- **ของเดิมยังทำงานได้ไหม:** export ที่ signature หรือเนื้อในเปลี่ยน หรือเลิก export, ที่ import ซึ่ง**ยังไม่ได้แก้ตาม**, export ที่ลบแต่ยังมีคน import
- **หน้าและ route ที่ต้องเทส:** `direct` / `possible` พร้อม test ที่ครอบ (test ที่ import ไฟล์นั้น หรือ e2e ที่เรียก path นั้น) แก้ `layout.tsx` จะลิสต์ทุกหน้าใต้ layout ให้ และแก้ middleware จะบอกว่าโดนทุก route ที่ matcher ครอบ
- **contract:** หน้าและ route handler ที่เพิ่มหรือลบ, method ที่เปลี่ยน, server action (มี validation / auth check / revalidate ไหม), matcher ของ middleware ก่อน → หลัง, `next.config`
- **server / client boundary:** client component อ่าน env ที่ไม่ใช่ `NEXT_PUBLIC_`, import ของฝั่ง server (รวมผ่านไฟล์ที่มี `server-only`), `'use server'` export ที่ไม่ใช่ async
- **rendering และ cache:** หน้าที่กลายเป็น dynamic เพราะเพิ่ม `cookies()`/`headers()`, route segment config, `fetch` cache, TanStack Query key, `metadata`
- **env (ชื่อเท่านั้น) และ dependency:** major/minor/patch, แพ็กเกจหลัก (`next`, `react`, `typescript`), version ที่ไม่ล็อก
- **test และ coverage gate:** test ที่ถูกลบ ถูกลด `expect` หรือเพิ่ม `.skip`/`.only`, threshold ที่ลดลง, `exclude` หรือ ignore pragma ที่เพิ่มเข้ามา
- ไล่ checklist ของ Next และให้คะแนนดีขึ้นหรือแย่ลง โดยเทียบกับ `AGENTS.md` และ `docs/conventions/` ที่ `next-js-starto` สร้างไว้

`run-checks` (เลือกเปิด): ใน `git worktree` ชั่วคราว ติดตั้งตาม lockfile แล้วรัน `tsc --noEmit`, lint, test:coverage และ build จากนั้นเอา test ของ base มารันกับโค้ดใหม่ TypeScript error จะเป็นรายการที่ import พังแบบแม่นยำ ใช้ได้กับ `branch`, `commit` และ `pr`

`save` จะบันทึกที่ `.task/{slug}-review.md`

```bash
node kiritor/skills/nocode-next-change-review/scripts/next-review.mjs <app-root> --mode branch
```

`scripts/git-range.mjs` เป็นสำเนาเดียวกับใน `nocode-kt-change-review` มี test เช็คว่าเหมือนกัน มี test 20 ตัวที่ `tests/kiritor/next-review.test.mjs` ใช้ git repo จริง (coverage lines 100%, branches 95%, functions 100%)

## `/kiritor:nocode-next-code-review`

รีวิวว่าโค้ด Next.js **ดีหรือไม่ดี ตรงไหนควรแก้ แก้อย่างไร และแต่ละทางมีข้อดีข้อเสียอะไร** ใช้ได้ทั้ง App Router และ Pages Router **ไม่แก้โค้ด ไม่รันแอป**

ดู 2 เรื่องหลัก: **security** (เช็ค session และเจ้าของข้อมูล, validate input, XSS, CSRF, SSRF, secret, cookie, ข้อมูลที่หลุดไป browser) และ**หลักการเขียน** (แบ่ง component ดีไหม, ใช้ hook และ state ถูกไหม, แบ่ง server/client, ชื่อ, ความซ้ำ, type, error, test) **ไม่ตัดสิน business**: กฎ, สูตรคำนวณ, สิทธิ์ของ role, requirement หรือ feature ที่ขาด

| อยากรู้ว่า | ใช้ |
|---|---|
| โค้ดนี้เขียนดีไหม ควรแก้อะไร แก้อย่างไร คุ้มไหม | `nocode-next-code-review` |
| แก้แล้วของเดิมพังไหม ต้องเทสหน้าไหน พร้อม merge ไหม | `nocode-next-change-review` |

รีวิวทั้งโปรเจกต์:

```
/kiritor:nocode-next-code-review all
```

เฉพาะบางส่วน:

```
/kiritor:nocode-next-code-review src/features/orders
```

งานที่เพิ่งทำ (แยกปัญหาใหม่ออกจากปัญหาเดิมให้) และบันทึกรายงาน:

```
/kiritor:nocode-next-code-review wip save
```

ตัวเลือกอื่น: `wip-only`, `branch`, `commit=`, `pr=`, `focus=security,performance` ถ้าไม่ใส่อะไรเลยจะเลือกจากสถานะ git ให้ ถ้าไม่มีอะไรเปลี่ยนจะรีวิวทั้งแอป

ในรายงานมี:

- **ผลรายด้าน:** security, การออกแบบ component, hook และ state, server/client boundary, data และ cache, clean code, โครงสร้าง, error handling, performance, accessibility, type, test
- **ข้อดีที่ควรเก็บไว้** พร้อม `path:line`
- **สิ่งที่ควรแก้** ทุกข้อ 🔴/🟡 มีข้อดีข้อเสียของที่เป็นอยู่, โค้ดก่อน/หลัง, ข้อดีข้อเสียของวิธีแก้, ขนาดงาน S/M/L และวิธีตรวจว่าแก้ถูก ถ้ามีหลายทางจะเทียบให้แล้วแนะนำทางเดียว
- **ลำดับการแก้** ส่งต่อให้ `dev-workflow` ทำได้

สคริปต์ `scripts/code-scan.mjs` หาจุดน่าสงสัย 44 แบบ (เช่น server action ที่ไม่เช็คสิทธิ์, token ใน localStorage, client component ที่ลากโค้ดฝั่ง server มาด้วย, `await` ที่ควรทำพร้อมกัน) ตาม version ของ Next ที่ติดตั้งจริง แล้ว AI ต้องอ่านโค้ดยืนยันก่อนรายงานทุกข้อ รันเองได้:

```bash
node kiritor/skills/nocode-next-code-review/scripts/code-scan.mjs <app-root> [--path src/features/orders | --mode wip]
```

`scripts/next-review.mjs` และ `scripts/git-range.mjs` เป็นสำเนาจาก `nocode-next-change-review` มี test เช็คว่าเหมือนกัน test ของตัวนี้อยู่ที่ `tests/kiritor/next-code-review.test.mjs`

## `/kiritor:nocode-bug-trace`

วาง stack trace, log, ข้อความ error, error ใน browser console หรือ `digest` ของ Next แล้วให้ไล่หาว่าพังที่ไหน เพราะอะไร และ commit ไหนน่าจะทำให้พัง ใช้ได้ทั้ง Kotlin + Spring Boot (trace ของ JVM จึงใช้กับ Java ได้ด้วย), Next.js และ Go แบบเบา **ไม่แก้โค้ด ไม่รันแอป ไม่ต่อกับ log หรือ production เอง ใช้เฉพาะสิ่งที่วางมา ไม่รัน `git bisect` (จะพิมพ์คำสั่งให้ไปรันเอง)**

```
/kiritor:nocode-bug-trace <วาง stack trace ตรงนี้>
```

```
/kiritor:nocode-bug-trace good=v1.4.0 save <วาง log ตรงนี้>
```

รายงานมี:

- **error:** exception ทั้งสาย และ root cause (`Caused by:` ตัวสุดท้าย) ไม่ใช่ตัวที่ห่อไว้ข้างนอก
- **บรรทัดที่พัง:** แปลง frame เป็นไฟล์และบรรทัดใน repo (JVM ใช้ package + ชื่อไฟล์ ส่วน JS รองรับ `webpack-internal`, Turbopack `[project]`, path เต็ม, `file://` และไฟล์ใน `.next/server` ซึ่งจะบอกว่าบรรทัดเชื่อไม่ได้) ตัด frame ของ framework (Spring, Hibernate, Jackson, proxy, Next, React, `node_modules`) ออกให้ แล้วแสดงโค้ดรอบบรรทัด, function ที่ครอบ, `git blame` และ commit ที่เคยแก้บรรทัดนั้น
- **ข้อความ error มาจากไหน:** ค้นข้อความด้วย `git grep` (ตัด id และตัวเลขออกก่อน) และหา commit ที่เพิ่มหรือลบชื่อที่อยู่ในข้อความด้วย `git log -S`
- **commit ที่น่าสงสัย:** เรียงตามคะแนนพร้อมเหตุผลว่าทำไม (แก้บรรทัดที่พัง, แก้ไฟล์ใน trace, แก้ตรงที่ throw ข้อความนี้) และถ้าบอก `good=` จะได้คำสั่ง `git bisect` ไว้รันเอง
- **pattern ที่รู้จัก:** 27 แบบของ Kotlin/Spring (lazy loading, transaction, constraint, Jackson, bean, pool, timeout, ...) 24 แบบของ Next (hydration, async `params`/`cookies()` ใน Next 15, server/client boundary, `redirect()` ที่ถูก catch, digest, Server Action หาไม่เจอ, env, ...) และ 16 แบบของ Go (nil pointer, nil map, deadlock, concurrent map writes, data race, context deadline, `sql: no rows`, ...) แต่ละแบบมีวิธียืนยันและวิธีแก้ใน `references/kotlin-bugs.md`, `references/next-bugs.md` และ `references/go-bugs.md`
- **เส้นเดียวกันที่อาจพังด้วย:** Kotlin ได้ caller อื่นของ `Class#method` และ endpoint / listener / job ที่วิ่งมาถึง ส่วน Next ได้ไฟล์ที่ import function นั้น และหน้า / route handler / layout / middleware ที่ไปถึง พร้อม test ที่ครอบ (ไม่มี = 🔴)
- **วิธีแก้** (แก้ที่ต้นทางของค่าที่ผิด ไม่ใช่แค่บรรทัดที่พัง), สิ่งที่ไม่ควรทำ และ test ที่ควรเพิ่มเพื่อจับ bug นี้
- สาเหตุทุกข้อติดสถานะ **Confirmed / Likely / Ruled out** และจะ mask token, email, id ของลูกค้าที่ติดมากับ log ให้

**Go (แบบเบา):** อ่าน `panic:` / `fatal error:` พร้อม goroutine dump และผลของ `go test` ได้ แปลง frame เป็นไฟล์และบรรทัด ต่อ blame และจัดอันดับ commit ได้เหมือน Kotlin และ Next แต่ส่วน "เส้นเดียวกัน" ใช้ `git grep` หาจากชื่อ function (ไม่ได้เช็ค type) แล้วบอกว่าไฟล์ไหนเป็น HTTP handler หรือ consumer

ภาษาอื่น (Python, PHP, ...) จะได้แค่ส่วนที่เป็น git ล้วน คือค้นข้อความ error, blame และ `log -S`

`run-tests` (เลือกเปิด): รันเฉพาะ test ที่เกี่ยวข้องใน `git worktree` ชั่วคราว `save` จะบันทึกที่ `.task/{slug}-bug.md` แล้วส่งต่อให้ `dev-workflow` แก้ และใช้ `nocode-kt-change-review` / `nocode-next-change-review` ตรวจหลังแก้

```bash
node kiritor/skills/nocode-bug-trace/scripts/bug-trace.mjs <repo-root> --trace <file> [--since <date>] [--good <ref>]
```

`scripts/ia-scan.mjs` เป็นสำเนาจาก `nocode-kt-ia` ส่วน `scripts/next-review.mjs` และ `scripts/git-range.mjs` เป็นสำเนาจาก `nocode-next-change-review` มี test เช็คว่าเหมือนกัน มี test 23 ตัวที่ `tests/kiritor/bug-trace.test.mjs` ใช้ git repo จริงทั้งฝั่ง Kotlin, Next และ Go (coverage lines 100%, branches 95%)

## `/kiritor:nocode-kt-upgrade-plan` และ `/kiritor:nocode-next-upgrade-plan`

วางแผนก่อนอัปเกรด version ว่าตอนนี้อยู่ที่ไหน ควรไปที่ไหน อะไรขวาง โค้ดตรงไหนพังในแต่ละขั้น (`path:line`) ควรทำเป็นขั้นอย่างไร ต้องเทสอะไร และงานใหญ่แค่ไหน แยกเป็นสองตัวตาม stack เพราะความรู้เรื่องการอัปเกรดของ Spring กับ Next แทบไม่ซ้ำกัน **ทั้งสองตัวไม่แก้โค้ด ไม่แก้ไฟล์ build หรือ `package.json` ไม่รัน install / build / codemod ใน repo** (codemod และ OpenRewrite recipe จะเป็นคำสั่งให้ไปรันเอง)

### วิธีใช้: Spring Boot + Kotlin

```
/kiritor:nocode-kt-upgrade-plan
```

ไม่ใส่อะไร: อ่าน version ปัจจุบัน แล้วเสนอเป้าหมายและเส้นทาง ถามยืนยันครั้งเดียวก่อนลงรายละเอียด

```
/kiritor:nocode-kt-upgrade-plan boot=3.5 java=21 online save
```

ระบุเป้าหมาย, ดู version ล่าสุดของ lib จาก Maven Central (`online`) และบันทึกรายงาน (`save`)

```
/kiritor:nocode-kt-upgrade-plan lib=springdoc online
```

อัปเกรด lib ตัวเดียว: ประกาศไว้ที่ไหน import ที่ไหนบ้าง ล่าสุดคือเวอร์ชันไหน อะไรเปลี่ยน และต้องขึ้นอะไรตาม

```
/kiritor:nocode-kt-upgrade-plan boot=4.0 try-build
```

`try-build` ลองเปลี่ยน version ของขั้นแรกแล้ว compile จริงใน `git worktree` ชั่วคราว ได้รายการ error จาก compiler แทนการเดา

รายงานมี:
- **version ปัจจุบัน** ของ Boot, Kotlin, Java (toolchain, `jvmTarget`, Dockerfile, `.sdkmanrc`), Gradle/Maven wrapper และ Spring Cloud พร้อมไฟล์และบรรทัด ถ้าตั้ง Java ไม่ตรงกันหลายที่จะเตือน อ่านได้ทั้ง Gradle Kotlin DSL, Groovy, version catalog (`libs.versions.toml`) และ Maven
- **ขั้นตอน** เช่น 2.6 → 2.7 → 3.0 → 3.5 → 4.0 และ version ขั้นต่ำของ Java, Kotlin, Gradle และ Spring Cloud train ที่เป้าหมายต้องใช้
- **lib ที่ขวางหรือต้องขึ้นตาม** เช่น Springfox (ต้องเปลี่ยนเป็น springdoc), springdoc 1.x → 2.x/3.x, Sleuth → Micrometer Tracing, artifact `javax.*`, hibernate-types, QueryDSL `jakarta`, module ของ Flyway 10, springmockk, Jackson 3, legacy OAuth และ Undertow พร้อม version ที่ pin ทับ BOM ของ Boot
- **โค้ด config และ build ที่ต้องแก้** แยก 🔴 พัง / 🟡 พฤติกรรมเปลี่ยน / ⚪ deprecated เช่น `javax` → `jakarta`, `WebSecurityConfigurerAdapter`, `antMatchers`, trailing slash, `@Type(type=)`, key ที่เปลี่ยนชื่อ (อ่าน YAML ที่ซ้อนกันได้), `@MockBean`, Jackson 3 และ `kotlinOptions`
- **OpenRewrite recipe** ของแต่ละขั้น (เตือนว่ารองรับ Kotlin ได้จำกัด) และ properties migrator
- ความเสี่ยง, test plan, ขนาดงานต่อขั้น และสิ่งที่ยังไม่รู้

### วิธีใช้: Next.js

```
/kiritor:nocode-next-upgrade-plan online
```

```
/kiritor:nocode-next-upgrade-plan next=15 react=19 online save
```

```
/kiritor:nocode-next-upgrade-plan lib=antd online
```

```
/kiritor:nocode-next-upgrade-plan next=16 try-build
```

`try-build` ติดตั้ง version ของขั้นแรกใน `git worktree` ชั่วคราว แล้วรัน `tsc --noEmit`, lint, test และ `next build` (ลอง codemod ในนั้นด้วยก็ได้)

รายงานมี:
- **version ที่ติดตั้งจริง** จาก lockfile (npm, pnpm, yarn, bun) และ Node จาก `engines`, `.nvmrc`, `.tool-versions`, Dockerfile และ CI
- **ขั้นตอนทีละ major** (14 → 15 → 16) พร้อม Node, React และ TypeScript ขั้นต่ำ (ถ้าเป็น Pages Router ล้วน Next 15 ยังใช้ React 18 ได้)
- **lib:** rule ที่รู้จัก เช่น antd v5 + React 19 ต้องใช้ patch, `@testing-library/react` 16, enzyme, `react-query` v3, styled-components v6, next-auth, next-i18next, `@types/react`, eslint และ `next lint` และเมื่อเปิด `online` จะเช็ค **peerDependencies** ของทุกแพ็กเกจว่า version ที่ติดตั้งอยู่และ version ล่าสุดรับ React/Next เป้าหมายได้ไหม (✅ / ⬆️ ต้องอัป / ⛔ ยังไม่มี version ที่รองรับ)
- **โค้ดที่ต้องแก้:** `params` / `cookies()` ที่ยังไม่ `await` (เตือนจนถึง 16 แม้จะอยู่ 15 แล้ว), `fetch` และ `GET` ที่ไม่ cache อีกต่อไป, `middleware.ts` → `proxy.ts`, custom webpack config กับ Turbopack, `@slot` ที่ไม่มี `default.tsx`, `revalidateTag`, `images`, และของที่ React 19 ลบออก (`ReactDOM.render`, `defaultProps`, string ref, `useRef()` ไม่มี argument, `JSX` namespace)
- **codemod ทางการ** ของแต่ละขั้น (แสดงเฉพาะตัวที่เกี่ยวกับโค้ดนี้) ความเสี่ยง, test plan และขนาดงาน

`save` ของทั้งสองตัวจะบันทึกที่ `.task/{slug}-upgrade.md` เอาไปส่งต่อให้ `dev-workflow` ทำทีละขั้น แล้วใช้ `nocode-kt-change-review` / `nocode-next-change-review` ตรวจหลังแต่ละขั้น

```bash
node kiritor/skills/nocode-kt-upgrade-plan/scripts/kt-upgrade.mjs <repo> --boot 3.5 [--online]
```

```bash
node kiritor/skills/nocode-next-upgrade-plan/scripts/next-upgrade.mjs <app-root> --next 16 [--online]
```

ข้อมูล version และ breaking change อยู่ใน `scripts/kt-rules.mjs` และ `scripts/next-rules.mjs` โดย skill จะสั่งให้อ่าน migration guide ทางการ (ลิสต์ไว้ใน `references/`) เพื่อยืนยันทุกครั้ง ถ้าเป้าหมายใหม่กว่าตาราง รายงานจะเตือน `scripts/versions.mjs` เป็นสำเนาเดียวกันทั้งสองตัว มี test เช็คว่าเหมือนกัน มี test 14 ตัวที่ `tests/kiritor/kt-upgrade.test.mjs` และ 10 ตัวที่ `tests/kiritor/next-upgrade.test.mjs` (coverage lines 100%, branches 95% ขึ้นไป)

## `/kiritor:nocode-ac-plan`

วิเคราะห์ AC ก่อนหรือหลังเขียนโค้ด: AC แต่ละข้อต้องทำอะไรบ้าง เทสอย่างไร ใช้ข้อมูลอะไร และควรได้ผลอะไร ใช้ได้ทั้ง Kotlin + Spring Boot และ Next.js (เลือกเองจากไฟล์ใน repo) และถ้ามีโค้ดที่แก้แล้ว จะเช็คกลับว่าโค้ดทำอะไรที่ AC ยังไม่ได้เขียนไว้ **ไม่แก้โค้ด ไม่รัน test หรือแอป** เขียนไฟล์ได้อย่างเดียวคือรายงานเมื่อสั่ง `save`

### วิธีใช้

```
/kiritor:nocode-ac-plan <วาง AC ที่นี่>
```

วาง AC ตรงๆ ในแชท (เป็นข้อ AC1, 1., - หรือ Given/When/Then ก็ได้) หรือบอก path ของไฟล์ AC ถ้ามีโค้ดที่แก้อยู่ จะเทียบให้ด้วย ถ้ามีทั้งที่ commit แล้วและยังไม่ commit จะถามว่าเอาแบบไหน

```
/kiritor:nocode-ac-plan docs/story-123.md plan
```

`plan` ดูแค่ AC ไม่เทียบกับโค้ดที่แก้

```
/kiritor:nocode-ac-plan docs/story-123.md branch base=develop qa csv save
```

เทียบกับ branch, รายงานขึ้นต้นด้วยตาราง test case สำหรับ QA และบันทึกเป็น `.task/{slug}-ac-plan.md` กับ `.task/{slug}-test-cases.csv`

โหมดเทียบโค้ด: `wip` (base → working tree), `branch` (base → HEAD), `wip-only` (เฉพาะที่ยังไม่ commit), `commit=<sha>` หรือ `commit=<a>..<b>`

รายงานมี:
- **AC แต่ละข้อ** เขียนใหม่เป็น Given/When/Then, คำที่กำกวม (เช่น "เร็ว", "ง่าย"), ตัวเลขที่ต้องเทสขอบ และ case ที่ AC ไม่ได้พูดถึง (สิทธิ์, ข้อมูลซ้ำ, ไม่พบ, ฯลฯ) ซึ่งกลายเป็นคำถาม
- **งานที่ต้องทำ** แยกตาม layer (API / service / DB / UI / config) พร้อมไฟล์ที่น่าจะเกี่ยว จับจากชื่อ endpoint, route, page, server action, DTO, zod schema และ entity
- **test case** แบบปกติ, ผิด, ขอบเขต และสิทธิ์ พร้อมระดับ test (unit / integration / e2e / manual)
- **ตัวอย่างข้อมูล** สร้างจาก validation จริงใน DTO (`@NotBlank`, `@Size`, `@Min`, `@Email` ...) และ zod (`.min`, `.max`, `.email`, `.enum` ...) เป็นข้อมูลปลอมทั้งหมด (`example.com`, ชื่อสมมติ)
- **ผลที่ควรได้** เช่น HTTP status, ข้อความ error, ข้อมูลใน DB, หน้าที่ redirect ไป
- **เทียบกับโค้ดที่แก้ (ถ้ามี):** พฤติกรรมที่โค้ดเพิ่มมา (endpoint, route, field, validation, error, status, auth, event, config/env, job, migration) ว่าตรงกับ AC ข้อไหน ✅ หรือ ❓ ยังไม่มี AC พร้อมร่าง AC ใหม่ให้ และ AC ที่ไม่เจอโค้ดที่แก้ตรงกัน

```bash
node kiritor/skills/nocode-ac-plan/scripts/ac-scan.mjs <repo> --ac <file|-> [--mode plan|wip|branch|wip-only] [--base <ref>] [--commit <sha>] [--json]
```

การจับคู่ AC กับโค้ดใช้ชื่อ (ไม่ได้อ่านความหมาย) skill จะให้ AI อ่านไฟล์ที่เจอเพื่อยืนยันอีกครั้ง `scripts/git-range.mjs` เป็นสำเนาเดียวกับใน `nocode-kt-change-review` มี test เช็คว่าเหมือนกัน มี test 12 ตัวที่ `tests/kiritor/ac-plan.test.mjs` ใช้ git repo จริงทั้งฝั่ง Kotlin และ Next (coverage lines 99%, branches 98%)

## เพิ่ม skill ใหม่ใน kiritor

1. สร้างโฟลเดอร์ `kiritor/skills/<ชื่อ>/` ที่มี `SKILL.md` (frontmatter ต้องมี `name` ที่ตรงกับชื่อโฟลเดอร์ ใช้ได้แค่ตัวเล็ก ตัวเลข และ `-` ไม่อย่างนั้น Copilot จะไม่โหลด skill และต้องมี `description` ถ้ารับ argument ให้ใส่ `argument-hint` ด้วย) ส่วน `references/`, `scripts/` และ `assets/` ใส่ตามที่ต้องใช้
2. ไฟล์ทุกไฟล์ในโฟลเดอร์ต้องมี markdown อ้างถึง test `tests/kiritor/skill-inventory.test.mjs` จะตรวจ skill ทุกตัวใน `kiritor/skills/` เอง และจะ fail ถ้าเจอลิงก์เสีย (broken) หรือไฟล์ที่ไม่มีใครอ้างถึง (unlinked)
3. ถ้ามี script ให้เขียน test ไว้ที่ `tests/kiritor/<script>.test.mjs` แล้วรักษา coverage ไว้ที่ 95% ขึ้นไป
4. เพิ่มแถวในตารางด้านบนสุดของไฟล์นี้ เพิ่มหัวข้อ `/kiritor:<ชื่อ>` ของ skill และเพิ่มคำสั่งแตกไฟล์ `.skill` ใน [README-claude.md](README-claude.md) กับ [README-copilot.md](README-copilot.md)
5. แก้ `description` ใน `kiritor/.claude-plugin/plugin.json` และ `.claude-plugin/marketplace.json` แล้วขึ้น `version`
6. ลอง `/kiritor:skill-explainer <ชื่อ>` แล้วดูหัวข้อ "ช่องโหว่" ว่ามีอะไรที่ควรเติมลงใน SKILL.md
7. สร้างไฟล์ `.skill` ใหม่ทุกตัว แล้วตรวจ plugin:

```bash
cd kiritor/skills && for s in */; do s=${s%/}; rm -f ../$s.skill; zip -q -r -X ../$s.skill $s; done
```

```bash
node --test tests/kiritor/*.test.mjs && claude plugin validate ./kiritor && claude plugin validate .
```
