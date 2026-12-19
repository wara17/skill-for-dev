# Report template

Write in the user's language. Headings below are Thai; keep identifiers as they are. Drop a section only if it has nothing to say, and then write "ไม่มี" under it rather than removing the heading, so readers know it was checked.

```markdown
# Impact Analysis: {short title}
> {date} · commit {git rev-parse --short HEAD} · source: {chat | JIRA-123 | PR #n} · depth {N}

## TL;DR
| ความเสี่ยงรวม | ขนาด | Breaking change | คำแนะนำ |
|---|---|---|---|
| 🔴 High / 🟡 Medium / 🟢 Low | S / M / L | มี / ไม่มี | ทำได้เลย / ทำได้หลังตอบคำถาม / ควรแยกงาน / ควรออกแบบก่อน |

{2–3 lines: what changes, the single biggest risk, what must be answered first}

## 1. Requirement ที่เข้าใจ
- {1–2 sentence restatement}
- **Assumptions:** {each guess, tagged 🔴/🟡; "ไม่มี" if none}
- **นอก scope:** {what this IA did not cover}

## 2. จุดที่ต้องแก้ (change points)
| Seed | อยู่ที่ | ทำไม |
|---|---|---|
| `OrderService#cancel` | `order/service/OrderService.kt:12` | {reason from requirement} |

## 3. ไฟล์ที่ได้รับผลกระทบ
| ไฟล์ | Layer | ทำไมโดน | ต้องแก้ / ต้องตรวจ |
|---|---|---|---|
| `order/web/OrderController.kt:16` | controller | เรียก `cancel()` | ต้องตรวจ |

ไฟล์ที่สแกนเจอแต่ไม่กระทบ: {path — reason, one line each, or "ไม่มี"}

## 4. Contract ที่เกี่ยวข้อง
| ประเภท | รายการ | เปลี่ยนอย่างไร | ใครใช้ |
|---|---|---|---|
| REST | `POST /api/orders/{id}/cancel` | {additive / breaking / behaviour only} | {frontend, service X, unknown} |
| GraphQL | `cancelOrder` | | |
| DB | `orders.status` | | |
| Topic | `order-cancelled` | | |
| Config | `shop.order.max-items` (key only) | | |
| External | Feign `payment` | | |

## 5. Breaking changes
- {what breaks, who breaks, how to avoid: versioning, additive field, dual write, feature flag} or "ไม่มี"

## 6. Data และ migration
- {migration needed? next Flyway version, backfill, nullable/default, rolling-deploy compatibility} or "ไม่มี"

## 7. Tests
- **Test ที่มีอยู่และต้องอัปเดต:** {path}
- **Test ที่ต้องเพิ่ม:** {what behaviour, which type: unit / @WebMvcTest / @DataJpaTest / Testcontainers}
- **Logic ที่ยังไม่มี test:** {types from the scan that must change}
- **คำสั่งรัน test:** `{from CODEBASE.md, or "ไม่พบ"}` (ไม่ได้รันใน IA นี้)

## 8. ความเสี่ยง
| # | ความเสี่ยง | ระดับ | เหตุผล (ตาม rubric) | วิธีลด |
|---|---|---|---|---|
| 1 | | 🔴 | | |

## 9. คำถามถึงเจ้าของ requirement
- 🔴 {question that blocks: contract value, rule, edge case}
- 🟡 {question that can be assumed}

## 10. ยังไม่ได้ตรวจ / ข้อจำกัด
- สแกนด้วย regex ไม่ใช่ compiler: อาจพลาด reflection, ชื่อที่ประกอบจาก string, generated code
- ไม่ได้ตรวจ repo / service อื่นที่เรียก API หรืออ่าน topic นี้
- {CODEBASE.md เก่ากว่า 2 สัปดาห์ / ไม่มี}
- {anything from the checklist you could not verify}

## 11. ขั้นถัดไป
- {go to dev-workflow with this file / answer 🔴 questions first / split into: A, B}
```
