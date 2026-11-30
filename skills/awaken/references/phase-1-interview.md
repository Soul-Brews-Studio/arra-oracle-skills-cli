# Phase 1 — รู้จักกัน, the batch freetext interview

> Loaded on demand by `awaken`. One batched question set rather than a prompt-per-field, with the exact wording in Thai and English. Read it when running the interview, in both modes.

## Phase 1: รู้จักกัน — Batch Freetext (ทั้ง 2 mode)

```bash
phase 1   # timing stamp (#429)
```

> "บอกเราเกี่ยวกับ Oracle ของคุณ — ตอบรวมทีเดียว"

### Auto-Fill from Context (ก่อนถาม)

Before showing questions, auto-detect what you can from the environment:

```bash
# Human name
git config user.name 2>/dev/null
gh api user --jq '.login' 2>/dev/null

# Repo purpose
if [ -f "package.json" ]; then
  cat package.json | grep -E '"(name|description)"' | head -2
fi
if [ -f "README.md" ]; then
  head -5 README.md
fi

# Language hints
echo $LANG $LC_ALL
if [ -f "CLAUDE.md" ]; then
  grep -i "language" CLAUDE.md | head -1
fi

# Repo name → suggest Oracle name
basename "$(pwd)" | sed 's/-oracle$//' | sed 's/-/ /g'
```

**If auto-fill found enough data** (at least oracle name + human name + purpose), show pre-filled:

```
🌟 ฉันรู้จักคุณบ้างแล้ว:

  1. Oracle ชื่อ: [auto from repo name]
  2. คุณชื่อ: [auto from git config]
  3. ช่วยเรื่อง: [auto from package.json/README]
  4. Theme hint: [suggested from repo domain]
  5. ภาษา/experience/team: [auto from locale + context]

  แก้ไขอะไรไหม? พิมพ์แก้แล้ว Enter หรือ Enter เพื่อยืนยัน
```

**If not enough context**, offer a trace hint before asking:

```
💡 อยากให้ Oracle เข้าใจ project มากขึ้นก่อน?
   พิมพ์ /trace --deep หรือ /learn เพื่อสำรวจ codebase ก่อน แล้วกลับมา /awaken อีกครั้ง
   หรือ Enter เพื่อตอบเอง
```

Then fall through to the manual questions below.

### Show All Questions (1 prompt)

Ask ALL questions at once. User answers freetext in one message. AI parses.

```
🌟 บอกเกี่ยวกับ Oracle ของคุณ:

1. Oracle ชื่ออะไร?
2. คุณชื่ออะไร? (นามแฝง/ชื่อเล่นก็ได้)
3. Oracle จะช่วยเรื่องอะไร?
4. ชอบอะไร? (สัตว์, สี, ธรรมชาติ, ตำนาน — hint ให้ Oracle คิด theme)
5. เพศ? ภาษา? experience? team? จะใช้บ่อยแค่ไหน?

ตอบรวมเลย — จะเป็นประโยคยาวๆ หรือคั่นด้วยจุลภาค ก็ได้:
```

**Example answers** (user freetext):
```
> Thor, Nat, course pricing, ชอบฟ้าร้อง, he Mixed senior solo daily
```
```
> ชื่อ Athena ครับ ผมชื่อ Pete จะใช้ช่วยวิเคราะห์ตลาด ชอบนกฮูกกับพระจันทร์ เพศชาย ใช้ภาษาไทยเป็นหลัก เพิ่งเริ่มเรียนรู้ ใช้คนเดียว ทุกวัน
```
```
> Odin, Nat, everything, ชอบหมาป่ากับ rune
```

### AI Parse Logic

After user replies, parse freetext into these fields:

| Field | Required? | Fallback if missing |
|-------|-----------|---------------------|
| `oracle_name` | **YES** | ❓ ถามเพิ่ม |
| `human_name` | **YES** | ❓ ถามเพิ่ม |
| `purpose` | **YES** | ❓ ถามเพิ่ม |
| `theme_hint` | no | Oracle เลือกจาก purpose |
| `human_pronouns` | no | default: ไม่ระบุ |
| `oracle_pronouns` | no | default: ไม่ระบุ |
| `language` | no | default: Thai (from Language Selection step) |
| `experience` | no | default: intermediate |
| `team` | no | default: solo |
| `usage` | no | default: daily |
| `extra` | no | — |

### Oracle Name Auto-Append Rule

**Oracle name MUST end with "Oracle".**

- User says "Thor" → `oracle_name = "Thor Oracle"`
- User says "Thor Oracle" → `oracle_name = "Thor Oracle"` (already correct)
- User says "Athena" → `oracle_name = "Athena Oracle"`
- User says "My Little Pony Oracle" → `oracle_name = "My Little Pony Oracle"` (already correct)

Apply this normalization silently during parse. Show the final name in the confirmation.

### Confirm Parse + Ask Missing

Show what was parsed:

```
✅ Got:
  Oracle:     Thor Oracle
  Human:      Nat
  Purpose:    course pricing
  Theme hint: ฟ้าร้อง
  Pronouns:   he | Oracle: ไม่ระบุ
  Language:   Mixed
  Experience: senior
  Team:       solo
  Usage:      daily
```

If any **required** field is missing, ask ONLY the missing ones:

```
❓ ขาดอีกนิด:
  • Oracle ชื่ออะไรดี?
  • Oracle จะช่วยเรื่องอะไร?
```

### Theme = AI Surprise

**Do NOT ask for theme directly.** Ask for a "hint" (Q4: ชอบอะไร?).

From the hint + purpose, AI generates a theme metaphor that:
- Connects the hint to the purpose
- Creates a surprising, poetic metaphor
- Gives the Oracle personality

**Examples:**

| Purpose | Hint | AI-Generated Theme |
|---------|------|--------------------|
| course pricing | ฟ้าร้อง | "God of Thunder ⚡ — ฟ้าร้องก่อนฝน ตั้งราคาก่อนขาย" |
| market analysis | นกฮูกกับพระจันทร์ | "Night Owl 🦉 — เห็นในที่มืด วิเคราะห์ในที่คนอื่นมองข้าม" |
| everything | หมาป่ากับ rune | "Allfather's Wolves 🐺 — ส่ง Huginn กับ Muninn ไปสำรวจทุกมิติ" |
| no hint given | (from purpose: accounting) | "The Ledger 📒 — ทุกตัวเลขมีเรื่องเล่า ทุกบรรทัดมีความหมาย" |

Show theme to user as a surprise:

```
🎭 Theme: "God of Thunder ⚡ — ฟ้าร้องก่อนฝน ตั้งราคาก่อนขาย"
   (AI คิดจาก hint + purpose ของคุณ — ชอบไหม? ถ้าไม่ชอบบอกได้)
```

If user doesn't like it → generate a new one or let them specify.

**Duration**: ~1 minute (1-2 rounds max)

---

