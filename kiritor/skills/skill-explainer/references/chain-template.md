# Chain guide template (skills that run one after another)

For skills used in sequence, where one's output is the next one's input or one skill calls another. Same rules as `guide-template.md`: every claim from a file you read, "skill ไม่ได้ระบุ" when a skill is silent, examples labelled as not run. Headings below are in Thai; translate them to the user's language.

````markdown
# คู่มือใช้งานต่อกัน: `<a>` → `<b>` → `<c>`

> สร้างโดย skill-explainer จาก `<path-a>`, `<path-b>`, `<path-c>` เมื่อ <date>. ลำดับ: <ที่ผู้ใช้กำหนด / หาจากเนื้อหา skill: เหตุผล>. ไม่ได้รันจริง

## 1. ภาพรวม
<one paragraph: what the whole chain produces>

```
<a> ──(<file or chat output>)──▶ <b> ──(<file>)──▶ <c>
         └─ <b> เรียก <a> เองใน Step 1 ถ้า ...
```

| ลำดับ | skill | ทำอะไรในสายนี้ | ใครเป็นคนเรียก | ข้ามได้เมื่อ |
|---|---|---|---|---|
| 1 | `<a>` | | คุณ / `<b>` เรียกเอง | |

## 2. ไฟล์ที่ส่งต่อกัน
| ไฟล์ / output | เขียนโดย | path ฝั่งเขียน | อ่านโดย | path ฝั่งอ่าน | ตรงกันไหม |
|---|---|---|---|---|---|

Output ที่อยู่ในแชทเท่านั้น (ไม่มีไฟล์): ...  → ถ้าเปิด session ใหม่จะหายไป

## 3. ก่อนเริ่ม
- [ ] prerequisite ของทั้งสาย (รวมของทุก skill ไม่ซ้ำ)
- ติดตั้ง: ...

## 4. วิธีเรียก
**ทีละขั้น** (ควบคุมได้ทุกจุด)
```
<command a> <args>
<command b> <args>
```
**เรียกตัวหลักตัวเดียว** (ถ้ามีตัวที่เรียกตัวอื่นเองได้)
```
<command> <args>
```

## 5. จุดที่หยุดถามตลอดสาย
| ขั้น | skill | ถามอะไร | ตอบล่วงหน้าได้ไหม | ตอบตัวอย่าง |
|---|---|---|---|---|

## 6. รอยต่อและสิ่งที่ต้องระวัง
| รอยต่อ | ปัญหา | ถ้าไม่จัดการจะเกิดอะไร | ทางแก้ / พรอมต์เสริม |
|---|---|---|---|

(path ไม่ตรงกัน, ผู้อ่านคาดหัวข้อที่ผู้เขียนไม่ได้สร้าง, cache/อายุไฟล์, ขั้นที่ซ้ำกัน, ขั้นที่ถูกเรียกสองรอบ, เงื่อนไขที่ทำให้ข้ามขั้น)

## 7. พรอมต์รวมพร้อมใช้
```
<one prompt that runs the chain, with answers to every stop point pre-filled and the handoff paths named>
```

## 8. ตัวอย่างผลลัพธ์ (จากเนื้อหา skill ไม่ได้รันจริง)
| หลังขั้น | ไฟล์ที่ได้ / สิ่งที่เห็น | ขั้นถัดไปใช้อะไรจากมัน |
|---|---|---|

## 9. คู่มือย่อแต่ละตัว
### 1. `<a>`
- เรียก: ... · จะถาม: ... · ได้อะไร: ... · ช่องโหว่: ...

## 10. ช่องโหว่ของทั้งสาย
| เรื่อง | skill ไหน | ถ้าไม่บอกเพิ่มจะเกิดอะไร | พรอมต์เสริม |
|---|---|---|---|

## 11. Template พรอมต์เสริม
```
<command> <args>
ต่อจาก: <previous skill> (ไฟล์ <path>)
บริบทเพิ่ม: ...
คำตอบล่วงหน้า: ...
```

## 12. แหล่งที่อ่าน
- `<path>` (<lines> บรรทัด)
````
