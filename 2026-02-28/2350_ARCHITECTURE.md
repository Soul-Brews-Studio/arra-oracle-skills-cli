# 2350_ARCHITECTURE.md
## Directory Structure
- `install.sh`: The one-liner Bash installation script for setting up the environment.
- `index.ts`: The main entrypoint for the CLI (run via Bun).
- `package.json`: Contains CLI metadata and dependencies.
- `src/`: Contains commands, profiles, and skill loading mechanisms.

## Entry Points
- `install.sh` acts as the quick bootstrap which sets up Bun, ghq, and eventually routes to the global CLI install.
- The `oracle-skills` CLI has the following commands: `install`, `uninstall`, `list`, `profiles`, and `agents`.

## Core Abstractions
- **Agents**: Supports >12 AI coding agents (Claude Code, OpenCode, Cursor, Gemini, Antigravity, etc.). Finds and patches their respective skill/command directories.
- **Skills**: Individual skill sets (e.g., `learn`, `trace`, `who-are-you`) located locally or grabbed globally.
- **Profiles**: Sets of skills logically grouped together (e.g., `seed`, `full`, `minimal`).

## Dependencies
- Relies heavily on `bun` for fast execution and `$ Shell` capabilities.
- Relies on `ghq` for project/repo tracking implicitly in the `project`, `learn`, and `trace` skills.
