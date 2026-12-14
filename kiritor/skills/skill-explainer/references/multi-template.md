# Multi-skill guide template (independent skills)

For several skills that do not run one after another. Same rules as `guide-template.md`: every claim from a file you read, "skill ไม่ได้ระบุ" when a skill is silent, examples labelled as not run. Headings below are in Thai; translate them to the user's language.

````markdown
# เทียบ skill: `<a>` · `<b>` · ...

> สร้างโดย skill-explainer จาก `<path-a>`, `<path-b>` เมื่อ <date>. ไม่ได้รันจริง

## 1. เลือกตัวไหน
| ถ้าคุณ... | ใช้ | เพราะ |
|---|---|---|

## 2. เทียบกัน
| | `<a>` | `<b>` |
|---|---|---|
| ทำอะไร | | |
| ไม่ทำอะไร | | |
| วิธีเรียก | | |
| ถามอะไรบ้าง | | |
| ไฟล์ที่เขียน | | |
| ภาษา / stack | | |

## 3. ส่วนที่ซ้ำและที่ต่างกัน
- ซ้ำ: ... (ถ้าเนื้อหาเหมือนกันเกือบทั้งหมด บอกว่าต่างกันตรงไหนบ้าง ไล่เป็นข้อ)
- ต่าง: ...

## 4. ถ้าติดตั้งพร้อมกัน
- คำที่ trigger ซ้ำกัน: ... → ระบุชื่อ skill ตรงๆ ตอนเรียก
- เขียนไฟล์เดียวกัน: ...
- ไม่มีปัญหา: ...

## 5. คู่มือย่อแต่ละตัว
### `<a>`
- เรียก: `<command> [args]` (argument + default)
- จะถาม: ...
- ขั้นตอน: 1. ... 2. ...
- ได้อะไร: ...
- พรอมต์พร้อมใช้: ```...```
- ช่องโหว่: ...

### `<b>`
...

## 6. Template พรอมต์เสริม
```
<command> <args>
บริบทเพิ่ม: ...
```

## 7. แหล่งที่อ่าน
- `<path>` (<lines> บรรทัด)
````

If a skill turns out to call or feed another, say so at the top and offer the chain guide (`chain-template.md`) instead.
