# คู่มือใช้งานต่อกัน: `requirement-version-resolver` → `codebase-summary-kt-springboot` → `dev-workflow`

> สร้างโดย `/kiritor:skill-explainer chain dev-workflow codebase-summary-kt-springboot requirement-version-resolver` จากไฟล์ `.skill` ที่ root ของ repo นี้ (แตกไฟล์ไปอ่านใน scratch folder) เมื่อ 2026-12-14
> ลำดับนี้หามาจากเนื้อหา skill (ผู้ใช้ไม่ได้กำหนด): resolver บอกว่าตัวเองเป็น "Step 1-pre" (resolver บรรทัด 19) ส่วน codebase-summary เขียน `CODEBASE.md` ที่ dev-workflow อ่าน (dev-workflow บรรทัด 53, 100, 133)
> ตัวอย่างทั้งหมดมาจากเนื้อหาของ skill ไม่ได้รันจริง

## 1. ภาพรวม

ทั้งสามตัวคือ pipeline สำหรับ implement งานในโปรเจกต์ Kotlin/Spring Boot: ดึง requirement จาก Jira/Confluence แล้วตัดส่วนที่เป็น markup ของแต่ละเวอร์ชันออก (resolver), สรุปโค้ดทั้ง repo ไว้ในไฟล์เดียว (codebase-summary), แล้ว implement ตาม AC พร้อม test (dev-workflow) **ตัวหลักคือ `dev-workflow`** เพราะมันเรียกอีกสองตัวเองได้

```
requirement-version-resolver ──(ข้อความ requirement ที่ resolve แล้ว · อยู่ในแชท)──┐
                                                                                 ▼
codebase-summary-kt-springboot ──(docs/codebase/CODEBASE.md)──▶ dev-workflow ──▶ โค้ด + test + .task/{slug}-ac.md
        ▲                                                        │
        └──────────── dev-workflow เรียกเองใน Step 2+3 ──────────┘
```

| ลำดับ | skill | ทำอะไรในสายนี้ | ใครเป็นคนเรียก | ข้ามได้เมื่อ |
|---|---|---|---|---|
| 1 | `requirement-version-resolver` | Jira/Confluence → requirement ที่ไม่มีสีหรือขีดฆ่าเหลืออยู่ | `dev-workflow` Step 1 เรียกเอง (บรรทัด 38) | requirement เป็นข้อความที่พิมพ์ในแชท |
| 2 | `codebase-summary-kt-springboot` | สแกน repo แล้วสร้างหรืออัปเดต `CODEBASE.md` | คุณ หรือ `dev-workflow` Step 2+3 (บรรทัด 164) | มี `CODEBASE.md` อยู่แล้วและอายุไม่เกิน 2 สัปดาห์ |
| 3 | `dev-workflow` | AC → Gap Check → Plan → Implement → Test → Summary | คุณ | ข้ามไม่ได้ (เป็นตัวหลัก) |

> สคริปต์ inventory เดาลำดับเป็น `codebase-summary → resolver → dev-workflow` เพราะทั้งสองตัวแรกต้องมาก่อน dev-workflow แต่ไม่ขึ้นต่อกัน สลับกันได้ ลำดับที่แนะนำด้านล่างให้ทำ codebase-summary ก่อน เพราะ Gap Check ใน Step 1 ต้องใช้ไฟล์นั้นแล้ว (ดูรอยต่อ #2)

## 2. ไฟล์ที่ส่งต่อกัน

| ไฟล์ / output | เขียนโดย | path ฝั่งเขียน | อ่านโดย | path ฝั่งอ่าน | ตรงกันไหม |
|---|---|---|---|---|---|
| Resolved Requirement | resolver Step 5 | **ไม่มีไฟล์** (แสดงในแชท) | dev-workflow Step 1.2–1.3 | ไม่ได้ระบุ | ⚠️ อยู่แค่ในแชท |
| CODEBASE.md | codebase-summary | `docs/codebase/CODEBASE.md` หรือ `CODEBASE.md` ที่ root (บรรทัด 20) | dev-workflow Step 1.4, 2+3, 5a | `docs/codebase/CODEBASE.md` เท่านั้น | ⚠️ ถ้าไฟล์อยู่ที่ root dev-workflow จะหาไม่เจอ |
| ส่วน `## Testing` → `Run command` | codebase-summary (output template) | ใน CODEBASE.md | dev-workflow 5a | "command noted in CODEBASE.md's Testing section" | ✅ |
| ส่วน `Commit/branch naming` | codebase-summary step 7 | ใน CODEBASE.md | dev-workflow Step 1.5 (ใช้ตั้งชื่อ slug) | `.task/{branch-or-ticket-slug}-ac.md` | ✅ (codebase-summary บรรทัด 133–137 ระบุไว้ตรงๆ) |
| sub-summary ของแต่ละ module | codebase-summary (repo ใหญ่) | `docs/codebase/summary-{module}.md` | dev-workflow | "relevant sections" | ⚠️ dev-workflow ไม่ได้บอกว่าให้อ่านไฟล์ sub-summary |
| AC checklist | dev-workflow Step 1.5 | `.task/{branch-or-ticket-slug}-ac.md` | dev-workflow Step 4, 5b | `.task/{slug}-ac.md` | ✅ (ใช้ภายในตัวเดียวกัน) |
| pointer block | codebase-summary (Generate mode) | `.github/copilot-instructions.md` (+ `AGENTS.md` ถ้าเลือกเขียน) | Copilot Chat ทุกครั้ง | — | ✅ |

Output ที่อยู่แค่ในแชท: Resolved Requirement จาก resolver ถ้าเปิด session ใหม่ หรือ context ถูก compact ไป ข้อความนี้จะหาย resolver พูดถึง caching ("Store the resolved output keyed by source ID + target version", บรรทัด 90) แต่ไม่ได้บอก path ที่จะเก็บ

## 3. ก่อนเริ่ม

- [ ] โปรเจกต์เป็น Kotlin + Spring Boot (`build.gradle.kts` หรือ `pom.xml`) ถ้าเป็น stack อื่นต้องใช้ `codebase-summary-*` ตัวที่ตรงกับ stack นั้น (dev-workflow บรรทัด 164)
- [ ] เป็น git repo ที่มีประวัติครบ ถ้าเป็น shallow clone หรือไม่มี git ตัว codebase-summary จะใช้ `unknown` แทน sha และตรวจความเก่าของไฟล์ได้จากวันที่เท่านั้น
- [ ] ถ้า requirement มาจาก Jira/Confluence: ต้องมี MCP server ของ Jira/Confluence ที่ดึงเนื้อหาแบบ raw (ADF หรือ storage format) ได้ ถ้ามีแต่ tool ที่คืนเป็น plain text ตัว resolver จะเตือนว่าตรวจ markup ไม่ได้
- [ ] มีคำสั่งรัน test ที่ใช้ได้จริง (codebase-summary จะดึงมาจาก Gradle/Maven หรือ CI)
- ติดตั้ง: แตกไฟล์ `.skill` ทั้งสามไปไว้ที่ `.claude/skills/` หรือ `.github/skills/` ของโปรเจกต์

```bash
for s in requirement-version-resolver codebase-summary-kt-springboot dev-workflow; do unzip -o $s.skill -d .claude/skills/; done
```

## 4. วิธีเรียก

**แบบทีละขั้น** (แนะนำในครั้งแรก เพราะเห็นผลของแต่ละขั้น)
```
/codebase-summary-kt-springboot
/dev-workflow PAY-123
```
ไม่ต้องเรียก resolver เอง เพราะ dev-workflow เรียกให้เมื่อเห็นว่า requirement มาจาก Jira (บรรทัด 38) ถ้าเรียกเองก่อนแล้วค่อยเรียก dev-workflow ด้วย key เดิม มันอาจ resolve ซ้ำอีกรอบ

**แบบเรียกตัวหลักตัวเดียว**
```
/dev-workflow PAY-123
```
ทำได้ แต่ดูรอยต่อ #2: ถ้ายังไม่มี `CODEBASE.md` ตัว Gap Check ใน Step 1 จะทำงานโดยไม่มีไฟล์นี้

ไม่มี skill ตัวไหนในสามตัวนี้ที่มี `argument-hint` ให้ส่ง key หรือข้อความ requirement ต่อท้ายคำสั่ง หรือพิมพ์เป็นประโยคธรรมดาก็ได้

## 5. จุดที่หยุดถามตลอดสาย

| ขั้น | skill | ถามอะไร | ตอบล่วงหน้าได้ไหม | ตอบตัวอย่าง |
|---|---|---|---|---|
| Update mode | codebase-summary | ไฟล์ที่เปลี่ยนเกิน ~30% หรือโครงสร้าง module เปลี่ยน → หยุดแล้วแนะนำให้ Generate ใหม่ | ได้ | "ถ้าเกิน threshold ให้ regenerate เลย" |
| Step 2 | resolver | target version ไหน (ถามครั้งเดียว ถ้าไม่ตอบจะใช้ latest) | ได้ | "target version 2.3" |
| Step 3 | resolver | ไม่มี legend อธิบายสี → แสดงสีที่เจอแล้วถามความหมาย | ได้ | "เขียว = เพิ่มใน version ที่ระบุ, แดงขีดฆ่า = ลบออก" |
| Step 4 | resolver | ช่วงข้อความที่ markup ขัดกันเอง | ไม่ได้ (ต้องดูข้อความจริงก่อน) | — |
| Step 1.6 | dev-workflow | มีรายการ 🔴 → ให้เลือก 1) implement ส่วนที่รู้ + TODO 2) เดาแล้วทำต่อ 3) ผู้ใช้ให้ข้อมูลเพิ่ม | ได้บางส่วน | "🔴 ทุกข้อเลือก 1" |
| Step 2+3 | dev-workflow | ยืนยัน plan (ข้ามได้ถ้าเป็น fast path) | ไม่ได้ (ต้องเห็น plan ก่อน) | "ok ตาม plan" |
| Step 5a | dev-workflow | test ยัง fail หลังแก้ 2 รอบ → หยุดให้ผู้ใช้ตัดสินใจ | ไม่ได้ | — |

## 6. รอยต่อและสิ่งที่ต้องระวัง

| # | รอยต่อ | ปัญหา | ถ้าไม่จัดการจะเกิดอะไร | ทางแก้ / พรอมต์เสริม |
|---|---|---|---|---|
| 1 | resolver → dev-workflow | requirement ที่ resolve แล้วอยู่แค่ในแชท ไม่มีไฟล์ | ถ้าเปิด session ใหม่หรือ context ถูก compact จะต้องดึงจาก Jira ใหม่ หรือ AC ที่เขียนไว้จะอ้างข้อความที่หายไปแล้ว | "เก็บ resolved requirement ไว้ที่ `.task/{slug}-requirement.md` ด้วย" |
| 2 | codebase-summary → dev-workflow Step 1 | dev-workflow ระบุว่าเรียก `codebase-summary-*` ใน Step 2+3 (บรรทัด 164) แต่ Gap Check ใน Step 1.4 ก็อ่าน CODEBASE.md แล้ว | ถ้ายังไม่มีไฟล์ Gap Check จะไม่มีข้อมูลโค้ด ทำให้รายการ 🔴 ที่ควรเจอไม่ขึ้นมา | รัน codebase-summary ก่อนเสมอ (ตามลำดับในข้อ 4) |
| 3 | fast path | fast path ข้าม Step 2+3 ซึ่งเป็นขั้นที่เรียก codebase-summary | ถ้างานเข้า fast path CODEBASE.md จะไม่ถูกสร้างหรือ refresh | เหมือนข้อ 2 หรือบอกว่า "ถ้า CODEBASE.md เก่ากว่า 2 สัปดาห์ ให้อัปเดตก่อน" |
| 4 | path ของ CODEBASE.md | codebase-summary ยอมรับไฟล์ที่ root ด้วย (บรรทัด 20) แต่ dev-workflow อ่านแค่ `docs/codebase/` | ถ้าโปรเจกต์มีไฟล์ที่ root อยู่แล้ว dev-workflow จะหาไม่เจอ | "CODEBASE.md อยู่ที่ <path>" หรือย้ายไฟล์ไปไว้ที่ `docs/codebase/` |
| 5 | repo ใหญ่ | sub-summary `docs/codebase/summary-{module}.md` มี `## Testing` ของแต่ละ module ด้วย | dev-workflow อาจใช้คำสั่ง test ของ root ซึ่ง codebase-summary เตือนว่าไม่ควรใช้กับทุก module (บรรทัด 203–205) | "งานนี้อยู่ใน module X ให้อ่าน `summary-X.md` และใช้คำสั่ง test ของ module นั้น" |
| 6 | ความเก่าของไฟล์ | กฎ 2 สัปดาห์อยู่ใน codebase-summary และใน pointer block แต่ dev-workflow ไม่ได้ตรวจเอง | dev-workflow อาจใช้ CODEBASE.md ที่ล้าสมัย | ใส่ใน prompt ว่า "ตรวจ Last updated ก่อน" |
| 7 | stack อื่น | `codebase-summary-kt-springboot` ใช้ได้แค่ Kotlin/Spring Boot | ถ้าใช้กับโปรเจกต์อื่น ส่วนที่สรุปออกมาจะผิด | ใช้ `codebase-summary-*` ตัวที่ตรงกับ stack |

## 7. พรอมต์รวมพร้อมใช้

```
ทำ PAY-123 ตามลำดับนี้:
1. ถ้า docs/codebase/CODEBASE.md ยังไม่มี หรือ Last updated เก่ากว่า 2 สัปดาห์ ให้รัน codebase-summary-kt-springboot ก่อน
   ถ้าไฟล์ที่เปลี่ยนเกิน threshold ให้ regenerate ได้เลยไม่ต้องถาม
2. รัน dev-workflow กับ PAY-123:
   - resolver: target version 2.3; legend คือ เขียว = เพิ่ม, แดงขีดฆ่า = ลบ
   - เก็บ resolved requirement ไว้ที่ .task/{slug}-requirement.md ด้วย
   - รายการ 🔴: เลือก 1 (implement ส่วนที่รู้ + TODO) ทุกข้อ
   - งานอยู่ใน module payment: อ่าน docs/codebase/summary-payment.md และใช้คำสั่ง test ของ module นั้น
3. หยุดให้ยืนยัน plan ตามปกติ
```

## 8. ตัวอย่างผลลัพธ์ (จากเนื้อหา skill ไม่ได้รันจริง)

| หลังขั้น | ไฟล์ที่ได้ / สิ่งที่เห็น | ขั้นถัดไปใช้อะไรจากมัน |
|---|---|---|
| codebase-summary (Generate) | `docs/codebase/CODEBASE.md` (~150 บรรทัด), pointer ใน `.github/copilot-instructions.md` | Stack, Conventions, Testing → Run command, ⚠️ Watch out |
| resolver | ข้อความ `# Resolved Requirement` ที่มี `Source / Target version / Resolved` + `## Notes` ในแชท | ใช้ restate requirement และดึง AC |
| dev-workflow Step 1 | รายการ Assumptions, รายการ 🔴/🟡, ไฟล์ `.task/pay-123-ac.md` | Step 4–5 อ่านไฟล์นี้ใหม่ทุกครั้ง |
| dev-workflow Step 5–6 | `.task/pay-123-ac.md` ที่ติ๊กแล้ว (`auto-verified` / `needs manual verification`), ตาราง AC สำหรับใส่ใน PR | — |

ตัวอย่าง `.task/pay-123-ac.md` หลัง Step 5b:
```markdown
- [x] retry 3 ครั้งเมื่อ webhook ตอบ 5xx — auto-verified
- [x] ไม่ retry เมื่อได้ 4xx — auto-verified
- [ ] หน้า admin แสดงจำนวน retry — needs manual verification
```

## 9. คู่มือย่อแต่ละตัว

### 1. `requirement-version-resolver` (104 บรรทัด)
- เรียก: dev-workflow เรียกให้ หรือ "resolve requirement from PAY-123" · จะถาม: target version, ความหมายของสี (ถ้าไม่มี legend) · ได้อะไร: Resolved Requirement ในแชท · ช่องโหว่: ไม่มี path สำหรับ cache, ต้องมี MCP ของ Jira/Confluence

### 2. `codebase-summary-kt-springboot` (287 บรรทัด)
- เรียก: "summarize codebase" / "update CODEBASE.md" · โหมด: Generate (ยังไม่มีไฟล์ หรือสั่ง regenerate) / Update (diff จาก sha ใน header) · จะถาม: หยุดแนะนำให้ regenerate ถ้าไฟล์ที่เปลี่ยนเกิน ~30% · ได้อะไร: `CODEBASE.md` (+ sub-summary ถ้าเป็น repo ใหญ่) + pointer ใน Copilot instructions · ช่องโหว่: ไม่ได้บอกชัดว่าโปรเจกต์เล็กให้เขียนไฟล์ที่ root หรือที่ `docs/codebase/`

### 3. `dev-workflow` (167 บรรทัด)
- เรียก: "implement PAY-123" / "fix the null pointer in OrderService" · จะถาม: รายการ 🔴 (3 ตัวเลือก), ยืนยัน plan, test fail เกิน 2 รอบ · ได้อะไร: โค้ด + test, `.task/{slug}-ac.md`, ตาราง AC สำหรับ PR · ช่องโหว่: ไม่ตรวจความเก่าของ CODEBASE.md เอง, การเลือก model ของแต่ละขั้นอยู่ใน "team README" ซึ่งไม่ได้แนบมากับ skill

## 10. ช่องโหว่ของทั้งสาย

| เรื่อง | skill ไหน | ถ้าไม่บอกเพิ่มจะเกิดอะไร | พรอมต์เสริม |
|---|---|---|---|
| ที่เก็บ resolved requirement | resolver | ทุก session ใหม่ต้อง resolve ใหม่ | "เก็บไว้ที่ `.task/{slug}-requirement.md`" |
| การตั้งชื่อ slug เมื่อยังไม่มี branch | dev-workflow | ชื่อไฟล์ `.task/` ไม่ตรงกับ branch ที่สร้างทีหลัง | "slug = ticket key ตัวพิมพ์เล็ก" |
| ลบ `.task/*-ac.md` | dev-workflow | skill ไม่ลบเอง ("Cleanup is manual") ไฟล์จะสะสม | ลบเองหลังตรวจเสร็จ หรือใส่ `.task/` ใน `.gitignore` (skill ไม่ได้ระบุว่าควร commit หรือไม่) |
| การเลือก model ของแต่ละขั้น | dev-workflow | skill อ้างถึง "team README" ที่ไม่มีอยู่ใน `.skill` | ถามทีมหรือเพิ่ม README |
| `dev-workflow` กับ `dev-workflow-th` | ทั้งคู่ | ถ้าติดตั้งพร้อมกัน trigger จะชนกัน (เนื้อหาเดียวกันคนละภาษา) | ติดตั้งแค่ตัวเดียว หรือระบุชื่อตอนเรียก |

## 11. Template พรอมต์เสริม

```
/dev-workflow <ticket หรือข้อความ requirement>
ต่อจาก: codebase-summary-kt-springboot (ไฟล์ docs/codebase/CODEBASE.md, Last updated <date>)
บริบทเพิ่ม:
- module: <ชื่อ> → อ่าน docs/codebase/summary-<module>.md
- target version: <version>; legend: <ความหมายของสี>
คำตอบล่วงหน้า:
- 🔴: <1 | 2 | 3> ทุกข้อ
- เก็บ resolved requirement ไว้ที่ .task/<slug>-requirement.md
```

## 12. แหล่งที่อ่าน

- `requirement-version-resolver.skill` → `SKILL.md` (104 บรรทัด)
- `codebase-summary-kt-springboot.skill` → `SKILL.md` (287 บรรทัด)
- `dev-workflow.skill` → `SKILL.md` (167 บรรทัด)
- `dev-workflow-th.skill` → `SKILL.md` (152 บรรทัด, ใช้เทียบในข้อ 10 เท่านั้น)
- ผลจาก `skill-inventory.mjs <3 dirs>`: handoff `CODEBASE.md` 1 ทาง, ไม่มีการอ่านก่อนเขียน
