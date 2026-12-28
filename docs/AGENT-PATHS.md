# Where each agent actually reads its skills

Measured 2026-11-30 against `skills@1.6.x`, Codex CLI 0.172.0, Antigravity 2.3.1, and each agent's own
documentation. Re-measure before changing any row; `__tests__/agent-paths.test.ts`
pins the result so a silent edit fails CI.

## Why this file exists

The question behind it was whether `npx skills add` can replace our installer
outright. Answering it needed a number, not an opinion: *for how many of our 21
agents does `npx skills` write to the same directory we do?*

The answer, after the fixes this file records, is **16 of 21 agree, 3 differ where
ours is the right one, and 2 are agents `npx skills` has never heard of.** So the
installer is not a lane we can delete today — but the exercise also found **three**
destinations of our own that were wrong (zed, kilo, antigravity), which matters more.

## What the measurement was

```bash
# every directory `npx skills` creates, in a throwaway HOME
SB=$(mktemp -d); HOME=$SB npx -y skills@latest add <repo> -s recap -g --agent '*' -y
find "$SB" -maxdepth 6 -name recap
# 55 paths: 54 agent directories plus the real store at ~/.agents/skills

# its own registry, for the paths no agent on this machine would reveal
npm pack skills@latest && tar xzf skills-*.tgz
grep -A12 '	codex: {' package/dist/_chunks/remove.mjs
```

`npx skills` carries **78 agents**. We carry 21. Breadth is genuinely theirs.

## The comparison

| our agent | our global dir | `npx skills` | verdict |
|---|---|---|---|
| opencode | `~/.config/opencode/skills` | same | agree |
| claude-code | `$CLAUDE_CONFIG_DIR/skills` | same | agree |
| cursor | `~/.cursor/skills` | same | agree |
| roo | `~/.roo/skills` | same | agree |
| goose | `~/.config/goose/skills` | same | agree |
| gemini | `~/.gemini/skills` | same | agree |
| copilot | `~/.copilot/skills` | same | agree |
| droid | `~/.factory/skills` | same | agree |
| windsurf | `~/.codeium/windsurf/skills` | same | agree |
| continue | `~/.continue/skills` | same | agree |
| grok | `$GROK_HOME/skills` | same | agree |
| openclaw | `~/.openclaw/skills` | same (via a fallback chain) | agree |
| **zed** | ~~`~/.zed/skills`~~ → `~/.agents/skills` | `~/.agents/skills` | **we were wrong — fixed** |
| **kilo** | ~~`~/.kilocode/skills`~~ → `~/.kilo/skills` | `~/.kilo/skills` | **we were wrong — fixed** |
| codex | `~/.codex/skills` | `~/.agents/skills` | both work; ours is canonical |
| cline | `~/.cline/skills` | `~/.agents/skills` | ours matches Cline's docs |
| hermes | `~/.hermes/profiles/<p>/skills/oracle` | `~/.hermes/skills` | ours matches a real install |
| **antigravity** | ~~`~/.gemini/antigravity/skills`~~ → `~/.gemini/config/skills` | `~/.gemini/config/skills` | **we were wrong — fixed** |
| amp | `~/.agents/skills` | `~/.config/agents/skills` | both work; Amp reads both |
| aider | `~/.aider/skills` | — | absent from npx |
| thclaws | `~/.config/thclaws/skills` | — | absent from npx |

### Rovo CLI (added after the comparison)

[Atlassian's migration guide](https://community.atlassian.com/forums/discussion/3315222/introducing-rovo-cli-beta)
moves personal skills from `~/.rovodev/skills` to `~/.rovo/skills`. For project installs,
use the [shared `.agents/skills` directory](https://support.atlassian.com/rovo/docs/extend-rovo-dev-cli-with-agent-skills/).
Rovo is opt-in. Only the `rovo` executable on PATH counts for `--all-detected`.

### The two bugs it found

**Zed.** [Zed's docs](https://zed.dev/docs/ai/skills) state that skills load from
exactly two places — global `~/.agents/skills/` and the worktree's
`.agents/skills/` — and that a symlink is the only workaround for anywhere else.
There is no `~/.zed/skills`. Every `install -g -a zed` we ever ran created a
directory Zed does not open.

**Kilo.** [Kilo's docs](https://kilo.ai/docs/customize/skills) give
`~/.kilo/skills/<name>/SKILL.md` as the global path and add that the user-level
`~/.agents/skills` is also discovered. `~/.kilocode` is the settings dir and the
*project* prefix. The only source for a global `~/.kilocode/skills` was a
third-party gist.

Both are the failure shape from #506: the installer reports success, the files
exist, and the agent never reads them. Nothing errors, so nothing tells you.

### Where we are right, and why it is written down

**Codex** reads **both**. Its binary carries the labels `codex-home-skills` and
`user-agent-skills` side by side, and its own guidance says to "create
discoverable skills in `$CODEX_HOME/skills`, or `~/.codex/skills` when
`CODEX_HOME` is unset":

```bash
strings "$(dirname "$(readlink -f "$(command -v codex)")")"/../node_modules/@openai/\
codex-darwin-arm64/vendor/*/bin/codex | grep -E 'codex-home-skills|\.agents/skills'
```

`npx skills` picks only `.agents/skills`, which works, but is not where Codex
tells you to put a skill. Ours is the documented one.

**Cline** documents `.cline/skills/` and `~/.cline/skills/`, global winning on a
name clash. `npx skills` maps it to `.agents/skills`; that mapping is third-party,
not Cline's.

**Hermes** groups skills under category directories on a real install
(`skills/apple/apple-notes`) and keys them off the active profile, so the flat
`~/.hermes/skills` misses the category level. The profile half of that claim needed
correcting, though — see below.

**Hermes, corrected 2026-11-30.** The install this repo is developed against has
profiles `beta` (15 skill categories) and `ghosty-oracle` (55), **no `default`**, and a
populated SHARED store at `~/.hermes/skills` — 57 categories, same
`<category>/<skill>/` shape, `apple/DESCRIPTION.md` and the rest. With two profiles and
no `HERMES_ACTIVE_PROFILE`, our resolver answered `profiles/default/skills/oracle`, and
the code called that "a visible miss rather than a silent one". It is not visible: the
installer creates the directory, reports success, and Hermes never looks there.

The fallback is the shared store now (`~/.hermes/skills/oracle`). Both answers are a
choice made without the user naming a profile — but one names a directory a real install
has, and the other invents a profile. So npx's flat `~/.hermes/skills` was half right
all along: right about the root, missing the category.

### The two rows that were unresolved — settled 2026-11-30

Both rows carried an argument, not a measurement, and the file said so. They are
measured now, and one of them was another directory nothing reads.

**Antigravity — we were wrong, and detection was broken too.** Antigravity 2.3.1 is
installed on this machine (`/Applications/Antigravity.app`, `CFBundleShortVersionString
2.3.1`), and it ships its own documentation as builtin skills. Its
`migrate-workflows/SKILL.md` gives both destinations in a table:

| scope | path it names |
|---|---|
| Global | `~/.gemini/config/skills/<name>/SKILL.md` |
| Workspace | `<workspace>/.agents/skills/<name>/SKILL.md` (or `_agents/skills/`) |

`agy-customizations/docs/skills.md` says the same for the workspace root. On disk:

```
~/.gemini/config/skills/            exists, 2 skills already in it
~/.gemini/antigravity-cli/skills/   exists
~/.gemini/antigravity-acp/builtin/skills/   exists, read-only, 10+ shipped skills
~/.gemini/antigravity/skills/       DOES NOT EXIST  ← what we were writing
```

So npx was right and we were wrong twice: the global dir, and the project dir, which
we had as `.agent/skills` — singular, a spelling no Antigravity document uses. The
`detectInstalled` probe was wrong for the same reason: it tested `~/.gemini/antigravity`,
which does not exist, so `install -g` never auto-detected an installed Antigravity.
Fixed; `__tests__/agent-paths.test.ts` pins all three.

**Amp — ours is right, and so is npx's.** [Amp's own skills
docs](https://ampcode.com/docs/customize/skills) give the lookup order, and the first
three entries are all global:

1. `~/.config/agents/skills/`
2. `~/.agents/skills/`
3. `~/.config/amp/skills/`

Amp reads **both** the path we write and the path npx writes, so this was never a
disagreement — it was two correct answers. `amp.skills.disableGlobalAgentsSkills`
turns the first two off together, which is also what tells you they are one
convention rather than one of them being Amp's private dir. Amp is still not
installed on any machine checked here, so this is measured from the vendor's
documentation, not from a running agent — but the documentation is now unambiguous
and both candidate paths are in it.

### Two more of the same family: detection, not destination

Measuring Antigravity turned up one more, found by listing every agent's
`globalSkillsDir` and `detectInstalled()` against this machine:

```
gemini        no-dir      parent-yes  detected   ~/.gemini/skills
antigravity   DIR-EXISTS  parent-yes  detected   ~/.gemini/config/skills
```

**Gemini CLI is not installed here** — no `gemini` on PATH, no `oauth_creds.json`, no
`google_accounts.json`, no `tmp/`. It was reported as installed because
`detectInstalled` tested the bare `~/.gemini`, and `~/.gemini` is Google's **shared**
home: Antigravity creates `antigravity-acp/`, `antigravity-cli/` and `config/` inside
it. So a plain `install -g` wrote a skills directory *and* TOML command stubs for an
agent that is not on the box, and reported success.

**Windsurf, the same shape, a different cause.** `~/.codeium` is Codeium's directory,
shared by the Windsurf editor, the Codeium editor plugins and anything that writes an MCP
config. `~/.codeium/windsurf/` on this machine holds exactly one file —
`mcp_config.json`, 278 bytes, written 2026-10-17 11:58, the same minute as
`~/.gemini/settings.json` and `~/.copilot/mcp-config.json.rea.backup`, so one MCP
installer created all three — and Windsurf is not installed: no app bundle, no binary.
`windsurfInstalled()` now asks for the binary, the app bundle in either Applications
folder, or any entry in that directory that is not an MCP config. That last test is
deliberately about shape rather than a list of directory names Windsurf is supposed to
create: naming those would be the same guessing that produced the zed, kilo and
antigravity bugs.

By contrast `~/.copilot` passes on evidence: 19 process logs, the newest from 2026-11-28.
Copilot CLI really runs here, so that row is a true positive and was left alone.

The destination was never wrong — `~/.gemini/skills` is Gemini CLI's own path. Only the
question "is it here?" was, which is the same class of failure read from the other end:
not *writing to the wrong place*, but *writing at all*. `geminiCliInstalled()` now
probes the binary first, then files only the CLI itself writes; `settings.json` is
deliberately excluded, because the one on this machine is 278 bytes containing nothing
but `mcpServers` and was written by something else entirely.

## What this says about retiring the installer

Deleting our installer in favour of `npx skills` would, today, move or lose:

- **5 of 21 agents** — 3 to a different directory, 2 to nowhere at all. (It was 9
  when this file was written: fixing zed, kilo and antigravity removed three
  disagreements by making us right, and measuring amp removed a fourth by showing
  there was never one.)
- **Codex**, one of only two agents we install to by default, to a path its own
  documentation does not name.
- **Cline** to `~/.agents/skills`, a mapping that is npx's, not Cline's — Cline
  documents `~/.cline/skills`.
- **Hermes** to a flat `~/.hermes/skills`, which misses both the category
  directories and the active profile.
- **thclaws and aider** entirely.

The gap closed by more than half, and every step of the closing was us finding our
own mistake. That is the honest reading: the comparison's value has been in
auditing our own destinations, not in scoring npx.

`npx skills` is the better front door — it is the path CI exercises on every push,
it reaches 78 agents, and it owns the shared store and the lockfile. That is why
the README leads with it. But "better front door" is not "only door", and the
measurement is what says so. Re-run it when `skills` releases; the gap is the
thing to watch, not the breadth.
