# 2350_QUICK-REFERENCE.md
## What it does
`oracle-skills-cli` installs and manages "Oracle Skills" across dozens of AI agent interfaces. It's the central hub for providing common oracle behaviors (like `/who-are-you`, `/philosophy`, `/trace`, `/learn`) to Claude Code, OpenCode, Gemini, Cursor, etc.

## Installation
Quick 1-liner install:
```bash
curl -fsSL https://raw.githubusercontent.com/Soul-Brews-Studio/oracle-skills-cli/main/install.sh | bash
```

## Usage Patterns
```bash
# Install skills to all available agents
oracle-skills install -g

# Install explicitly to Gemini and Antigravity, skipping prompts
oracle-skills install -g -y -a gemini antigravity

# List installed
oracle-skills list -g
```
