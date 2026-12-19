# Report template

Write in the user's language. Keep every heading; write "ไม่มี" under one with nothing to say.

```markdown
# Change Review (Next.js): {branch or short title}
> เทียบ: {range label from the script} · {date} · requirement: {chat | JIRA-123 | PR #n | ไม่มี} · conventions: {AGENTS.md / docs/conventions | ไม่มี}

## TL;DR
| คำตัดสิน | ความเสี่ยงรวม | ของเดิมพัง | Breaking change | ครบตาม requirement |
|---|---|---|---|---|
| พร้อม merge / แก้ก่อน merge / ควรทำใหม่ | 🔴 / 🟡 / 🟢 | ❌ n / ⚠️ n / ✅ | มี / ไม่มี | ครบ / ขาด n ข้อ / ตรวจไม่ได้ |

{2–3 lines: what changed, the biggest problem, what to do first}

## 1. เปลี่ยนอะไรไปบ้าง
- **เพิ่มใหม่:** {pages, route handlers, components, exports}
- **แก้ของเดิม:** {old exports touched}
- **ลบ:** {pages, handlers, exports}

## 2. ของเดิมยังทำงานได้ไหม
| Export เดิม | เปลี่ยนอย่างไร (ก่อน → หลัง) | ตั้งใจไหม | Importer (แก้ตามแล้ว / ทั้งหมด) | Test ครอบ | ผล |
|---|---|---|---|---|---|
| `formatPrice` `lib/orders.ts:6` | เพิ่ม param `currency` ไม่มี default | ✅ AC-1 | 1/2 | `price.test.tsx` (ถูก skip 1 เคส) | ❌ `lib/index.ts` re-export แต่ `Price.tsx` ... |

{run-checks results if run: typecheck errors mapped to changes, lint, tests, build, old tests on new code}

## 3. หน้า / route ที่ต้องเทส
| Route | โดนเพราะ | แน่ใจแค่ไหน | Test ที่มี | ต้องเทสเคส |
|---|---|---|---|---|
| `page /orders/[id]` | import `getOrder` ที่ถูกแก้ | direct | `e2e/orders.spec.ts` | order ปกติ, ไม่พบ order, ไม่ได้ login |
| `GET,POST /api/orders` | ... | direct | ไม่มี | ... |

Server actions / middleware ที่ต้องเทส: {list or ไม่มี}

## 4. Contract, config และ dependency (ก่อน → หลัง)
| ประเภท | รายการ | ก่อน → หลัง | additive / breaking |
|---|---|---|---|
| Page / Route handler | | | |
| Middleware matcher | | | |
| Env (ชื่อเท่านั้น) | | | |
| Dependency | `next` | 15.1.0 → 16.0.0 | major |

## 5. Server / client, rendering และ cache
- {boundary findings, dynamic/static changes, revalidation, query keys, metadata}

## 6. ดีขึ้นหรือแย่ลง
| ด้าน | ผล | หลักฐาน |
|---|---|---|

ปัญหาเดิมที่มีอยู่ก่อนแล้ว (ไม่นับเป็นของงานนี้): {list or ไม่มี}

## 7. ทำครบไหม
- **AC:** {each item}
- **เทียบกับ IA:** {ขาด / เกิน / ความเสี่ยงที่เตือน}
- **ของค้าง:** {TODO, console.log, env ไม่อยู่ใน .env.example, export ที่ไม่มีใครใช้}

## 8. ความเสี่ยง
| # | ความเสี่ยง | ระดับ | เหตุผล (ตาม rubric) |
|---|---|---|---|

## 9. ควรแก้อย่างไร
**ต้องแก้ก่อน merge**
1. `path:line` — {what and why}
   ```tsx
   // ตัวอย่าง
   ```
**ควรแก้** ...
**แก้ได้ก็ดี** ...

## 10. ข้อจำกัด
- อ่านโค้ดด้วย regex ไม่ใช่ TypeScript compiler (รัน `run-checks` เพื่อให้ได้รายการที่แม่น)
- import path ที่สร้างจาก string และระบบนอก repo ตรวจไม่ได้
- {checks not run / no requirement / importers from current checkout}
```
