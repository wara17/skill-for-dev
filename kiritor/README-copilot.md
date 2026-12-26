# ใช้ kiritor กับ GitHub Copilot

Copilot อ่าน plugin รูปแบบเดียวกับ Claude ได้ (`.claude-plugin/plugin.json` และ `.claude-plugin/marketplace.json`) จึงใช้ marketplace เดียวกันได้เลย ไม่ต้องทำไฟล์แยกสำหรับ Copilot
ใช้กับ Claude Code ดู [README-claude.md](README-claude.md)

| ใช้ Copilot ที่ไหน | วิธีที่แนะนำ |
|---|---|
| Copilot CLI (`copilot`) | [ติดตั้ง plugin ผ่านคำสั่ง](#copilot-cli) |
| VS Code (Copilot Chat / agent) | [ติดตั้ง plugin ผ่าน Agent Customizations](#vs-code) หรือ [copy skill เข้าโปรเจกต์](#copy-skill-เข้าโปรเจกต์-ใช้ได้ทั้ง-cli-และ-vs-code) |

> repo นี้เป็น private ต้องมีสิทธิ์อ่าน repo ก่อน และใน VS Code ให้ใช้ URL แบบ git เต็ม (`https://github.com/wara17/skill-for-dev.git`) เพราะแบบย่อ `owner/repo` ใช้กับ repo public

## Copilot CLI

1. เพิ่ม marketplace:

```bash
copilot plugin marketplace add wara17/skill-for-dev
```

2. ติดตั้ง plugin:

```bash
copilot plugin install kiritor@skill-for-dev
```

ถ้าอยู่ใน session ของ `copilot` อยู่แล้ว ใช้คำสั่ง `/plugin marketplace add wara17/skill-for-dev` และ `/plugin install kiritor@skill-for-dev` แทนได้

3. เรียกใช้: พิมพ์ `/` ใน session เพื่อดูรายการ skill หรือขอเป็นภาษาธรรมดาก็ได้ เช่น "ใช้ skill-explainer อธิบาย next-js-starto ให้หน่อย"

อัปเดต / ดูรายการ / ถอนการติดตั้ง:

```bash
copilot plugin marketplace update skill-for-dev
```

```bash
copilot plugin update kiritor
```

```bash
copilot plugin list
```

```bash
copilot plugin uninstall kiritor
```

## VS Code

ต้องเปิด setting `chat.plugins.enabled` ก่อน

1. เปิด **Agent Customizations** → **Browse** → เมนูเลือก source → **Configure Marketplaces** → **Add Marketplace** แล้วใส่:

```
https://github.com/wara17/skill-for-dev.git
```

2. กลับไปที่ **Browse** เลือก marketplace `skill-for-dev` แล้วกด **Install** ที่ `kiritor` (เลือก **User** สำหรับตัวเอง หรือ **Workspace** สำหรับโปรเจกต์นี้)
3. เปิด chat ใหม่ พิมพ์ `/` จะเห็น `/kiritor:next-js-starto`, `/kiritor:kt-springboot-starto`, `/kiritor:nocode-kt-ia`, `/kiritor:nocode-kt-change-review`, `/kiritor:nocode-next-change-review`, `/kiritor:nocode-next-code-review`, `/kiritor:nocode-bug-trace`, `/kiritor:nocode-kt-upgrade-plan`, `/kiritor:nocode-next-upgrade-plan`, `/kiritor:nocode-ac-plan` และ `/kiritor:skill-explainer` หรือพิมพ์ขอเป็นภาษาธรรมดาก็ได้ Copilot จะเลือก skill จาก `description`

อัปเดต: **Agent Customizations** → **Plugins** → **Check for and Apply Updates** หรือรันคำสั่ง **Chat: Update Plugins** จาก Command Palette

**ให้ทั้งทีมเห็น plugin นี้อัตโนมัติ:** ใส่ใน `.github/copilot/settings.json` ของโปรเจกต์ แล้ว commit

```json
{
  "extraKnownMarketplaces": {
    "skill-for-dev": {
      "source": { "source": "github", "repo": "wara17/skill-for-dev" }
    }
  },
  "enabledPlugins": {
    "kiritor@skill-for-dev": true
  }
}
```

## Copy skill เข้าโปรเจกต์ (ใช้ได้ทั้ง CLI และ VS Code)

ใช้เมื่อไม่อยากผ่าน plugin หรือ policy ขององค์กรปิด plugin marketplace ไว้ แบบนี้คำสั่งจะไม่มี `kiritor:` นำหน้า เช่น `/next-js-starto`

```bash
mkdir -p .github/skills && unzip kiritor/next-js-starto.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/skill-explainer.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-kt-ia.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-kt-change-review.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-next-change-review.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-next-code-review.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-bug-trace.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-kt-upgrade-plan.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-next-upgrade-plan.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/nocode-ac-plan.skill -d .github/skills/
```

```bash
mkdir -p .github/skills && unzip kiritor/kt-springboot-starto.skill -d .github/skills/
```

| ที่วาง | ใครได้ใช้ |
|---|---|
| `.github/skills/` | ทุกคนในโปรเจกต์ (commit ได้) |
| `~/.copilot/skills/` | คุณคนเดียว ทุกโปรเจกต์ |

- ต้องแตกทั้งโฟลเดอร์ เพราะ skill ใช้ไฟล์ใน `references/`, `scripts/` และ `assets/` ด้วย
- ไม่อัปเดตเอง ต้องแตกไฟล์ใหม่ทุกครั้งที่ skill เปลี่ยน

## ข้อควรรู้เมื่อใช้กับ Copilot

- **ต้องใช้ agent mode:** skill ของ kiritor รันสคริปต์ Node (เช่น `detect-stack.mjs`, `skill-inventory.mjs`) และเขียนไฟล์ จึงต้องใช้ agent mode ที่อนุญาตให้รันคำสั่ง terminal และเครื่องต้องมี Node
- **skill ชื่อซ้ำ ตัวที่อยู่ในโปรเจกต์ชนะ:** Copilot CLI ใช้ skill ที่เจอก่อน โดยดูจาก `.github/skills/`, `.agents/skills/`, `.claude/skills/` ของโปรเจกต์ก่อน แล้วค่อยดู `~/.copilot/skills/` และ plugin ถ้ามี skill ชื่อเดียวกันทั้งในโปรเจกต์และใน plugin ตัวใน plugin จะถูกข้ามโดยไม่มีอะไรเตือน
- **`next-js-starto` เขียนไฟล์ให้ Copilot ด้วย:** ไฟล์กฎที่สร้าง (`AGENTS.md` และ `.github/copilot-instructions.md`) Copilot อ่านเองทุกครั้งหลังจากนี้ ถ้าใช้แค่ Copilot ให้สั่ง `/kiritor:next-js-starto copilot` จะไม่สร้าง CLAUDE.md `kt-springboot-starto` ก็เหมือนกัน
- **Copilot รัน skill เองตามกฎใน AGENTS.md ไม่ได้ทุก client:** ถ้า AGENTS.md บอกให้รัน `codebase` เพราะ CODEBASE.md เก่า Copilot จะบอกให้คุณสั่งเอง
- **ความเข้ากันได้:** Copilot รองรับรูปแบบ plugin ของ Claude ก็จริง แต่บางส่วน (เช่น hooks) อาจไม่ทำงานในทุก client ส่วน kiritor มีแค่ skill จึงไม่กระทบ

## อ้างอิง

- Copilot CLI: [Finding and installing plugins](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-finding-installing), [CLI plugin reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference)
- VS Code: [Agent Skills](https://code.visualstudio.com/docs/agent-customization/agent-skills), [Agent plugins](https://code.visualstudio.com/docs/agent-customization/agent-plugins), [Agent plugin reference](https://code.visualstudio.com/docs/agents/reference/agent-plugin-reference)
