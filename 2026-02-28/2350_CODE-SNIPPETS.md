# 2350_CODE-SNIPPETS.md
## Core Install (Bun Script)
```bash
~/.bun/bin/bunx --bun \
  oracle-skills@github:Soul-Brews-Studio/oracle-skills-cli#main \
  install -g -y
```

## Agent Discovery Logic
The CLI identifies installed agents by searching the user directory for specific configuration folders, such as `.claude/`, `.opencode/`, `.gemini/`, etc.

```typescript
// Pseudocode of agent patching
if (agent === 'antigravity') {
  installPath = `${HOME}/.gemini/antigravity/skills`;
}
```

## Installing a Skill
Skills are essentially markdown files (`SKILL.md`) and associated `scripts/` directories that are copied or symlinked to the agent's target tools/commands folder.
