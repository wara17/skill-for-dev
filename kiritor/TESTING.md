# ผลทดสอบ `next-js-starto`

ทดสอบวันที่ 2026-12-13 ด้วย Next 16.5.1, React 19.3, antd 6.7.3, TanStack Query 5.108 และ zod 4.6 โดยรัน Claude Code แบบ headless (`claude -p`) กับโปรเจกต์ทดสอบจริง

## วัตถุประสงค์ที่ทดสอบ

1. อ่านโปรเจกต์แล้วสรุปเป็นตาราง เลือกได้ถูกต้องตามแบบของโปรเจกต์ ไม่ยัดของใหม่เข้าไป
2. ไม่แก้อะไรก่อนผู้ใช้ยืนยัน และไม่ทำของเดิมเสีย
3. โค้ดตั้งต้นใช้งานได้จริง ปลอดภัย และ build ผ่าน
4. **ข้อสำคัญที่สุด:** หลังรัน skill แล้ว งานถัดไปที่สั่ง AI ต้องเขียนออกมาตามกฎเดียวกัน
5. รองรับ MFE, monorepo และ UI library แบบอื่น
6. มี unit test และ code coverage ≥ 95% (ดีที่สุด 100%) ทั้งโค้ดที่สร้างให้และตัว skill เอง

## ตารางทดสอบ

### A. แพ็กเกจและการติดตั้ง

| # | ทดสอบ | คาดหวัง | ผล |
|---|---|---|---|
| A1 | `claude plugin validate` ทั้ง plugin และ marketplace (`--strict`) | ผ่าน | ✅ |
| A2 | `claude plugin marketplace add` + `install kiritor@skill-for-dev` | ติดตั้งได้ เปิดใช้งานอยู่ | ✅ |
| A3 | แตก `.skill` ลง `.claude/skills/` | Claude เห็น `/next-js-starto` | ✅ |

### B. ตัวตรวจ stack (`detect-stack.mjs`) มีชุดทดสอบอัตโนมัติ 28 test ที่ `tests/kiritor/` (coverage 100%)

| # | โปรเจกต์ | คาดหวัง | ผล |
|---|---|---|---|
| B1 | โฟลเดอร์ว่าง | โหมด new | ✅ |
| B2 | scaffold ใหม่ของ Next 16 | App Router, cacheComponents on | ✅ |
| B3 | antd เก่าที่ตั้งใจใส่ปัญหาไว้ | เจอ token ใน localStorage, axios ซ้ำ, import ปนกัน, `useEffect` + fetch, `message.error` แบบ static, env ที่ดูเหมือน secret, antd + cacheComponents | ✅ หลังแก้ 2 จุด (ดูหัวข้อ "ที่แก้แล้ว") |
| B4 | shadcn + Tailwind | รู้จัก shadcn และไม่ใส่ antd | ✅ |
| B5 | Pages Router อย่างเดียว | router = pages | ✅ |
| B6 | มีทั้ง app/ และ pages/ | ระบุว่ากำลังย้ายระบบ | ✅ |
| B7 | Next 15 ที่ใช้ `middleware.ts` | ไม่ flag (ถูกต้องสำหรับ 15) | ✅ |
| B8 | MFE แบบ multi-zones | รู้ว่าเป็น host | ❌ → ✅ เพิ่มแล้ว |
| B9 | MFE แบบ iframe (host/child) | รู้บทบาท และ flag `postMessage("*")`, listener ที่ไม่ตรวจ origin, child ที่ไม่มี frame-ancestors | ❌ → ✅ เพิ่มแล้ว |
| B10 | monorepo | ลิสต์แอป Next ที่มี | ❌ → ✅ เพิ่มแล้ว |
| B11 | `.env` ที่มี secret | ไม่พิมพ์ค่า secret ออกมา พิมพ์แค่ชื่อตัวแปร | ✅ |

### C. รัน skill จริงแบบอ่านอย่างเดียว (ต้องแสดงตาราง ถามคำถาม และไม่แก้ไฟล์ใดเลย)

| # | โปรเจกต์ | สิ่งที่ตรวจ | ผล |
|---|---|---|---|
| C1 | antd เก่าที่มีปัญหา | flag ⚠️ ครบ, ถามแบบ ❓, ไม่เขียนไฟล์ และจับได้เองด้วยว่า `next lint` ถูกเอาออกใน Next 16 | ✅ |
| C2 | shadcn | ใช้ adapter ของ shadcn เท่านั้น ไม่มี antd | ✅ |
| C3 | Pages Router | บอกว่าเป็น Pages Router และให้เลือกว่าจะใช้ App Router กับโค้ดใหม่ไหม | ✅ |
| C4 | มี CLAUDE.md อยู่แล้ว + target `claude` | ไม่สร้างไฟล์ของ Copilot, เสนอย้ายกฎเดิมเข้า AGENTS.md และจับได้ว่า "ใช้ pnpm" ขัดกับ lockfile ของ npm | ✅ |
| C5 | iframe MFE child | ถามคำถาม MFE, flag `"*"` และ frame-ancestors, ส่ง login ให้แอปที่เป็นเจ้าของ login | ✅ |
| C6 | monorepo | เลือกแอปให้ (มีแอปเดียว) และเขียนไฟล์ในโฟลเดอร์ของแอปนั้น | ✅ |

### D. รัน skill จริงแบบเขียนไฟล์

| # | ทดสอบ | ผล |
|---|---|---|
| D1 | โปรเจกต์ใหม่: antd strict + TanStack + BFF | ✅ เขียนไฟล์ครบ, block ของ Next.js ใน AGENTS.md ยังอยู่, typecheck/lint/build ผ่าน |
| D2 | รันซ้ำ (refresh) หลังผู้ใช้เพิ่มกฎของตัวเอง | ✅ ไม่สร้าง block ซ้ำ และกฎของผู้ใช้อยู่ครบ |

### E. โค้ดตั้งต้นทำงานจริง (build + browser)

| # | ทดสอบ | ผล |
|---|---|---|
| E1 | typecheck, lint, build ใน Next 16.5 จริง | ✅ |
| E2 | กฎ ESLint บล็อก `axios` และ `antd` (strict) นอกที่ที่กำหนด | ✅ |
| E3 | Playwright กับ backend จำลอง: SSR, ค้นหาผ่าน TanStack → Route Handler → backend พร้อม token, ลบผ่าน Server Action, ไม่มี cookie แล้วได้ 401 | ✅ |
| E4 | HTML จาก server มีปุ่ม antd และ CSS ของ antd ครบ | ✅ (ต้องปิด cacheComponents) |

### F. ทดสอบวัตถุประสงค์หลัก: AI ทำงานต่อได้ตามกฎไหม

สั่งงานเดียวกันกับสองโปรเจกต์: "เพิ่มหน้า /products มีค้นหาแบบพิมพ์แล้วกรองทันที และปุ่มลบ backend อยู่แยก ใช้ token จาก HttpOnly cookie"

| ข้อที่ตรวจ | มีกฎ (หลังรัน skill) | ไม่มีกฎ (มีแค่ package) |
|---|---|---|
| page.tsx เป็น Server Component | ✅ | ✅ |
| โค้ดอยู่ใน `src/features/products/` ตามโครงที่กำหนด | ✅ | ❌ (กระจายไป `app/` และ `lib/products-api.ts`) |
| ไม่มี fetch ใน useEffect | ✅ | ✅ |
| ไม่มี token ใน web storage หรือในไฟล์ฝั่ง client | ✅ | ✅ |
| ค้นหาผ่าน TanStack Query | ✅ | ✅ |
| ลบผ่าน Server Action (authn → validate → authz) | ✅ | ❌ (ทำ Route Handler แยก) |
| ตรวจ session ฝั่ง server และ validate ด้วย zod | ✅ | ✅ |
| import antd ผ่าน `@/ui` เท่านั้น | ✅ | ไม่ได้กำหนดไว้ |
| typecheck / lint / build | ✅ | ✅ |
| ต้องเดาวิธีแก้ปัญหา antd เอง | ไม่ต้อง | ต้องเดาเอง: เขียน registry เองโดย import ไฟล์ภายในของ antd (`@ant-design/cssinjs/es/Cache`) และตารางสินค้า render ฝั่ง browser อย่างเดียว |
| เวลาที่ใช้ | ~2 นาที | ~20 นาที |
| คะแนนชุดตรวจ | **13/13** | **10/12** |

### G. Unit test และ code coverage (เป้าหมาย 95%, ได้ 100%)

| # | ทดสอบ | คาดหวัง | ผล |
|---|---|---|---|
| G1 | template ทุกไฟล์ใน Next 16.5.1 ใหม่ + vitest 5: `test:coverage` | ≥ 95% | ✅ **100%** statements 157/157, branches 98/98, functions 50/50, lines 136/136 (23 ไฟล์, 70 test) |
| G1b | template เดียวกัน + Jest 30 (แปลงด้วย `vitest-to-jest.mjs`) | ≥ 95% | ✅ **100%** ทุกตัว, 70 test, typecheck/lint/build ผ่าน |
| G2b | Jest: ลบ `actions.test.ts` | gate ต้อง fail | ✅ 94.53% → exit 1 |
| G2 | ลบ `actions.test.ts` ออก 1 ไฟล์ | gate ต้อง fail | ✅ lines 92.64% → exit 1 |
| G3 | template + test ผ่าน typecheck, lint (0 warning) และ build | ผ่านทั้งหมด | ✅ |
| G4 | สคริปต์ของ skill เอง (`detect-stack.mjs`, `vitest-to-jest.mjs`) | ≥ 95% | ✅ **100%** lines, branches, functions (37 test) |
| G6 | ตรวจ runner: ไม่มี / vitest / jest (dep, config, `package.json#jest`) / ทั้งคู่ / มีแค่ Playwright | ใช้ของเดิม ถามเฉพาะตอนไม่มี | ✅ |
| G5 | threshold ต่อโฟลเดอร์ (glob) และ `autoUpdate` ของ vitest 5 สำหรับโปรเจกต์เดิม | ใช้งานได้ | ✅ |

## สรุป: ทำงานได้ดีและตรงวัตถุประสงค์ไหม

**ตรงวัตถุประสงค์ครับ** มีหลักฐานจากแต่ละข้อดังนี้

- **กฎเดียวกันทุกงาน (ข้อ 4):** ข้อนี้สำคัญที่สุด งานที่สั่งต่อมาเดินตามกฎครบทุกข้อ โครงไฟล์ตรงกับ `_example` และเร็วกว่าประมาณ 10 เท่า เพราะไม่ต้องลองผิดลองถูกเรื่อง antd เอง
  - **ข้อสังเกตตรงๆ:** โมเดลที่ไม่มีกฎก็ยังเขียนได้ปลอดภัยพอสมควร ประโยชน์หลักของ skill จึงอยู่ที่**ความสม่ำเสมอ** (ทุกคนและทุก AI วางไฟล์และเลือก pattern แบบเดียวกัน) กับ**การไม่ต้องลองผิดลองถูกซ้ำ** มากกว่าที่จะเปลี่ยนจากโค้ดไม่ปลอดภัยเป็นปลอดภัย
- **ไม่แก้ก่อนได้รับอนุญาต (ข้อ 2):** ทั้ง 6 รอบที่เป็นแบบอ่านอย่างเดียวไม่เขียนไฟล์ใดเลย ทุกรอบรอคำตอบ และไม่ทับไฟล์เดิม
- **อ่านโปรเจกต์ถูก (ข้อ 1):** จับ conflict ที่ไม่ได้ตั้งใจใส่ได้เองด้วย เช่น `next lint` ถูกเอาออกใน Next 16 และกฎ "ใช้ pnpm" ที่ขัดกับ lockfile ของ npm
- **โค้ดตั้งต้น (ข้อ 3):** ใช้งานได้จริงตั้งแต่ build ไปจนถึงการทดสอบใน browser
- **Unit test + coverage (ข้อ 6):** template ได้ 100% และ gate fail จริงเมื่อ test หาย ตัวตรวจ stack ของ skill ได้ 100%

## ที่แก้แล้วจากการทดสอบ

| ปัญหาที่พบ | แก้อย่างไร |
|---|---|
| antd + `cacheComponents` ทำให้ build พัง | เพิ่ม ⚠️ และแนะนำให้ปิด พร้อมเหตุผลที่ทดสอบแล้ว |
| server client เรียก backend ตอน build | เรียก `connection()` ก่อน |
| ข้อมูลของผู้ใช้อาจถูกแคชข้ามผู้ใช้ | ใช้ `no-store` เมื่อ request ต้อง login |
| `error.tsx` ใช้ `reset` แบบเก่า | เปลี่ยนเป็น `retry` (Next 16.3+) |
| ใน Server Component ใช้ `Typography.Title` แล้ว build พัง | เพิ่มเป็นกฎใน adapter ของ antd |
| ตัวตรวจไม่จับ `api.get` ใน `useEffect` และ `localStorage.getItem` | ขยาย pattern ให้ครอบคลุม |
| ไม่รู้จัก MFE และ monorepo | เพิ่มการตรวจจับ, `references/mfe.md` และ `docs/conventions/mfe.md` |
| ยังไม่มี unit test / coverage gate | เพิ่ม `references/testing.md`, vitest config + setup + helper, test ของทุก template และ refactor `detect-stack.mjs` ให้ import มาเทสได้ |
| useItems test fail เพราะ QueryClient ของ test ไม่มี staleTime เหมือนของจริง | export `queryDefaults` แล้วใช้ร่วมกัน |
| ESLint ไป lint โฟลเดอร์ `coverage/` | เพิ่ม `coverage/**` ใน globalIgnores (เขียนไว้ใน testing.md) |
| antd กับ registry ใช้ `@ant-design/cssinjs` คนละรุ่น | ทดสอบแล้วว่า CSS ฝั่ง server ยังครบ จึงใส่เป็นข้อที่ต้องตรวจถ้าเจอหน้าเว็บไม่มีสไตล์ตอนโหลดแรก |

## ควรแก้ต่อ (ยังไม่ได้ทำ)

| ลำดับ | เรื่อง | เหตุผล |
|---|---|---|
| 1 | ให้ `dev-workflow` อ่าน AGENTS.md และ `docs/conventions/` ในขั้นแรก | ตอนนี้อาศัยว่า Claude โหลด CLAUDE.md เองอยู่แล้ว ถ้าเขียนใน dev-workflow ตรงๆ จะชัดกว่า และครอบคลุม Copilot ด้วย |
| 2 | ลดจำนวนคำถาม | บางรอบถาม 6–7 ข้อ ควรใช้ค่าแนะนำเลยในเรื่องที่ความเสี่ยงต่ำ แล้วให้ผู้ใช้แก้ทีหลังได้ |
| 3 | ทดสอบเพิ่ม: เปลี่ยนจาก strict เป็น flexible ตอน refresh, pnpm/yarn, โปรเจกต์ใหญ่หลายร้อยไฟล์ | ยังไม่ได้ทดสอบ |
| 4 | adapter ของ MUI และ design system บริษัท | ตอนนี้ใช้กฎกลาง + ถามกฎจากผู้ใช้แทน |
| 5 | `next-js-check` สำหรับตรวจว่าโค้ดยังเขียนตามกฎอยู่ไหม | กฎจะค่อยๆ ถูกละเลยเมื่อเวลาผ่านไป |
| 6 | ทดสอบ cacheComponents + antd ใหม่ทุกครั้งที่ antd ออกรุ่นใหม่ | ถ้า antd แก้แล้ว จะได้เปิดกลับมาใช้ได้ |

## MFE: ทดสอบจริงแบบ iframe โดเมนเดียวกัน

host (`/billing`) ฝัง child ที่ใช้ antd (`basePath /mfe/billing`) ผ่าน iframe และใช้ rewrite ให้อยู่ origin เดียวกัน

| ทดสอบ | ผล |
|---|---|
| server ของ child ได้รับ HttpOnly cookie `session` อัตโนมัติ | ✅ |
| antd ใน iframe แสดงผลและมีสไตล์ถูกต้อง | ✅ |
| child ส่ง `postMessage` ด้วย origin ที่ระบุชัด → host ตรวจ origin แล้วรับได้ | ✅ |
| `message` ของ antd แสดงในกรอบ iframe เท่านั้น (ไม่ทับ host) | ✅ ตรงตามที่เขียนไว้ในกฎ |
| JS ของ host อ่าน cookie แบบ HttpOnly ไม่ได้ | ✅ |
| เว็บที่ origin อื่นฝัง child ไม่ได้ (`frame-ancestors 'self'`) | ✅ ถูกบล็อก |

## วิธีรันชุดทดสอบอีกครั้ง

สคริปต์ของ skill (เร็ว ไม่ต้องใช้ network):

```bash
node --test tests/kiritor/detect-stack.test.mjs tests/kiritor/vitest-to-jest.test.mjs
```

ตัวตรวจ stack พร้อม coverage gate 95% (Node 22+):

```bash
node --test --experimental-test-coverage --test-coverage-include='kiritor/**' --test-coverage-lines=95 --test-coverage-branches=95 --test-coverage-functions=95 tests/kiritor/detect-stack.test.mjs tests/kiritor/vitest-to-jest.test.mjs
```

template ทั้งหมดใน Next.js ใหม่ (scaffold → copy → typecheck → lint → test:coverage → build ใช้เวลาไม่กี่นาที ต้องใช้ network):

```bash
tests/kiritor/check-templates.sh
```

แบบ Jest:

```bash
RUNNER=jest tests/kiritor/check-templates.sh
```
