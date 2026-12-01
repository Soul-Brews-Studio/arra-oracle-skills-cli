# static skills everywhere — spec

Publishing this repo's 30 shelf skills as static files on GitHub Pages, and reaching every
agent host from them — claude.ai, chatgpt.com, Codex, Claude Code — with nothing running on
our side.

## Why it exists

Measured on m5, 2026-12-01, against the live site unless noted:

| fact | value |
|---|---|
| shelf skills | 30 |
| served by the site | 29 (`dig` held back by the leak sweep) |
| files served | 92, 591,691 bytes |
| search sections | 853 |
| `POST` to Pages (`/`, `/mcp`, `/api/index.json`, `/.well-known/…`) | **405**, every one |
| `GET` to the same paths | **200** |
| npm `latest` | `26.5.16` — six months behind `26.11.30-alpha.2058` |

**MCP's handshake is POST, and a static object host has no execution, so Pages can never be
an MCP connector.** ChatGPT says so verbatim — *"The server couldn't complete MCP setup"* —
and claude.ai said the same in its own words. That is not a gap to close with a backend;
it is the boundary the whole design sits behind, and the reason every host is reached by
*instructions that fetch*, never by a connector.

## Non-goals

- **Not a server.** No Worker, no Pages Function, no tunnel, no hosted shim — even with
  `wrangler` logged in. A Worker was drafted on 2026-12-01 and deleted undeployed.
- **Not an installer.** `npx skills add` and the arra CLI own putting files on disk.
- **Not the whole shelf.** The leak sweep decides membership; the index is the authority.

## Decisions

**Archives are plain `.tar`, not `.tar.gz`** — a gzip's bytes belong to whichever zlib
built them. Live `94edb423…` vs a rebuild's `b3ce4e4e…` around a byte-identical tar.
Consequence: the site is 353 KB larger, and that is the price of a digest a reader can
recompute.

**Membership comes from `git ls-files`, never a filesystem walk** — a walk published four
git-ignored `.pyc` files and hashed them into the index.
Consequence: a brand-new skill fails the build until `git add`. That error is correct.

**Each host gets instructions, not a connector** — claude.ai takes an uploaded skill,
ChatGPT takes an uploaded skills-only plugin archive, Codex takes the local stdio shim.
Consequence: three artifacts to keep in step, all generated from the same `skills/`.

**`search` + `fetch` are the tool names** — it is OpenAI's documented connector contract
and what `aiexpo.buildwithoracle.com/mcp` already exposes (probed: POST initialize → 200,
`serverInfo: aiexpo-lessons`).

**Ranking happens in the client** over `api/search.json`, because a static host cannot
answer a query it never saw.

## Constraints

- **Pages runs Jekyll without `.nojekyll`**, turning `SKILL.md` into HTML and 404-ing every
  index URL. The live gate asserts `content-type: text/markdown`.
- **Both web clients block the fetch before the shell does.** claude.ai needed the domain
  in Allowed websites (403 from its egress proxy); ChatGPT returned
  `ERR_BLOCKED_BY_CLIENT` from its web reader and succeeded immediately over curl.
- **Custom GPTs retire 2026-12-11** and `chatgpt.com/gpts/editor` already reports
  *"GPT creation and editing are currently unavailable"*, so the Action route is closed.
- **OpenAI caps** plugin `displayName` and `shortDescription` at 30 characters, and Action
  endpoint summaries at 300.
- **A backtick in prose inside `scripts/static-build.mjs`** closes its template literal:
  `SyntaxError: missing ) after argument list`. Cost two builds.

## Deferred: a stateless hop for the `@` mention

A hosted MCP endpoint in front of the same files — the aiexpo pattern — is the only way to
an `@` mention *without* an upload. It proxies only already-public bytes, so abuse costs
CPU and quota rather than disclosure, and Cloudflare's free tier fails closed at 100k
req/day. **Unverified assumption to test before committing**: whether the uploaded plugin
archive, which already works, leaves any need for it at all.

---
DNA lenses: quick mode — evidence measured first-hand in session, not re-derived · 2026-12-01
