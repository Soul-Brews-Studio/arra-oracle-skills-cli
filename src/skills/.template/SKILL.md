---
name: template
description: Skill template with Bun Shell pattern. Copy this folder to create new skills.
metadata:
  internal: true
---

# /template - Skill Template

Copy this folder to create a new skill.

## Usage

```
/your-skill [args]
```

## Step 0: Timestamp

```bash
date "+🕐 %H:%M %Z (%A %d %B %Y)"
```

## Step 1: Run Script

```bash
bun scripts/main.ts "$ARGUMENTS"
```

Or fallback (if Bun not available):
```bash
npx tsx scripts/main.ts "$ARGUMENTS"
```

## Step 2: Process Output

Display results from script.

---

## Creating a New Skill

1. Copy `_template/` folder
2. Rename to your skill name
3. Update `SKILL.md`:
   - Change `name:` in frontmatter
   - Change `description:` in frontmatter
   - Update usage instructions
4. Edit `scripts/main.ts` with your logic
5. Test locally with `bun scripts/main.ts`

## File Structure

```
your-skill/
├── SKILL.md          ← Instructions for Claude
└── scripts/
    └── main.ts       ← Bun Shell logic
```

## Frontmatter Required

```yaml
---
name: your-skill-name
description: One line description. Use when user says "X", "Y", or "Z".
---
```

**Note**: Description is the trigger signal. Include action words and use cases.

---

ARGUMENTS: $ARGUMENTS

## Writing files — name the mechanism (#507)

A skill that says "write the report to `<path>`" has not said how, so each host picks: one
uses its Write tool, one shells out to `echo` and loses every backtick, one opens an editor
and waits forever. Multi-line content needs the mechanism written down.

**The rule: say which, and why.**

| content | mechanism | why |
|---|---|---|
| multi-line text, code, markdown | the host's **Write/Edit tool** | no quoting layer at all |
| content with backticks, `$`, `!` | **quoted heredoc** — `cat > f <<'EOF'` | unquoted `<<EOF` expands them silently |
| one short line appended | `printf '%s\n' ... >> f` | `echo` differs between shells on `\n` and `-e` |
| a file the skill then reads back | Write tool, then read the path | proves it landed |

Never `echo "<multi-line>"`, never an unquoted heredoc for content with shell characters,
and never an interactive editor — a skill that waits for a human keystroke hangs the run.
