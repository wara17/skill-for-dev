# ใช้ kiritor กับ Claude Code

ติดตั้งครั้งเดียวได้ทุก skill ใน kiritor เรียกใช้ด้วย `/kiritor:<ชื่อ skill>`
ใช้กับ Copilot ดู [README-copilot.md](README-copilot.md)

## วิธีที่ 1: ติดตั้งเป็น plugin (แนะนำ)

1. เพิ่ม marketplace:

```bash
claude plugin marketplace add wara17/skill-for-dev
```

2. ติดตั้ง plugin:

```bash
claude plugin install kiritor@skill-for-dev
```

3. เปิด Claude Code ใหม่ แล้วเรียกใช้:

```
/kiritor:next-js-starto
/kiritor:kt-springboot-starto
/kiritor:skill-explainer next-js-starto
/kiritor:nocode-kt-ia OrderService#cancel
/kiritor:nocode-kt-change-review
/kiritor:nocode-next-change-review
/kiritor:nocode-bug-trace <stack trace>
/kiritor:nocode-kt-upgrade-plan boot=3.5 online
/kiritor:nocode-next-upgrade-plan online
/kiritor:nocode-ac-plan <AC>
/kiritor:nocode-solution-options <requirement>
```

พิมพ์ขอเป็นภาษาธรรมดาก็ได้ เช่น "วางกฎโปรเจกต์ Next ให้หน่อย" Claude จะเลือก skill ให้จาก `description` ของแต่ละตัว

> repo นี้เป็น private เครื่องที่ติดตั้งต้องมีสิทธิ์อ่าน repo ก่อน (login ผ่าน `git` หรือ `gh auth login`) ถ้าไม่มีสิทธิ์ คำสั่ง `marketplace add` จะ fail

### เลือกว่าจะติดตั้งให้ใครใช้ (`--scope`)

| scope | ใครได้ใช้ | เหมาะกับ |
|---|---|---|
| `user` (ค่าเริ่มต้น) | คุณคนเดียว ทุกโปรเจกต์ | ใช้ส่วนตัว |
| `project` | ทุกคนที่ clone โปรเจกต์นั้น (บันทึกลง `.claude/settings.json` ซึ่ง commit ได้) | ให้ทั้งทีมใช้ |
| `local` | คุณคนเดียว เฉพาะโปรเจกต์นั้น (ไม่ commit) | ลองใช้ก่อน |

```bash
claude plugin install kiritor@skill-for-dev --scope project
```

### อัปเดต (เมื่อมี skill ใหม่หรือมีการแก้ skill)

```bash
claude plugin marketplace update skill-for-dev
```

```bash
claude plugin update kiritor@skill-for-dev
```

อัปเดตแล้วต้องเปิด Claude Code ใหม่

### ดูรายการ / ถอนการติดตั้ง

```bash
claude plugin list
```

```bash
claude plugin uninstall kiritor@skill-for-dev
```

## วิธีที่ 2: ลองแบบไม่ติดตั้ง

เหมาะตอนกำลังเขียนหรือแก้ skill ใน repo นี้เอง เพราะเห็นผลทันทีโดยไม่ต้อง push

```bash
claude --plugin-dir ./kiritor
```

## วิธีที่ 3: ใช้ไฟล์ `.skill` (ไม่ผ่าน plugin)

ไฟล์ `.skill` คือไฟล์ zip ของแต่ละ skill แตกแล้ววางได้เลย แบบนี้คำสั่งจะไม่มี `kiritor:` นำหน้า เช่น `/next-js-starto`

```bash
mkdir -p .claude/skills && unzip kiritor/next-js-starto.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/skill-explainer.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-kt-ia.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-kt-change-review.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-next-change-review.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-bug-trace.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-kt-upgrade-plan.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-next-upgrade-plan.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-ac-plan.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/nocode-solution-options.skill -d .claude/skills/
```

```bash
mkdir -p .claude/skills && unzip kiritor/kt-springboot-starto.skill -d .claude/skills/
```

- ถ้าจะใช้กับทุกโปรเจกต์ในเครื่อง ให้แตกลง `~/.claude/skills/` แทน
- ต้องแตกทั้งโฟลเดอร์ เพราะ skill ใช้ไฟล์ใน `references/`, `scripts/` และ `assets/` ด้วย
- ข้อเสีย: ไม่อัปเดตเอง ต้องแตกไฟล์ใหม่ทุกครั้งที่ skill เปลี่ยน

## ปัญหาที่พบบ่อย

| อาการ | วิธีแก้ |
|---|---|
| พิมพ์ `/kiritor:` แล้วไม่เจอ skill | เปิด Claude Code ใหม่ หลังติดตั้งหรืออัปเดต แล้วเช็คด้วย `claude plugin list` |
| `marketplace add` fail | เครื่องยังไม่มีสิทธิ์อ่าน repo private ให้ login `gh auth login` หรือตั้งค่า git credential |
| ได้ skill รุ่นเก่า | รัน `marketplace update` ก่อน แล้วค่อย `plugin update` |
| มี skill ชื่อซ้ำกันทั้งใน `.claude/skills/` และใน plugin | ลบตัวใดตัวหนึ่งออก ไม่อย่างนั้น AI อาจเลือกผิดตัว |
