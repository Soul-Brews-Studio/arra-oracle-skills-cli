# arra-oracle-skills-cli

29 skills for AI coding agents — persistent memory, session awareness, and collaborative tools.

## Install

**One line, any agent** — [Vercel's `skills` CLI](https://skills.sh), nothing installed first:

```bash
npx skills add Soul-Brews-Studio/arra-oracle-skills-cli
```

It clones this repo, finds the skills in `skills/`, and asks which of them and which
agents you want. Add `--all` to take every skill without being asked, `-g` for
user-level instead of this project, and `-s <name>` for one skill. Files land in
`~/.agents/skills/<name>/` and each agent directory gets a symlink, so one copy serves
Claude Code, Codex, Cursor, Zed and the rest at once. `npx skills ls` lists what you have,
`npx skills update` refreshes it.

**In Claude Code** — as a plugin, if you prefer `/plugin` to a terminal:

```
/plugin marketplace add Soul-Brews-Studio/arra-oracle-skills-cli
/plugin install oracle-skills@oracle-skills
```

**With our own CLI** — the only path that knows about *profiles*:

```bash
bunx --bun github:Soul-Brews-Studio/arra-oracle-skills-cli#alpha install -g -y -p full
```

`-p full` gives you every stable skill — see the Profiles table below for the current count.
Everything else is a flag on that same command.

Which to use: `npx skills` if you want skills; our CLI if you want a *set* of them
(`minimal` / `standard` / `full` / `lab`) or an agent it supports that Vercel's does not.

<details>
<summary>Flags, other agents, updating</summary>

| want | add |
|---|---|
| a smaller set | `-p standard` · `-p minimal` — counts in the Profiles table below |
| experimental too | `-p lab` — same as `full` whenever nothing is currently flagged experimental |
| a few extra skills | `-s recap rrr trace` — added **on top of** the profile |
| a specific agent | `--agent codex` · `cursor` · `opencode` · `gemini-cli` · `claude-code` |
| several at once | `--agent claude-code codex opencode` |
| slash-command stubs | `--with-commands` — Codex, OpenCode and Gemini need these |
| this project only | drop `-g` → installs to `./.claude/skills/` |
| federated agents | `--with-thclaws` / `-a thclaws` / `--all-detected` — never auto-detected (#330) |

**Update** the way you installed: plugin → `/plugin update oracle-skills@oracle-skills`; terminal → re-run the command. Don't update *through* an installed `arra-oracle-skills` binary — it carries its own frozen copy of the skills, so once it's older than yours, "update" writes the old set back. Always fetch from GitHub.

**npm** is a lagging mirror (publishing is manual). `npx arra-oracle-skills@latest` works; never pin an exact `-alpha` version from git history — not every bump is published.

**zsh note:** `-s` needs each name as its own word, and zsh doesn't split `$VARS` — write names literally or use `${=NAMES}`, or you'll silently get only the profile.

**20 agents:** Claude Code, Codex, Hermes Agent, OpenCode, Cursor, Gemini CLI, Amp, Kilo Code, Roo Code, Goose, Antigravity, GitHub Copilot, OpenClaw, Droid, Windsurf, Cline, Aider, Continue, Zed, thClaws

</details>

## Skills

<!-- skills:start -->

📚 **29 skills**

| # | Skill | Type | Description |
|---|-------|------|-------------|
| 1 | **about-oracle** | skill + subagent | What is Oracle |
| 2 | **awaken** | skill | Guided Oracle birth and awakening ritual |
| 3 | **bampenpien** | skill | บำเพ็ญเพียร |
| 4 | **bud** | skill | Create a new oracle via maw bud |
| 5 | **create-shortcut** | skill | Create local skills as shortcuts |
| 6 | **dig** | skill | Mine Claude Code sessions |
| 7 | **evolution** | skill | Learn a codebase by reading what CHANGED |
| 8 | **fearless** | skill | Turn "I am afraid to do this" into a list of… |
| 9 | **feel** | skill | Capture how the system feels |
| 10 | **find-root-cause** | skill | Trace the root cause of a problem |
| 11 | **forward** | skill | Hand off the current session to the next one |
| 12 | **go** | skill | Manage Oracle skills |
| 13 | **incubate** | skill | Clone or create repos for active development |
| 14 | **learn** | skill + subagent | Explore a codebase with parallel Haiku… |
| 15 | **oracle-cheatsheet** | skill | Generate a copy-paste cheat sheet from the… |
| 16 | **oracle-family-scan** | skill + code | Oracle Family Registry |
| 17 | **oracle-prism** | skill | Multi-perspective analysis |
| 18 | **philosophy** | skill | Display Oracle philosophy |
| 19 | **project** | skill + code | Clone and track external repos |
| 20 | **psi** | skill | Attach a code repo's ψ vault to a caretaker… |
| 21 | **recap** | skill + code | Session orientation and awareness |
| 22 | **resonance** | skill | Capture a resonance moment |
| 23 | **round-table** | skill + code | Convene a Round Table (โต๊ะกลม): 3–8 souls |
| 24 | **rrr** | skill | Create a session retrospective with an AI… |
| 25 | **soul** | skill + code | Bring an Oracle into the current repo |
| 26 | **trace** | skill | Find projects, code, and knowledge across… |
| 27 | **trinity** | skill | Retire something properly |
| 28 | **where-we-are** | skill | Session awareness |
| 29 | **who-are-you** | skill | Know ourselves |

<!-- skills:end -->

## Profiles

<!-- profiles:start -->

| Profile | Count | Skills |
|---------|-------|--------|
| **minimal** | 7 | `about-oracle`, `forward`, `go`, `recap`, `rrr`, `trace`, `who-are-you` |
| **standard** | 22 | `about-oracle`, `awaken`, `bampenpien`, `bud`, `create-shortcut`, `dig`, `feel`, `forward`, `go`, `incubate`, `learn`, `oracle-cheatsheet`, `oracle-family-scan`, `oracle-prism`, `oracle-write-complete-book`, `psi`, `recap`, `resonance`, `rrr`, `trace`, `where-we-are`, `who-are-you` |
| **full** | 32 | all except `dream`, `fyi`, `watch` |
| **lab** | 35 | all |

Switch anytime: `/go standard`, `/go full`, `/go lab`

<!-- profiles:end -->

## CLI

```
init [options]                      # first-time setup: install the minimal profile globally
install [options]                   # install skills (default profile: minimal); alias: add
uninstall [options]                 # remove installed skills
select [options]                    # interactive skill picker
list [options]                      # show installed skills
profiles [name]                     # list profiles and their counts
agents                              # list supported agents
about                               # version, prerequisites, status
awaken                              # start the Oracle awakening ritual
inspect [skill]                     # one skill: profiles, agents, hooks, hidden status
xray [options] <target> [project]   # deep scan (e.g. xray memory)
shortcut [action] [name] [cmd...]   # create, list and delete command shortcuts
contacts [options] [action] [name]  # manage Oracle contacts — add, list, remove
deprecate <skill> [message]         # mark a bundled skill deprecated (maintainer-only, source tree)
```

`--help` on any of them is the authority; this list is checked against
`src/cli/commands/*.ts` (13 modules, 14 commands — `xray.ts` registers both `inspect`
and `xray`, and `install` answers to `add`).

## Developing a Skill

Two commands. Both are safe to run repeatedly.

```bash
bun run new my-skill "What it does. Use when user says \"my-skill\"."
bun run check
```

`new` writes `skills/my-skill/SKILL.md` with frontmatter that passes validation, then
compiles so the skill is in `marketplace.json` before you start writing. `--vault` puts it
in `src/skills/` with `hidden: true` instead — for a skill that needs a fleet, an extra
toolchain, or this repo to be useful (see the day-one test in `CLAUDE.md`).

`check` runs every gate CI runs, in CI's order, and names the ones that fail:

```
  ok   compile (validate skills + regenerate manifest)
  ok   manifest committed and current
  ok   README regenerated from disk
  ok   no untracked generated artifacts
  ok   skill scripts executable (mode 100755)
  ok   CLI answers --help, agents, --list
  ok   tests (unit + e2e)
  ok   registry snapshot fresh

✨ 8/8 gates pass — safe to open a PR against alpha
```

The one people used to forget is `manifest committed and current` — `.claude-plugin/marketplace.json`
is generated from `skills/`, and CI fails on drift, so it must be committed alongside the skill.

Everything targets the `alpha` branch (`gh pr create --base alpha`); see `CLAUDE.md` for why
`main` is dead.

## Deprecating a Skill

npm-deprecate style, not delete: a deprecated skill stays in the repo and installs
fine when named explicitly (`-s`/`add --skill`), but drops out of every profile's
default set and prints a warning at install time.

```bash
# Mark deprecated, with a reason and a pointer to the replacement
bun run src/cli/index.ts deprecate old-skill "renamed, use new-skill instead" --superseded-by new-skill

# Reverse it
bun run src/cli/index.ts deprecate old-skill --undeprecate
```

This edits the skill's own `SKILL.md` frontmatter (`deprecated: true`,
`deprecated-message:`, `superseded-by:`) in the source tree — run it from a
checkout, then rebuild (`bun run build`) and release before it reaches installed
copies. For a full retirement (removed from the bundle, not just hidden), see
Zombie Skills below.

<!-- secret-skills:start -->

## Zombie Skills

Archived skills — excluded from every profile — live in their own repository:

**→ https://github.com/Soul-Brews-Studio/arra-oracle-skills-archive**

Moved out of this repo starting 2026-08-22. Nothing was deleted: their full history
remains in this git log, and `src/skills/.archive/MOVED.md` is the breadcrumb.

```bash
git clone https://github.com/Soul-Brews-Studio/arra-oracle-skills-archive
cp -R arra-oracle-skills-archive/skills/<name> ~/.claude/skills/
```

`arra install -s <zombie-name>` no longer resolves — those skills are not bundled
in the CLI any more. That path was removed deliberately, not by accident.
<!-- secret-skills:end -->

## Origin

[Nat Weerawan](https://github.com/nazt) — [Soul Brews Studio](https://github.com/Soul-Brews-Studio) · MIT
