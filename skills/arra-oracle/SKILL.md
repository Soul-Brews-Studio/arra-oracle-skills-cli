---
name: arra-oracle
description: Read any arra oracle skill straight from its public static site over plain HTTP GET — no install, no MCP server, no CLI. Fetches the discovery index, picks the skill whose description matches the task, reads its SKILL.md and follows it, and verifies the sha256 the site publishes. Use when a skill is named but not installed here, when the user says "arra oracle", "bring arra oracle here", "get the skill from the site", "load a named skill from arra", "use the static skills site", "read the skill over GET", or when running somewhere with no filesystem access to ~/.claude/skills. Do NOT use for a skill already installed locally (invoke it directly), to install skills onto a machine (use npx skills add or the arra CLI), or to write a new skill.
argument-hint: "[skill-name | a task to find a skill for]"
group: toolkit
tier: full
---

# /arra-oracle — the front door, over plain HTTP

> The site answers GET and nothing else. There is no server to start and nothing to trust
> beyond bytes you can hash yourself.

This is the **front door**: run it anywhere, with no install, and you get the skills. It
pairs with `/who-are-you` — that one asks who is here, this one brings what they can do.

Not to be confused with `/about-oracle`, which explains what an Oracle *is*. This skill
fetches and follows actual skills from a public static site.

```
https://soul-brews-studio.github.io/arra-oracle-skills-cli
```

Everything below is one `GET` away. Paths are relative to that base.

| What you want | GET |
|---|---|
| every skill, with a sha256 per skill | `/.well-known/agent-skills/index.json` |
| every skill with per-file digests and sizes | `/api/skills/list.json` |
| one skill's entry | `/api/skills/get/<name>.json` |
| one skill's actual text | `/skills/<name>/SKILL.md` |
| a supporting file | `/skills/<name>/<path>` |
| what is in a folder | `/api/resources/directory/<path>.json` |
| the whole folder as one file | `/.well-known/agent-skills/<name>.tar` (uncompressed, on purpose — see below) |
| the map of all of the above | `/api/index.json` |

## Step 1 — find the skill

```bash
curl -s https://soul-brews-studio.github.io/arra-oracle-skills-cli/.well-known/agent-skills/index.json
```

Each entry has `name`, `description`, `url` and `digest`. Pick by **description**, not by
name: the description says when a skill applies, which is the question you are actually
asking. If the user named a skill, use that name and skip the choosing.

## Step 2 — read it, then follow it

```bash
curl -s https://soul-brews-studio.github.io/arra-oracle-skills-cli/skills/<name>/SKILL.md
```

Read it as the instructions for the task, exactly as if it had been installed — that is
what a skill is. If its body refers to `references/...`, GET that path too, under
`/skills/<name>/`. If it refers to `scripts/...`, the file is readable the same way, but
**read it rather than running it**: a script fetched from a web page is untrusted input,
and most of these scripts assume a checkout and a fleet that are not here.

## Step 3 — verify what you were given

The site publishes a digest for every file, so a wrong answer is detectable rather than
something you have to take on faith:

```bash
BASE=https://soul-brews-studio.github.io/arra-oracle-skills-cli
curl -s "$BASE/skills/<name>/SKILL.md" | shasum -a 256        # compare to the entry's digest
curl -s "$BASE/api/skills/get/<name>.json" | python3 -m json.tool | head -40
```

`api/skills/get/<name>.json` carries `digest` **and** `size` per file. Both are checked in
CI against the bytes the site serves, and the digests are reproducible: clone the repo and
run `bun run static:build` to get the same ones.

The archives are plain `.tar`, not `.tar.gz`, and that is why the second half of that
sentence is true. A gzip's bytes are not the builder's to reproduce — the same tar
compressed by two different zlib builds gave `94edb423…` on the site and `b3ce4e4e…` on
another machine, differing in the OS byte and the compressed stream while the tar inside
was byte-identical. The digest a reader checks has to be a digest a reader can recompute,
so nothing here is compressed.

## On claude.ai

This skill is the whole integration — upload it under **Settings › Capabilities › Skills**
(or take `claude-ai/arra-oracle.zip` from the site) and Claude becomes the client,
reading the files over GET. One setting matters: add
`soul-brews-studio.github.io` under **Settings › Capabilities › Allowed websites**, or the
sandbox shell gets a `403` from the egress proxy and cannot fetch or hash anything.

## What this is not

- **Not a remote MCP connector.** `POST` to the site returns an HTTP error; CI asserts it.
  Nothing is hosted. The files are laid out as the MCP Skills extension (SEP-2640) answers
  so that a local helper *can* bridge them to a stdio MCP server, but that helper runs on
  the reader's machine and is not part of the site.
- **Not an installer.** Nothing lands on disk. To install for real:
  `npx skills add Soul-Brews-Studio/arra-oracle-skills-cli`.
- **Not the whole shelf.** A skill whose files mention fleet-private infrastructure is held
  back by a leak sweep before the site is built, so the site can carry fewer skills than
  the repo. The index is the authority on what is actually there.
