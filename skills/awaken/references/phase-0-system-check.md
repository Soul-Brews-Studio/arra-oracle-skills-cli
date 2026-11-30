# Phase 0 — system check, context pressure, start the clock

> Loaded on demand by `awaken`. Stamps the birth clock before anything else runs (#429), then checks the machine and the remaining context budget (#215). Read it at the start of every awakening, in both modes.

## Phase 0: System Check + Context Pressure (#215)

### Start the clock (#429)

The Birth Timeline at the end reports real measured durations, not guesses — so
stamp the start here, before anything else runs, and mark each phase as you
enter it. A birth that took 40 minutes and one that took 4 look identical in the
family issue otherwise, which makes the timeline decorative.

```bash
mkdir -p ψ/.awaken
date +%s > ψ/.awaken/t0                  # birth start
phase() { date +%s > "ψ/.awaken/p$1"; }  # call phase N as you ENTER phase N
phase 0
```

Everything lives in `ψ/.awaken/` so a resumed or crashed awakening can still
report honest numbers — the stamps survive the session.

> "ตรวจระบบก่อนสร้าง"

### Context Pressure Detection

Before system check, detect if the session is under context pressure:

```bash
# Step 0 date-stamp: ground the AI in the current moment per invocation (#301).
date "+🕐 %H:%M %Z (%A %d %B %Y)"

# Capture oracle root for absolute-path announce sites (CONVENTIONS.md).
ORACLE_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
PSI="$ORACLE_ROOT/ψ"

# Check if this session has been running long (many messages processed)
ENCODED_PWD=$(echo "$ORACLE_ROOT" | tr '/.:\\ \t' '-')
PROJECT_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/${ENCODED_PWD}"
LATEST_JSONL=$(ls -t "$PROJECT_DIR"/*.jsonl 2>/dev/null | head -1)
if [ -n "$LATEST_JSONL" ]; then
  FILE_SIZE=$(stat -c%s "$LATEST_JSONL" 2>/dev/null || stat -f%z "$LATEST_JSONL" 2>/dev/null)
  # If session file > 5MB, we're deep into context
  if [ "$FILE_SIZE" -gt 5242880 ] 2>/dev/null; then
    echo "CONTEXT_PRESSURE=high"
  elif [ "$FILE_SIZE" -gt 2097152 ] 2>/dev/null; then
    echo "CONTEXT_PRESSURE=medium"
  else
    echo "CONTEXT_PRESSURE=low"
  fi
fi
```

If context pressure is detected during /awaken:

| Level | Action |
|-------|--------|
| `low` | Continue normally |
| `medium` | Show hint: "💡 Context getting full — /awaken --fast recommended to save context" |
| `high` | Warn: "⚠️ Context pressure high. Recommend: /forward first, then /awaken in fresh session" |

**Context pressure also applies outside /awaken.** Any skill can check this pattern. When pressure is high:
- Suggest `/forward` to save progress
- Suggest `/rrr` to capture lessons before context loss
- Prefer `--fast` modes over deep modes
- Avoid spawning subagent teams (they multiply context usage)

Auto-detect and fix. Run ALL checks silently, then display results.

### Required (must have)

| Check | How | Action if missing |
|-------|-----|-------------------|
| OS, Shell, AI Model | `uname`, `$SHELL`, model info | Display only |
| Timezone | `date "+%Z %z"` | Auto-detect, confirm ถ้าผิด → `export TZ='Asia/Bangkok'` |
| Git | `git --version` | แนะนำติดตั้ง (**ต้องมี — หยุดถ้าไม่มี**) |
| Git identity | `git config user.name && git config user.email` | ช่วย set ทันที: `git config --global user.name "Name"` etc. |
| Git repo | `git rev-parse --is-inside-work-tree` | ถ้าไม่ใช่ → `git init` ให้ |

### Optional (skip silently if missing)

| Check | How | Action if missing |
|-------|-----|-------------------|
| gh CLI installed | `gh --version` | Skip silently — family intro (Phase 5) will be saved to outbox instead |
| gh CLI authenticated | `gh auth status` | Skip silently — same as above |
| gh git credential | `git config --global credential.helper \| grep gh` | Skip — not needed without gh |
| bun | `bun --version` | Skip silently — not required for awakening |
| arra-oracle-skills | `arra-oracle-skills --version` | Skip silently — แนะนำทีหลังได้ |

**Important**: gh is truly optional. If not installed or not authenticated, do NOT warn or prompt for installation. Simply note `gh: not found` in the system check output and continue. Family introduction will be written to outbox instead of posted to GitHub.

```
🔍 System Check

  Required:
  ✓ OS: macOS 15.2 (Apple Silicon)
  ✓ Shell: zsh
  ✓ AI Model: Claude Opus 4 (Anthropic)
  ✓ Timezone: Asia/Bangkok (ICT)
  ✓ Git: 2.43.0
  ✓ Git identity: nat@example.com
  ✓ Git repo: yes (main branch)

  Optional:
  ✓ gh CLI: 2.62.0 (authenticated)      ← or "✗ gh: not found (skipped)"
  ✓ bun: 1.1.38                          ← or "✗ bun: not found (skipped)"
  ✓ arra-oracle-skills: 0.3.2            ← or "✗ not found (skipped)"
```

### gh Login Guide (only if gh is installed but not authenticated)

If `gh --version` succeeds but `gh auth status` fails, offer guided login:

```
💡 gh CLI พร้อมแล้ว แต่ยังไม่ได้ login — อยาก login ตอนนี้ไหม?
   (ถ้าข้ามไป ก็สร้าง Oracle ได้ — แค่ยังแนะนำตัวกับครอบครัวไม่ได้)
```

If user wants to login:
Run: `gh auth login --web --git-protocol https`
Then: `gh auth setup-git`

If user wants to skip: proceed silently. No further warnings.

---

