# Report template

Write in the user's language. Keep every heading; write "ไม่มี" under one with nothing to say, so readers know it was checked.

```markdown
# Change Review: {branch or short title}
> เทียบ: {range label from the script} · {date} · requirement: {chat | JIRA-123 | PR #n | ไม่มี} · IA/AC: {.task files used | ไม่มี}

## TL;DR
| คำตัดสิน | ความเสี่ยงรวม | งานเดิมพัง | Breaking change | ครบตาม requirement |
|---|---|---|---|---|
| พร้อม merge / แก้ก่อน merge / ควรทำใหม่ | 🔴 / 🟡 / 🟢 | ❌ n จุด / ⚠️ n / ✅ | มี / ไม่มี | ครบ / ขาด n ข้อ / ตรวจไม่ได้ |

{2–3 lines: what changed, the biggest problem, what to do first}

## 1. เปลี่ยนอะไรไปบ้าง
- **เพิ่มใหม่:** {new files / functions / endpoints}
- **แก้ของเดิม:** {old functions touched, one line each}
- **ลบ:** {removed functions / types / endpoints}

## 2. งานเดิมยังทำงานได้ไหม
| Function เดิม | เปลี่ยนอย่างไร (ก่อน → หลัง) | ตั้งใจไหม | Caller (แก้ตามแล้ว / ทั้งหมด) | Test ครอบ | ผล |
|---|---|---|---|---|---|
| `OrderService#cancel` `OrderService.kt:7` | เพิ่ม param `reason` ไม่มี default | ✅ AC-2 | 1/2 | `OrderServiceTest` (ถูกลด assertion) | ❌ `OrderGraphql.kt:6` ยังเรียกแบบเดิม |

{run-tests results if run: suite pass/fail, old tests on new code}

## 3. API ที่ต้องเทส
| Endpoint | โดนเพราะ | แน่ใจแค่ไหน | Test ที่มี | ต้องเทสเคส |
|---|---|---|---|---|
| `POST /api/orders/{id}/cancel` | เรียก `OrderService#cancel` | direct | `OrderControllerTest` | ยกเลิกปกติ, ไม่ส่ง reason, order ที่ยกเลิกแล้ว |
| `GRAPHQL MUTATION cancelOrder` | เรียก `OrderService#cancel` | direct | ไม่มี | ... |

จุดเข้าอื่น (listener, job): {list or ไม่มี}

## 4. Contract และ data (ก่อน → หลัง)
| ประเภท | รายการ | ก่อน → หลัง | additive / breaking |
|---|---|---|---|

Migration: {next version, nullable/default, backfill, rolling deploy, or ไม่มี}

## 5. ดีขึ้นหรือแย่ลง
| ด้าน | ผล | หลักฐาน |
|---|---|---|
| Correctness | ดีขึ้น / เท่าเดิม / แย่ลง | `path:line` ... |

ปัญหาเดิมที่มีอยู่ก่อนแล้ว (ไม่นับเป็นของงานนี้): {list or ไม่มี}

## 6. ทำครบไหม
- **AC:** {each item: ✅ where / ⚠️ partly / ❌ not done}
- **เทียบกับ IA:** ขาด {files} · เกิน {files} · ความเสี่ยงที่ IA เตือน {handled?}
- **ของค้าง:** {TODO, debug log, dead code, config missing in a profile}

## 7. ความเสี่ยง
| # | ความเสี่ยง | ระดับ | เหตุผล (ตาม rubric) |
|---|---|---|---|

## 8. ควรแก้อย่างไร
**ต้องแก้ก่อน merge**
1. `path:line` — {what and why}
   ```kotlin
   // ตัวอย่าง
   ```
**ควรแก้** ...
**แก้ได้ก็ดี** ...

## 9. ข้อจำกัด
- สแกนด้วย regex และหา caller จากไฟล์บน disk: อาจพลาด reflection, ชื่อที่ประกอบจาก string
- ไม่ได้ตรวจ client / service / consumer นอก repo
- {tests not run / services unavailable / no requirement given}
```
