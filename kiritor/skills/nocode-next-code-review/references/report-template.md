# Report template

Write in the user's language. Drop a section only when marked optional; otherwise write "ไม่มี".

````markdown
# Code Review (Next.js): {scope}
> รีวิว security และหลักการเขียนโค้ด ไม่ตัดสิน business logic · จุดเข้าที่ตรวจ security: {n} server action, {n} route handler, {n} หน้า
> ขอบเขต: {scope label} · Next {version} ({source}) · {date} · อ่านจริง {n} ไฟล์ / สแกน {n} ไฟล์ · conventions: {files | ไม่มี}

## สรุป
**{ดี | พอใช้ ควรแก้บางจุด | ต้องแก้ก่อนใช้งาน}** — {one or two sentences: the main reason, and what to do first}

🔴 {n} · 🟡 {n} · 🟢 {n}

| ด้าน | ผล | เหตุผลสั้น ๆ |
|---|---|---|
| Security | ดี / พอใช้ / ต้องปรับปรุง / ไม่เกี่ยว / ยังไม่ได้ตรวจ | |
| การออกแบบ component | | |
| Hook และ state | | |
| Server / client boundary | | |
| Data, cache, rendering | | |
| Clean code (ชื่อ, ขนาด, ความซ้ำ) | | |
| โครงสร้างและ dependency | | |
| Error handling | | |
| Performance | | |
| Accessibility | | |
| Type safety | | |
| Test | | |

## ข้อดีที่ควรเก็บไว้
- **{what}** `path:line` — {why it helps here}

## สิ่งที่ควรแก้

### 🔴 1. {problem in plain words} — `path:line` {(+n ที่)}
{ด้าน} · หลักการ: {principle} · ขนาดงาน {S|M|L}

| | ข้อดี | ข้อเสีย |
|---|---|---|
| ที่เป็นอยู่ | {why someone would do this, or ไม่มี} | {concrete situation where it hurts} |
| ที่เสนอ | {what improves} | {cost or risk of the fix} |

```tsx
// ก่อน
```
```tsx
// หลัง
```
{security only} **โจมตีอย่างไร:** {who sends what → what they get}

**ตรวจว่าแก้ถูก:** {test or manual check}

{optional, when there is a real choice}
| ทางเลือก | ข้อดี | ข้อเสีย | เหมาะเมื่อ |
|---|---|---|---|
**แนะนำ:** {one} เพราะ {reason}

### 🟡 2. ...

## แก้ได้ก็ดี 🟢
- `path:line` — {problem} → {fix}

## ปัญหาเดิมที่มีอยู่ก่อน (optional: change scope only)
- {🔴/🟡} `path:line` — {problem} → {fix}

## ลำดับการแก้
| ลำดับ | แก้อะไร | ข้อ | ขนาด | ทำไมก่อน |
|---|---|---|---|---|

## นอกขอบเขต (optional)
- {one line each: something serious about business logic, not analysed}

## ข้อจำกัด
- {parts only scanned, version unknown, checks not run, things outside the repo}
````
