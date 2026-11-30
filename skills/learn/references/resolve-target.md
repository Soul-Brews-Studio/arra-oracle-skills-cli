# Step 0 — resolve the target, and the isolation rules for every agent prompt

> Loaded on demand by `learn`. Clones via ghq, writes the `origin/` symlink and `.origins` entry, and — the part that matters most — resolves that symlink before handing any path to an agent. An agent given the ψ-nested path models the target as a variant of THIS repo: measured on one real run, 3 contaminated docs and 26 false claims from the nested path versus zero from the resolved one. Carries the verbatim isolation preamble and the absent-referent rule. Read it before spawning any agent.

## Step 0: Detect Input Type + Resolve Path

**CRITICAL: Capture ABSOLUTE paths first (before spawning any agents):**
```bash
date "+🕐 %H:%M %Z (%A %d %B %Y)" && ROOT="$(pwd)"
echo "Learning from: $ROOT"
```

**IMPORTANT FOR SUBAGENTS:**
When spawning Haiku agents, you MUST give them TWO literal paths:
1. **SOURCE_DIR** (where to READ code) — the **`readlink`-RESOLVED ghq path**.
   **Never the `origin/` symlink path.** See ⚠️ below — this is not cosmetic.
2. **DOCS_DIR** (where to WRITE docs) - the parent directory, NOT inside origin/

⚠️ **BUG 1 (writes)**: If you only give agents `origin/` path, they cd into it and write there → files end up in WRONG repo!

⚠️ **BUG 2 (reads — worse, and silent)**: The `origin/` path is *nested inside
this oracle repo* (`ROOT/ψ/learn/...`). An agent handed that path reads the
target as a subdirectory of us and describes it as a variant of our repo. Measured
on `mattpocock/skills` (2026-08-16): the arm given the nested path produced 3
contaminated docs / 26 false claims; the arm given the resolved ghq path produced
**zero**. Same target, same minute, same model. Resolve it:

```bash
SOURCE_DIR="$(readlink "$ROOT/ψ/learn/$OWNER/$REPO/origin")"   # → ghq path
```

**FIX**: Always give BOTH paths as LITERAL absolute values (no variables!):

Example: ROOT=/home/user/ghq/.../my-oracle, learning acme-corp/cool-library, TODAY=2026-02-04, TIME=1349:
```
READ from:  /home/user/ghq/github.com/acme-corp/cool-library/     ← resolved, NOT under ψ/
WRITE to:   .../ψ/learn/acme-corp/cool-library/2026-02-04/1349_[FILENAME].md
```

Tell each agent: "Read from [SOURCE_DIR]. Write to [DOCS_DIR]/[TIME]_[FILENAME].md"

### ⚠️ MANDATORY: Isolation preamble (prepend to EVERY agent prompt)

Agents spawned here inherit **this oracle repo's** `CLAUDE.md` as project
instructions. They will silently describe the *target* repo using *our*
vocabulary. Measured on `mattpocock/skills` (2026-08-16): 3 of 5 docs
contaminated, 26 false structural claims — including a doc that wrote
*"(not in mattpocock/skills; reference from oracle-skills-cli CLAUDE.md)"*
and then asserted the claim anyway. **Detection is not containment.** The
agent noticing the mismatch does not stop it shipping.

Prepend this verbatim to every agent prompt:

```
ISOLATION RULE — read before anything else.
You are running inside an unrelated repo whose CLAUDE.md is in your context.
Its conventions describe YOUR HOST, not the target you are analyzing.
Document ONLY what you can cite from a file under SOURCE_DIR.
Before writing any structural claim (build tooling, versioning scheme,
directory layout, curation/lifecycle model, CI gates), verify it with a
concrete check — `ls`, reading package.json, reading the config file.
If you cannot cite it, write "not present" — never substitute a mechanism
you know from elsewhere, and never describe the target as a variant of
another repo.
```

**Do not soften this to "be careful."** The failure mode is confident and
fluent; only a citation requirement catches it.

### ⚠️ Absent-referent rule (the biggest single cause)

A mandated section with no material in the target is what actually produces
contamination. `TESTING.md` was demanded for a repo with **zero tests**; the
agent correctly wrote "no test infrastructure" — then filled the rest of the
page with our CalVer, our `bun run compile`, our "public shelf". The two docs
whose topics were fully sourced from the target's README came back spotless.

So: **every agent must be told the section may legitimately be empty.**

```
If the target has little or nothing for your assigned topic, say so plainly
in one or two lines and STOP. A short accurate doc is correct output. Do NOT
pad, and do NOT reach for mechanisms from any other repo to fill the page.
```

### ⚠️ Never let SOURCE_DIR read as "inside us"

`origin` is a symlink living under our own `ψ/`, so the target's absolute
path is nested in ours. An agent given only that path modeled the target as
*"this origin version"* — an upstream variant of our repo — and inherited our
architecture wholesale. **Resolve the symlink and hand agents the real path:**

```bash
SOURCE_DIR="$(readlink "$ROOT/ψ/learn/$OWNER/$REPO/origin")"   # → the ghq path
```

State the target's identity explicitly too: *"You are analyzing the
independent repository `OWNER/REPO`, which has no relationship to the repo
you are running inside."*

### If URL (http* or owner/repo format)

**Clone, create docs dir, symlink origin, update manifest:**
```bash
# Replace [URL] with actual URL
URL="[URL]"
ROOT="$(pwd)"  # CRITICAL: Save current directory!
ghq get -u "$URL" && \
  GHQ_ROOT=$(ghq root) && \
  SLUG=$(echo "$URL" | sed -E 's|^[a-z+]+://||; s|^[^@]+@||; s|:|/|') && \
  HOST=$(cut -d/ -f1 <<< "$SLUG") && \
  OWNER=$(cut -d/ -f2 <<< "$SLUG") && \
  REPO=$(basename "$(cut -d/ -f3- <<< "$SLUG")" .git) && \
  mkdir -p "$ROOT/ψ/learn/$OWNER/$REPO" && \
  ln -sf "$GHQ_ROOT/$HOST/$OWNER/$REPO" "$ROOT/ψ/learn/$OWNER/$REPO/origin" && \
  echo "$HOST/$OWNER/$REPO" >> "$ROOT/ψ/learn/.origins" && \
  sort -u -o "$ROOT/ψ/learn/.origins" "$ROOT/ψ/learn/.origins" && \
  echo "✓ Ready: $ROOT/ψ/learn/$OWNER/$REPO/origin → source (host: $HOST)"
```

⚠️ **The host is not always `github.com`.** `ghq` clones under a host-named directory —
`github.com/owner/repo`, but `gist.github.com/owner/<hash>` for a gist, and whatever the
host is for GitLab, Codeberg or a private forge. Hardcoding `github.com` here produces a
symlink to a path that does not exist, and the failure is quiet: `ln -sf` happily creates a
dangling link, so the error only surfaces later as an empty read. Derive `HOST` from the URL.

The `SLUG` line normalises the four URL shapes ghq accepts before splitting, so one parser
covers them all — verified against each:

| input | host | owner | repo |
|---|---|---|---|
| `https://github.com/acme/cool-lib` | `github.com` | `acme` | `cool-lib` |
| `https://github.com/acme/cool-lib.git` | `github.com` | `acme` | `cool-lib` |
| `https://gist.github.com/nazt/abc123def` | `gist.github.com` | `nazt` | `abc123def` |
| `git@github.com:acme/cool-lib.git` | `github.com` | `acme` | `cool-lib` |

Do not reach for a lazy quantifier to strip `.git` (`([^/]+?)(\.git)?$`): BSD `sed -E`
rejects `+?` outright with `repetition-operator operand invalid`, so the whole line yields
an empty `REPO` on macOS. `basename "$x" .git` does the same job on both platforms.

**Verify:**
```bash
ls -la "$ROOT/ψ/learn/$OWNER/$REPO/"
```

> **Note**: Grep tool doesn't follow symlinks — which is precisely why agents get the
> **resolved** `SOURCE_DIR` (`readlink ... /origin`) rather than the symlink path. On the
> resolved ghq path, plain `rg "pattern" "$SOURCE_DIR"` works and no `-L` is needed.
> (Historical: an oracle hit this symlink friction, switched to the direct path for
> unrelated reasons, and accidentally produced the only uncontaminated run — see BUG 2.)

### Then resolve path:
```bash
# Find by name (searches origin symlinks)
find ψ/learn -name "origin" -type l | xargs -I{} dirname {} | grep -i "$INPUT" | head -1
```

