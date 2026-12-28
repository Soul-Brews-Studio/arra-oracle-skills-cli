# arra-oracle-skills-cli

Agent skills for AI coding agents — session memory, codebase reading, and the rituals an
oracle runs on itself. Written for Claude Code, portable to anything that reads the
[Agent Skills](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview)
format.

## Install

**One line, any agent** — [Vercel's `skills` CLI](https://skills.sh), nothing installed first:

```bash
npx skills add Soul-Brews-Studio/arra-oracle-skills-cli
```

With no flags it lists what is here and asks which skills and which agents you want.
Nothing is installed until you pick.

| you want | run |
|---|---|
| see what's here, install nothing | `npx skills add Soul-Brews-Studio/arra-oracle-skills-cli -l` |
| a few named skills | `… -s recap -s rrr -s trace` |
| everything, no questions | `… --all` |
| user-level, not this project | add `-g` |
| one agent only | `-a claude-code` |
| try a skill without installing it | `npx skills use Soul-Brews-Studio/arra-oracle-skills-cli@recap` |

Then: `npx skills ls -g` lists what you have, `npx skills update` refreshes it,
`npx skills remove <name>` takes one away.

<details>
<summary>Where the files actually land — measured, because it differs by flag</summary>

**Without `-a`:** the real directory is `~/.agents/skills/<name>/`, and each agent
directory gets a symlink to it. One copy serves everything. On this machine a single
`--all` install wrote one store and linked it into **54 agent directories**, Claude Code,
Hermes, OpenClaw, Windsurf, Roo, Goose and Grok among them.

**With `-a claude-code`:** the files are **copied straight into `~/.claude/skills/<name>/`**
and the shared store is not used. Same skills, different layout — worth knowing before you
go looking for them.

Either way the install is recorded in `~/.agents/.skill-lock.json`, which is what makes
`ls`, `update` and `remove` able to see it. A skill sitting in that directory with no lock
entry is invisible to all three.

`ls` and `remove` default to **project** scope. Pass `-g` for the global ones or they will
tell you they found nothing.

</details>

**In Claude Code** — as a plugin, if you prefer `/plugin` to a terminal:

```
/plugin marketplace add Soul-Brews-Studio/arra-oracle-skills-cli
/plugin install oracle-skills@oracle-skills
```

**With our own CLI** — for the agents Vercel's does not reach, and for *profiles*:

```bash
bunx --bun github:Soul-Brews-Studio/arra-oracle-skills-cli#alpha install -g -y -p full
```

Which to use: **`npx skills` unless you need something it lacks.** It is the path this
repo is tested against on every push, it installs skills from *any* repo rather than only
ours, and it keeps a lockfile. Ours adds profiles (`minimal` / `standard` / `full` / `lab`),
`uninstall` with orphan cleanup, and the few agents it has no entry for.

How few was measured rather than argued, agent by agent, in
[`docs/AGENT-PATHS.md`](docs/AGENT-PATHS.md) — which also records that the exercise found
more wrong destinations on our side than on theirs.

<details>
<summary>Our CLI's flags, other agents, updating</summary>

| want | add |
|---|---|
| a smaller set | `-p standard` · `-p minimal` — the default is `full`; counts in the Profiles table below |
| experimental too | `-p lab` |
| a few extra skills | `-s recap rrr trace` — added **on top of** the profile |
| a specific agent | `--agent codex` · `cursor` · `opencode` · `gemini-cli` · `claude-code` |
| several at once | `--agent claude-code codex opencode` |
| Rovo CLI | `-a rovo -g` for `~/.rovo/skills/` or `-a rovo` for the project's shared `.agents/skills/` |
| slash-command stubs | `--with-commands` — Codex, OpenCode and Gemini need these |
| this project only | drop `-g` → installs to `./.claude/skills/` |
| federated agents | `--with-thclaws` / `-a thclaws` / `--all-detected` — never auto-detected (#330) |
| make a machine *match* a profile | `--align` — the only flag that REMOVES skills. Without it `install` is purely additive, whatever `-p` you pass; removed skills are moved to a recovery directory, never deleted |

**Update** the way you installed: plugin → `/plugin update oracle-skills@oracle-skills`;
terminal → re-run the command. Don't update *through* an installed
`arra-oracle-skills` binary — it carries its own frozen copy of the skills, so once it is
older than yours, "update" writes the old set back. Always fetch from GitHub.

**npm** is a lagging mirror (publishing is manual). `npx arra-oracle-skills@latest` works;
never pin an exact `-alpha` version from git history — not every bump is published.

**zsh note:** `-s` needs each name as its own word, and zsh doesn't split `$VARS` — write
names literally or use `${=NAMES}`, or you'll silently get only the profile.

**22 agents:** Claude Code, Codex, Hermes Agent, OpenCode, Cursor, Gemini CLI, Amp,
Kilo Code, Roo Code, Goose, Antigravity, GitHub Copilot, OpenClaw, Droid, Windsurf, Cline,
Aider, Continue, Zed, Grok CLI, Rovo CLI, thClaws

</details>

## Start here

Pick a group rather than the whole shelf. Each block installs only its own skills.

<!-- groups:start -->

#### Session — Where am I, what just happened, hand it over

| skill | what it does |
|---|---|
| `dig` | Mine Claude Code sessions |
| `feel` | Capture how the system feels |
| `forward` | Hand off the current session to the next one |
| `recap` | Session orientation and awareness |
| `resonance` | Capture a resonance moment |
| `rrr` | Create a session retrospective with an AI… |
| `where-we-are` | Session awareness |

```bash
npx skills add Soul-Brews-Studio/arra-oracle-skills-cli -g -s dig -s feel -s forward -s recap -s resonance -s rrr -s where-we-are
```

#### Code — Read a codebase, trace a cause, clone for work

| skill | what it does |
|---|---|
| `evolution` | Learn a codebase by reading what CHANGED |
| `find-root-cause` | Trace the root cause of a problem |
| `incubate` | Clone or create repos for active development |
| `learn` | Explore a codebase with parallel Haiku… |
| `trace` | Find projects, code, and knowledge across… |

```bash
npx skills add Soul-Brews-Studio/arra-oracle-skills-cli -g -s evolution -s find-root-cause -s incubate -s learn -s trace
```

#### Thinking — Look again, from more than one angle

| skill | what it does |
|---|---|
| `bampenpien` | บำเพ็ญเพียร |
| `fearless` | Turn "I am afraid to do this" into a list of… |
| `oracle-prism` | Multi-perspective analysis |
| `philosophy` | Display Oracle philosophy |
| `trinity` | Retire something properly |

```bash
npx skills add Soul-Brews-Studio/arra-oracle-skills-cli -g -s bampenpien -s fearless -s oracle-prism -s philosophy -s trinity
```

#### Oracle — Birth, identity and memory of an oracle

| skill | what it does |
|---|---|
| `about-oracle` | What is Oracle |
| `awaken` | Guided Oracle birth and awakening ritual |
| `bud` | Create a new oracle via maw bud |
| `oracle-family-scan` | Oracle Family Registry |
| `psi` | Attach a code repo's ψ vault to a caretaker… |
| `round-table` | Convene a Round Table (โต๊ะกลม): 3–8 souls |
| `soul` | Bring an Oracle into the current repo |
| `who-are-you` | Know ourselves |

```bash
npx skills add Soul-Brews-Studio/arra-oracle-skills-cli -g -s about-oracle -s awaken -s bud -s oracle-family-scan -s psi -s round-table -s soul -s who-are-you
```

#### Toolkit — Manage the skills themselves

| skill | what it does |
|---|---|
| `arra-oracle` | Read any arra oracle skill straight from its… |
| `create-shortcut` | Create local skills as shortcuts |
| `go` | Manage Oracle skills |
| `oracle-cheatsheet` | Generate a copy-paste cheat sheet from the… |

```bash
npx skills add Soul-Brews-Studio/arra-oracle-skills-cli -g -s arra-oracle -s create-shortcut -s go -s oracle-cheatsheet
```

<!-- groups:end -->

## All skills

<!-- skills:start -->

📚 **29 skills**

| # | Skill | Group | Type | Description |
|---|-------|-------|------|-------------|
| 1 | **about-oracle** | oracle | skill + subagent | What is Oracle |
| 2 | **arra-oracle** | toolkit | skill | Read any arra oracle skill straight from its… |
| 3 | **awaken** | oracle | skill | Guided Oracle birth and awakening ritual |
| 4 | **bampenpien** | thinking | skill | บำเพ็ญเพียร |
| 5 | **bud** | oracle | skill | Create a new oracle via maw bud |
| 6 | **create-shortcut** | toolkit | skill | Create local skills as shortcuts |
| 7 | **dig** | session | skill | Mine Claude Code sessions |
| 8 | **evolution** | code | skill | Learn a codebase by reading what CHANGED |
| 9 | **fearless** | thinking | skill | Turn "I am afraid to do this" into a list of… |
| 10 | **feel** | session | skill | Capture how the system feels |
| 11 | **find-root-cause** | code | skill | Trace the root cause of a problem |
| 12 | **forward** | session | skill | Hand off the current session to the next one |
| 13 | **go** | toolkit | skill | Manage Oracle skills |
| 14 | **incubate** | code | skill | Clone or create repos for active development |
| 15 | **learn** | code | skill + subagent | Explore a codebase with parallel Haiku… |
| 16 | **oracle-cheatsheet** | toolkit | skill | Generate a copy-paste cheat sheet from the… |
| 17 | **oracle-family-scan** | oracle | skill + code | Oracle Family Registry |
| 18 | **oracle-prism** | thinking | skill | Multi-perspective analysis |
| 19 | **philosophy** | thinking | skill | Display Oracle philosophy |
| 20 | **psi** | oracle | skill | Attach a code repo's ψ vault to a caretaker… |
| 21 | **recap** | session | skill + code | Session orientation and awareness |
| 22 | **resonance** | session | skill | Capture a resonance moment |
| 23 | **round-table** | oracle | skill + code | Convene a Round Table (โต๊ะกลม): 3–8 souls |
| 24 | **rrr** | session | skill | Create a session retrospective with an AI… |
| 25 | **soul** | oracle | skill + code | Bring an Oracle into the current repo |
| 26 | **trace** | code | skill | Find projects, code, and knowledge across… |
| 27 | **trinity** | thinking | skill | Retire something properly |
| 28 | **where-we-are** | session | skill | Session awareness |
| 29 | **who-are-you** | oracle | skill | Know ourselves |

<!-- skills:end -->

## Profiles

Profiles are our CLI's idea, not `npx skills`'s — one flag for a whole set.

<!-- profiles:start -->

| Profile | Count | Skills |
|---------|-------|--------|
| **minimal** | 7 | `about-oracle`, `forward`, `go`, `recap`, `rrr`, `trace`, `who-are-you` |
| **standard** | 23 | `about-oracle`, `awaken`, `bampenpien`, `bud`, `create-shortcut`, `dig`, `feel`, `find-root-cause`, `forward`, `go`, `incubate`, `learn`, `oracle-cheatsheet`, `oracle-family-scan`, `oracle-prism`, `oracle-write-complete-book`, `psi`, `recap`, `resonance`, `rrr`, `trace`, `where-we-are`, `who-are-you` |
| **full** | 35 | all except `dream`, `fyi`, `watch` |
| **lab** | 38 | all |

Switch anytime: `/go standard`, `/go full`, `/go lab`

<!-- profiles:end -->

## CLI

```
init [options]                      # first-time setup: install the full profile globally
install [options]                   # install skills (default profile: full); alias: add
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

## No install at all — the static site

The shelf is also published as plain files on GitHub Pages, laid out as the MCP Skills
extension ([SEP-2640](https://modelcontextprotocol.io/seps/2640-skills-extension)) answers:

```
https://soul-brews-studio.github.io/arra-oracle-skills-cli
  .well-known/agent-skills/index.json   every skill, with a sha256 each
  api/skills/list.json                  per-file digests and sizes
  api/skills/get/<name>.json            one skill's entry
  skills/<name>/SKILL.md                the skill itself
  claude-ai/<name>.zip                  upload bundle for claude.ai
```

**Nothing runs on our side.** Pages answers GET; `POST` is refused, and CI asserts that, so
the site cannot be mistaken for a remote connector. An agent reads it with `curl` — the
`arra-oracle` skill is that walkthrough — and a local helper can bridge the same files
to a stdio MCP server, on the reader's machine, not ours.

Archives are plain `.tar`: a gzip's bytes belong to whichever zlib built them, so a
compressed archive's digest is verifiable but not reproducible — two builds of one commit
gave different `.tar.gz` digests around a byte-identical tar. Uncompressed costs ~353 KB
across the site and makes every published byte ours.

Every digest is reproducible from a clone (`bun run static:build`), and
`bun run static:check` verifies the built site against the SDK's own `skillEntry()`. The
acceptance run is `bun run static:live <url>`, against the deployed site, because only that
can see Pages' content types and its refusal of POST.

Two things the site is not: it is not the installer (nothing lands on disk), and it is not
necessarily the whole shelf — a leak sweep (`bun run static:leaks`) holds back any skill
whose files mention fleet-private infrastructure, so the index is the authority on what is
actually served.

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

`check` runs every gate CI runs, in CI's order, and names the ones that fail, ending in
`N/N gates pass`. It is the authority on which gates exist — this file deliberately does
not list them. A copy here would be a second owner of `scripts/check.ts`'s output, and it
already drifted once: it showed nine gates after a tenth was added, under two names the
script had stopped printing.

Three of those gates exist because something got through, and the reasons live nowhere
else:

- **the manifest gate** — `.claude-plugin/marketplace.json` is generated from `skills/`,
  and CI fails on drift, so it must be committed alongside the skill. It asserts the
  manifest matches *disk*, not that it is committed: on a clean CI checkout those are the
  same thing, but the "committed" wording fired locally on any manifest you had just
  legitimately regenerated — which is exactly the run where the other gates matter.
- **the profiles gate** — profile membership is declared in each skill's own `tier:`
  frontmatter and `src/profiles.generated.ts` is derived from it. Two independent lists
  once had to agree and nothing made them, so `about-oracle` was demoted out of `standard`
  while staying in `minimal`, and `install -p standard` silently dropped a skill that
  `-p minimal` ships. A tier is now a FLOOR, so the ladder cannot be false.
- **the shelf-clean gate** — four `__pycache__/*.pyc` files reached a published release
  through one `git add -A`. Everything under `skills/` is copied onto a user's disk
  verbatim, so anything stray there ships.

One more check runs only in CI: **`npx skills install (README path)`** installs this repo
the way the first line of this README tells a stranger to, in a throwaway HOME, and
asserts every shelf skill lands and reaches the lockfile. Run it yourself with
`bun run verify:npx`. It clones from GitHub, so it tests the pushed branch rather than
your working tree.

Everything targets the `alpha` branch (`gh pr create --base alpha`); see `CLAUDE.md` for why
`main` is dead.

## Writing a good skill

Three things carry most of the weight, all from
[Anthropic's authoring guide](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices):

1. **The `description` is the whole selection surface.** Only `name` and `description` are
   preloaded; the body is read after the skill is chosen. Say what it does *and when to use
   it*, in third person, with the words someone would actually type. We stopped prepending
   version tags to it for exactly this reason — provenance lives in its own frontmatter keys.
2. **Keep `SKILL.md` under 500 lines.** Longer material goes in `references/*.md`, one level
   deep, loaded only when needed. `compile` warns above 500.
3. **Match specificity to fragility.** Prose where several approaches work; an exact script
   where one wrong step is expensive.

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
