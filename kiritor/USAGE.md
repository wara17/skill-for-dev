# วิธีใช้ `/kiritor:next-js-starto` ทีละขั้น

skill นี้รัน**ครั้งแรกครั้งเดียว**ต่อหนึ่งโปรเจกต์ (หรือต่อหนึ่งแอปใน monorepo) เพื่อสร้างกฎกลาง หลังจากนั้นทั้ง AI และ skill ตัวอื่นจะอ่านกฎชุดนี้เองโดยอัตโนมัติ ไม่ต้องสั่ง skill นี้ซ้ำทุกครั้ง

---

## ขั้นที่ 0: ติดตั้ง (ทำครั้งเดียวต่อเครื่อง)

รายละเอียดทุกวิธี: [README-claude.md](README-claude.md) · ใช้กับ Copilot: [README-copilot.md](README-copilot.md)

**Claude Code (แนะนำ):**

```bash
claude plugin marketplace add wara17/skill-for-dev
```

```bash
claude plugin install kiritor@skill-for-dev
```

**ไม่ใช้ plugin:** แตกไฟล์ `.skill` ลงโปรเจกต์ (คำสั่งจะเป็น `/next-js-starto` ไม่มี `kiritor:` นำหน้า)

```bash
mkdir -p .claude/skills && unzip kiritor/next-js-starto.skill -d .claude/skills/
```

---

## ขั้นที่ 1: เปิด Claude Code ที่ root ของโปรเจกต์ Next.js แล้วสั่ง

```
/kiritor:next-js-starto
```

พิมพ์ระบุเพิ่มได้ (ไม่บังคับ):

| พิมพ์ | ผล |
|---|---|
| `/kiritor:next-js-starto` | สร้างไฟล์ให้ทั้ง Claude และ Copilot (ค่าเริ่มต้น) |
| `/kiritor:next-js-starto claude` | ไม่สร้างไฟล์ของ Copilot |
| `/kiritor:next-js-starto copilot` | ไม่สร้าง CLAUDE.md |
| `/kiritor:next-js-starto refresh` | บังคับเข้าโหมด refresh (ปกติ skill จะตรวจโหมดให้เอง) |

**ถ้าเป็น monorepo:** รันที่ root ได้เลย skill จะลิสต์แอป Next ที่เจอ แล้วถามว่าจะตั้งค่าแอปไหนก่อน

**แนะนำ:** commit งานที่ค้างอยู่ก่อนรัน จะได้ดูผ่าน `git diff` ได้ชัดว่า skill เพิ่มหรือแก้อะไรไปบ้าง

---

## ขั้นที่ 2: ดูตาราง Stack Decision

skill จะอ่านโปรเจกต์ (ยังไม่แก้ไฟล์ใดๆ) แล้วแสดงตารางแบบนี้:

```
| Topic            | Found                     | Recommended                  | Status |
|------------------|---------------------------|------------------------------|--------|
| UI library       | antd 6.x                  | antd adapter                 | ✅ |
| antd + cacheComp | cacheComponents: true     | ปิด cacheComponents           | ⚠️ |
| UI import policy | 12 ตรง / 3 ผ่าน @/ui       | flexible / strict            | ❓ |
| Session storage  | token ใน localStorage      | HttpOnly cookie              | ⚠️ |
| Login flow       | -                         | nextjs-login-flow            | ➡️ |
```

| สัญลักษณ์ | ความหมาย | คุณต้องทำอะไร |
|---|---|---|
| ✅ | ใช้ของเดิม | ไม่ต้องทำอะไร |
| ⚠️ | มีปัญหาและมีข้อเสนอให้แก้ | อ่านเหตุผล แล้วตอบรับหรือปฏิเสธตอนยืนยันแผน |
| ❓ | ต้องเลือก | ตอบคำถามที่ skill ถามต่อท้ายตาราง |
| ➕ | แนะนำให้เพิ่ม | ตอบรับหรือปฏิเสธได้ |
| ➡️ | ส่งต่อให้ skill อื่น | ไปรัน skill นั้นทีหลัง |
| ⏭️ | ไม่ได้ใช้ | ไม่ต้องทำอะไร |

## ขั้นที่ 3: ตอบคำถาม

คำถามทั้งหมดมาในข้อความเดียว มีเลขข้อ และตัวเลือกที่แนะนำอยู่ข้อแรก ตอบสั้นๆ ได้ เช่น

```
1a 2a 3a 4a 5a 6 ทั้งหมด
```

เรื่อง test: skill ใช้ vitest หรือ Jest ตามที่โปรเจกต์มีอยู่แล้ว จะถามว่าใช้ตัวไหนเฉพาะเมื่อยังไม่มีเลย (แนะนำ vitest) แล้วถาม coverage gate: **95%** (แนะนำ) หรือ **100%** ถ้าโปรเจกต์เดิมมี coverage ต่ำ จะถามเพิ่มว่าจะ ratchet ขึ้นทีละนิด หรือบังคับทั้งโปรเจกต์ทันที

หรือตอบเป็นภาษาธรรมดาก็ได้ เช่น "ใช้ strict, เก็บ client ตัวที่ใช้อยู่, ทำ starter ทุกตัว"

## ขั้นที่ 4: ดูแผนแล้วยืนยัน

skill จะสรุปว่าจะสร้างไฟล์อะไร แก้ไฟล์อะไร และติดตั้ง package อะไร แล้ว**รอให้คุณพิมพ์ยืนยัน** ถ้าจะเปลี่ยนตรงไหนก็บอกได้เลย เช่น "ไม่ต้องทำ _example"

## ขั้นที่ 5: skill เขียนไฟล์ ตรวจ แล้วรายงาน

- เขียน AGENTS.md, CLAUDE.md, `docs/conventions/*` และไฟล์โค้ดตั้งต้นที่คุณเลือก
- รัน typecheck, lint, `test:coverage` และ build ถ้ามีการเพิ่มโค้ด (coverage ต่ำกว่า gate = ไม่ผ่าน)
- ลองตอบโจทย์ตัวอย่าง "หน้า users ที่มีตารางค้นหาและปุ่มลบ" ด้วยกฎที่เพิ่งเขียน เพื่อเช็คว่ากฎชัดพอ
- รายงานสรุป, TODO ที่เหลือ และขั้นต่อไป

## ขั้นที่ 6: review แล้ว commit

```bash
git diff
```

ไฟล์ทั้งหมดที่ได้ควร commit เข้า repo เพื่อให้ทุกคนในทีมและ AI ของทุกคนใช้กฎชุดเดียวกัน

---

## หลังจากนี้: ใช้งานประจำวัน

ไม่ต้องเรียก skill นี้อีก สั่งงานตามปกติได้เลย เช่น

```
เพิ่มหน้า /products มีตารางค้นหาและปุ่มลบ
```

- **Claude Code** อ่าน `CLAUDE.md` → `@AGENTS.md` เองทุก session
- **Copilot** อ่าน `AGENTS.md` (หรือ `.github/copilot-instructions.md` ที่ชี้ไปหา) เอง
- **skill อื่น** เช่น `dev-workflow` หรือ `nextjs-login-flow` อ่าน AGENTS.md ก่อนเริ่มงาน และ AGENTS.md บอกต่อว่าต้องอ่านไฟล์ไหนใน `docs/conventions/`

**เรื่อง test:** AGENTS.md สั่งให้ AI เขียน test มาพร้อมโค้ดทุกครั้ง แบบ TDD สำหรับ logic และ bug fix (test ที่ fail ก่อน แล้วค่อยเขียนโค้ด) ส่วน UI เขียนโค้ดก่อนแล้ว test ตามในงานเดียวกัน ถือว่างานเสร็จเมื่อคำสั่งนี้ผ่าน

```bash
npm run test:coverage
```

ถ้า coverage ต่ำกว่า gate คำสั่งจะ fail และบอกว่าไฟล์ไหนขาด test ใส่คำสั่งนี้ใน CI ด้วยเพื่อกัน PR ที่ไม่มี test (ตัวอย่างอยู่ใน `docs/conventions/testing.md`)

ผลทดสอบ: สั่งงาน "เพิ่มหน้า products" กับโปรเจกต์ที่มีกฎ AI ทำตามกฎครบทุกข้อในชุดตรวจ ดูตารางเทียบใน [README](README.md)

## รันซ้ำเมื่อไหร่

| เหตุการณ์ | ทำอะไร |
|---|---|
| เปลี่ยน UI library, auth model หรือขึ้น Next major version | รัน `/kiritor:next-js-starto` ซ้ำ (โหมด refresh) |
| เพิ่มแอปเข้า MFE หรือเปลี่ยนบทบาท host/child | รันซ้ำในแอปนั้น |
| แก้กฎเองบางข้อ | แก้ไฟล์ได้เลย ถ้าแก้นอก block kiritor รอบหน้าที่รันจะไม่ทับ |
| อยากเปลี่ยนการตัดสินใจ เช่น strict → flexible | สั่ง `/kiritor:next-js-starto` แล้วบอกว่าจะเปลี่ยนอะไร |

## ไฟล์ไหนแก้ได้ ไฟล์ไหนไม่ควรแก้

| ไฟล์หรือส่วน | แก้เองได้ไหม |
|---|---|
| ข้อความใน `<!-- BEGIN:kiritor -->…<!-- END:kiritor -->` | ได้ แต่ refresh รอบหน้าอาจเขียนทับ กฎถาวรของทีมให้ใส่นอก block |
| ส่วนอื่นของ AGENTS.md | ได้ skill ไม่แตะ (กฎใหม่ยาวๆ ควรไปอยู่ใน `docs/conventions/` แล้วใส่บรรทัดชี้ไว้ใน AGENTS.md เพื่อให้ทั้งไฟล์ไม่เกิน 100 บรรทัด) |
| block `nextjs-agent-rules` ของ Next.js | ไม่ควรแก้ เพราะ `next dev` จะเขียนกลับคืน |
| `docs/conventions/*.md` | ได้ (ตอน refresh จะถามก่อนทับ) |
| ไฟล์โค้ดตั้งต้นใน `src/` | ได้เต็มที่ เป็นโค้ดของคุณแล้ว ส่วน `_example` ลบได้เมื่อมี feature จริงที่เขียนตามแบบเดียวกันแล้ว |

## MFE (micro frontend)

ถ้าโปรเจกต์เป็น MFE (skill ตรวจเจอเองจาก rewrites, iframe หรือ `window.parent` หรือคุณบอกเองก็ได้) skill จะถามเพิ่ม 5 ข้อ: ใช้แบบไหน, แอปนี้เป็น host หรือ child, domain เดียวกันไหม, ใครเป็นเจ้าของ login และ theme ใช้ร่วมกันไหม แล้วจะเขียน `docs/conventions/mfe.md` ให้

- **รันแยกทีละแอป** (host หนึ่งรอบ, child แต่ละตัวหนึ่งรอบ)
- **เรื่องที่ต้องเหมือนกันทุกแอป** ได้แก่ชื่อ cookie, รูปแบบ message และ theme ต้องตอบให้ตรงกันทุกรอบ

## ปัญหาที่พบบ่อย

| อาการ | สาเหตุและวิธีแก้ |
|---|---|
| ใช้ antd แล้ว build พัง มี error เรื่อง `Math.random()` หรือ `Date.now()` | `cacheComponents` เปิดอยู่ ให้ยอมรับข้อเสนอ ⚠️ ที่ให้ปิด (skill จะเสนอให้เอง) |
| `next dev` ใส่ block ของมันกลับเข้า AGENTS.md | ปกติ ปล่อยไว้ เพราะอยู่คนละ block กับ kiritor |
| AI ยัง import `antd` ตรงๆ ทั้งที่เลือก strict | รัน lint ดู กฎ ESLint จะจับให้ ถ้าไม่จับ ให้ตรวจว่าเปิด `antdPattern` ใน `eslint/boundaries.mjs` แล้ว |
| มี skill เก่า `nextjs-project-setup` หรือ `nextjs-antd-setup` อยู่ด้วย | ถอนการติดตั้งตัวเก่า ไม่อย่างนั้น AI จะเจอ skill หน้าที่ซ้ำกันสองตัว |
| ยังไม่ได้ `npm install` | skill ยังทำงานได้ แต่จะอ่านเอกสารของ Next รุ่นที่ติดตั้งไม่ได้ และกฎที่ขึ้นกับ version จะถูกทำเครื่องหมาย TODO ไว้ |
