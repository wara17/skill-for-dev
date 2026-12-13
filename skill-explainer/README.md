# skill-explainer

อ่าน skill ตัวอื่นทั้ง SKILL.md, `references/`, `scripts/` และ templates แล้วเขียนคู่มือการใช้งาน เพื่อให้เรียก skill นั้นได้ถูกตั้งแต่รอบแรก และรู้ว่าต้องเขียนพรอมต์เสริมตรงไหน skill นี้อ่านอย่างเดียว ไม่รัน skill เป้าหมาย

## วิธีติดตั้ง

**แบบ plugin (แนะนำ)**

```bash
claude plugin marketplace add wara17/skill-for-dev
```

```bash
claude plugin install skill-explainer@skill-for-dev
```

ถ้าแค่อยากลองโดยไม่ติดตั้ง ใช้ `claude --plugin-dir ./skill-explainer`

**แบบไฟล์ `.skill`** (คำสั่งจะเป็น `/skill-explainer` ไม่มีชื่อ plugin นำหน้า)

```bash
mkdir -p .claude/skills && unzip skill-explainer/skill-explainer.skill -d .claude/skills/
```

## วิธีใช้

```
/skill-explainer:skill-explainer next-js-starto
```

```
/skill-explainer:skill-explainer .claude/skills/dev-workflow save
```

argument แรกใส่ได้ทั้งชื่อ skill (`next-js-starto`, `kiritor:next-js-starto`), path ของโฟลเดอร์ หรือ path ของ SKILL.md ถ้าใส่ `save` จะบันทึกคู่มือเป็น `GUIDE.md` ในโฟลเดอร์ของ skill เป้าหมาย และจะถามก่อนทับไฟล์เดิมเสมอ

## คู่มือที่ได้

มี 11 หัวข้อ:

1. สรุปว่า skill ทำ/ไม่ทำอะไร
2. ใช้เมื่อไหร่ และไม่ควรใช้เมื่อไหร่
3. สิ่งที่ต้องเตรียมก่อนรัน
4. argument และค่า default
5. จุดที่ skill จะหยุดถาม
6. ขั้นตอนที่ skill ทำ
7. พรอมต์พร้อมใช้
8. ตัวอย่างผลลัพธ์
9. ช่องโหว่ พร้อมพรอมต์เสริมทีละข้อ
10. template พรอมต์เสริม
11. ไฟล์ที่ใช้เป็นแหล่งอ้างอิง

ตัวอย่างผลลัพธ์จริงเมื่อรันกับ `kiritor:next-js-starto`: [examples/next-js-starto.GUIDE.md](examples/next-js-starto.GUIDE.md)

## Script และ test

`skills/skill-explainer/scripts/skill-inventory.mjs` ลิสต์ไฟล์ทั้งหมดของ skill พร้อมจำนวนบรรทัด และตรวจลิงก์ 2 แบบ:

- **broken:** ไฟล์ที่ markdown อ้างถึงแต่ไม่มีอยู่จริง
- **unlinked:** ไฟล์ที่ไม่มี markdown ไหนอ้างถึง

```bash
node skill-explainer/skills/skill-explainer/scripts/skill-inventory.mjs kiritor/skills/next-js-starto
```

```bash
node --test tests/skill-explainer/skill-inventory.test.mjs
```

test มี 11 ตัว หนึ่งในนั้นตรวจว่า skill ทุกตัวใน repo นี้ไม่มีลิงก์เสีย

## สร้างไฟล์ `.skill` ใหม่หลังแก้ skill

```bash
cd skill-explainer/skills && rm -f ../skill-explainer.skill && zip -r -X ../skill-explainer.skill skill-explainer
```
