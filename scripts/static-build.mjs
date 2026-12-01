// Build the GET-only Agent Skills site (issue #550). Ported from the proven layout in
// nat-build-with-oracle/static-skills-mcp, with three changes this repo forces:
//
//  1. OUTPUT IS `site/`, NOT `docs/`. The reference starts with rmSync(out) and this repo's
//     docs/ holds hand-written material (AGENT-PATHS.md), so reusing the name would delete
//     a measurement nobody could regenerate. site/ is gitignored and built in CI.
//  2. The leak sweep (scripts/static-leaks.mjs) decides membership. A skill with a finding
//     is left out whole — never redacted — so no published digest can disagree with its file.
//  3. Only the public shelf is read. src/skills/ is the vault: hidden/secret/internal by
//     construction, and CLAUDE.md's invariant is that no external channel serves it.
//
//   node scripts/static-build.mjs [skills dir] [out dir]
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, statSync, cpSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

import { execFileSync } from 'node:child_process';
import { sweep } from './static-leaks.mjs';

const [src = 'skills', out = 'site'] = process.argv.slice(2);
const SITE_URL = 'https://soul-brews-studio.github.io/arra-oracle-skills-cli';
const sha = (b) => 'sha256:' + createHash('sha256').update(b).digest('hex');

// Membership comes from GIT, not from a filesystem walk.
//
// This is not tidiness. A walk publishes whatever happens to be on the builder's disk, and
// the digests in .well-known/agent-skills/index.json are computed FROM that set — so
// `skills/rrr/scripts/__pycache__/*.pyc`, git-ignored and compiled by whoever last ran the
// skill, went onto the site and into four published digests. The deterministic-rebuild
// check still passed, because both builds saw the same junk; a second machine would have
// produced a different index for identical commits. `git ls-files` makes the published set
// exactly the committed set, which is also the only set a reader can verify from a clone.
//
// The repo already has a gate for the tracked version of this bug ("no build junk tracked
// under skills/"), added after four .pyc files reached a release. Ignored junk reached
// further: into a digest that claims to describe the repo.
const tracked = (dir) => execFileSync('git', ['ls-files', '-z', '--', dir], { encoding: 'utf8' })
  .split('\0').filter(Boolean).sort();

/** Files of one skill, SKILL.md first (so a client streaming the tar meets the manifest
 *  before anything else), then the rest in code-unit order. Paths are skill-relative. */
const filesOf = (name) => {
  const rel = tracked(join(src, name)).map((f) => relative(join(src, name), f));
  if (!rel.includes('SKILL.md')) {
    // Reached while writing a NEW skill: git knows nothing about it yet, so there is
    // nothing to publish. `git add` is enough — ls-files reads the index, not HEAD.
    throw new Error(`${name}: no SKILL.md in git. The site publishes committed files only — run \`git add skills/${name}\` first.`);
  }
  return ['SKILL.md', ...rel.filter((f) => f !== 'SKILL.md')];
};
const front = (md) => Object.fromEntries(
  [...(md.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').matchAll(/^([\w-]+):\s*(.*)$/gm)].map((m) => [m[1], m[2].trim()]),
);

// ustar with fixed metadata (mode 0644/0755, uid/gid 0, mtime 0), SKILL.md first and the
// rest in code-unit order: the same inputs give the same bytes on any machine.
//
// NOT GZIPPED, and that is the whole point. The archives were `.tar.gz` and the digest
// published in the index was the digest of the GZIP, which is not ours to reproduce:
// measured 2026-12-01, the live site's awaken.tar.gz was 94edb423… and a rebuild from the
// same commit on another machine gave b3ce4e4e…. The tar inside was byte-identical
// (4074b6e1…, 40960 bytes both); only the wrapper differed — OS byte 0x03 vs 0x13, and a
// different compressed stream from a different zlib build. So README and the
// arra-oracle skill both promised digests a reader could reproduce with
// `bun run static:build`, and for the 12 archives that promise was false.
//
// The local determinism gate could never catch it: it builds twice on ONE machine, where
// the same zlib produces the same bytes. Plain tar costs ~353 KB across the site and makes
// every published byte ours, so the digest is both verifiable-as-fetched and
// reproducible-from-clone.
function tar(files) {
  const blocks = [];
  for (const [name, data, exec] of files) {
    const h = Buffer.alloc(512);
    const put = (s, off, len) => h.write(s, off, len, 'ascii');
    const oct = (n, len) => n.toString(8).padStart(len - 1, '0') + '\0';
    put(name, 0, 100); put(oct(exec ? 0o755 : 0o644, 8), 100, 8); put(oct(0, 8), 108, 8); put(oct(0, 8), 116, 8);
    put(oct(data.length, 12), 124, 12); put(oct(0, 12), 136, 12); put('        ', 148, 8); put('0', 156, 1);
    put('ustar\0', 257, 6); put('00', 263, 2);
    let sum = 0; for (const b of h) sum += b;
    put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

const excluded = sweep(src);
const names = readdirSync(src).sort().filter((n) => statSync(join(src, n)).isDirectory() && !excluded.has(n));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, '.well-known/agent-skills'), { recursive: true });
for (const n of names) for (const f of filesOf(n)) {
  const dest = join(out, 'skills', n, f);
  mkdirSync(join(dest, '..'), { recursive: true });
  cpSync(join(src, n, f), dest);
}

// files.json — the folder tree, so a GET-only client can list without a directory index.
const tree = {};
for (const n of names) for (const f of filesOf(n)) {
  const parts = [n, ...f.split('/')];
  for (let i = 0; i < parts.length; i++) {
    const dir = parts.slice(0, i).join('/');
    (tree[dir] ??= {})[parts[i]] = i === parts.length - 1 ? 'file' : 'directory';
  }
}
writeFileSync(join(out, 'files.json'), JSON.stringify(Object.fromEntries(
  Object.entries(tree).sort().map(([d, e]) => [d, Object.entries(e).sort().map(([name, kind]) => ({ name, kind }))]),
), null, 1));

const index = { $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json', skills: [] };
const rows = [];
for (const name of names) {
  const dir = join(src, name);
  const md = readFileSync(join(dir, 'SKILL.md'));
  const fm = front(md.toString());
  if (fm.name !== name) throw new Error(`${name}: frontmatter name is "${fm.name}"`);
  const files = filesOf(name).map((f) => join(dir, f));
  if (files.length === 1) {
    index.skills.push({ name, type: 'skill-md', description: fm.description, url: `../../skills/${name}/SKILL.md`, digest: sha(md) });
  } else {
    const archive = tar(files.map((f) => [relative(dir, f), readFileSync(f), (statSync(f).mode & 0o111) !== 0]));
    writeFileSync(join(out, '.well-known/agent-skills', `${name}.tar`), archive);
    index.skills.push({ name, type: 'archive', description: fm.description, url: `${name}.tar`, digest: sha(archive) });
  }
  rows.push({ name, description: fm.description, files: files.map((f) => relative(dir, f)) });
}
writeFileSync(join(out, '.well-known/agent-skills/index.json'), JSON.stringify(index, null, 1));
writeFileSync(join(out, '.nojekyll'), '');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
writeFileSync(join(out, 'llms.txt'),
  `# arra-oracle-skills-cli\n\n> Agent Skills served from static files. Discovery index: ${SITE_URL}/.well-known/agent-skills/index.json (sha256 digests). Each skill's files: ${SITE_URL}/skills/<name>/...\n\n## Skills\n\n`
  + rows.map((r) => `- [${r.name}](${SITE_URL}/skills/${r.name}/SKILL.md): ${r.description}`).join('\n') + '\n');
writeFileSync(join(out, 'index.html'),
  `<!doctype html><meta charset=utf-8><title>arra oracle skills — static Agent Skills</title>`
  + `<h1>arra oracle skills</h1><p>Agent Skills over MCP (SEP-2640) from static files — no backend. `
  + `<a href=.well-known/agent-skills/index.json>discovery index</a> · <a href=api/index.json>static API</a> · <a href=llms.txt>llms.txt</a> · <a href=files.json>files.json</a> · `
  + `<a href=https://github.com/Soul-Brews-Studio/arra-oracle-skills-cli>source</a><ul>`
  + rows.map((r) => `<li><a href=skills/${r.name}/SKILL.md>${r.name}</a>: ${esc(r.description)} (${r.files.length} files)`).join('') + '</ul>');

console.log(`${rows.length} skills, ${rows.reduce((n, r) => n + r.files.length, 0)} files -> ${out}/`);
if (excluded.size) {
  console.log(`excluded by the leak sweep: ${[...excluded.keys()].join(', ')}`);
  for (const [, hits] of excluded) for (const h of hits) console.log(`  ${h.file}:${h.line} ${h.pattern.id} (${h.pattern.why})`);
}

// Static API: every MCP answer that depends only on its URI, precomputed as JSON.
// GET <site>/api/... returns the same `result` object the stdio server sends; the gate
// asserts they are deep-equal, so the two can never drift into disagreeing.
const { skillEntry } = await import('@modelcontextprotocol/server/ext/skills');
const api = join(out, 'api');
const cache = { ttlMs: 300000, cacheScope: 'public' };
const put = (p, o) => { mkdirSync(join(api, p, '..'), { recursive: true }); writeFileSync(join(api, p), JSON.stringify(o, null, 1)); };
const entries = [];
for (const r of rows) {
  const e = await skillEntry(r.name, Object.fromEntries(r.files.map((f) => [f, readFileSync(join(src, r.name, f))])));
  entries.push(e);
  put(`skills/get/${r.name}.json`, { skill: e, ...cache, resultType: 'complete' });
}
put('skills/list.json', { skills: entries, ...cache, resultType: 'complete' });
const mime = (n) => n.endsWith('.md') ? 'text/markdown'
  : n.endsWith('.sh') ? 'application/x-sh'
  : n.endsWith('.ts') ? 'text/x-typescript'
  : n.endsWith('.py') ? 'text/x-python'
  : n.endsWith('.json') ? 'application/json'
  : n.endsWith('.yaml') || n.endsWith('.yml') ? 'application/yaml'
  : 'application/octet-stream';
for (const [dir, kids] of Object.entries(tree).sort()) {
  if (!dir) continue;                                   // the root lists skills, not a skill folder
  put(`resources/directory/${dir}.json`, {
    resources: Object.entries(kids).sort().map(([name, kind]) => kind === 'directory'
      ? { uri: `skill://${dir}/${name}`, name, mimeType: 'inode/directory' }
      : { uri: `skill://${dir}/${name}`, name, mimeType: mime(name), size: statSync(join(src, dir, name)).size }),
    ...cache, resultType: 'complete',
  });
}
put('index.json', {
  about: 'MCP Skills extension (SEP-2640) answers, precomputed. Each file is the JSON-RPC `result` for that request.',
  source: 'https://github.com/Soul-Brews-Studio/arra-oracle-skills-cli',
  methods: {
    'skills/list': 'api/skills/list.json',
    'skills/get': 'api/skills/get/{name}.json   (uri skill://{name}/SKILL.md)',
    'resources/read': 'skills/{path}   (uri skill://{path}; raw bytes, check digest + size from skills/get)',
    'resources/directory/read': 'api/resources/directory/{path}.json   (uri skill://{path})',
  },
  ...cache,
});
console.log(`static api: ${entries.length} skills/get, ${Object.keys(tree).filter(Boolean).length} directory reads -> ${out}/api/`);

// Static search index: api/search.json
//
// aiexpo.buildwithoracle.com/mcp — the fleet's precedent, probed 2026-12-01 — exposes
// `search` and `fetch`, with ids shaped `<lesson>/<lang>/<section>`. That pair is not a
// style choice: it is the contract OpenAI documents for a ChatGPT connector, which is why
// a tool set of skills_index/skills_read would be second-class there.
//
// Search needs no server either, as long as the ranking happens in the client. The build
// splits every skill into SECTIONS at markdown headings and publishes them with their
// text; the shim fetches this one file and ranks locally. One GET, no query endpoint, and
// the corpus is the same bytes everything else serves.
{
  const slug = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';
  const docs = [];
  for (const r of rows) {
    for (const f of r.files) {
      if (!f.endsWith('.md')) continue;                     // scripts are read, not searched
      const body = readFileSync(join(src, r.name, f), 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
      // Split on ## / ### headings; text before the first heading is the skill's opening.
      const parts = body.split(/\n(?=#{1,3} )/);
      for (const part of parts) {
        const head = part.match(/^#{1,3} (.+)$/m)?.[1]?.trim() ?? 'overview';
        const text = part.replace(/^#{1,3} .+$/m, '').trim();
        if (text.length < 40) continue;                     // a heading with no body is not a result
        docs.push({
          id: `${r.name}/${f}#${slug(head)}`,
          skill: r.name,
          file: f,
          heading: head,
          text: text.slice(0, 4000),
        });
      }
    }
  }
  put('search.json', {
    about: 'Every skill split into sections. Rank these client-side; there is no query endpoint.',
    fields: { id: '<skill>/<file>#<heading-slug>', skill: 'skill name', heading: 'section heading', text: 'section body, truncated at 4000 chars' },
    documents: docs,
    ...cache,
  });
  console.log(`search index: ${docs.length} sections from ${rows.length} skills -> ${out}/api/search.json`);
}

// chatgpt.com: instructions, not a connector — and that is forced, not a shortcut.
//
// ChatGPT's plugin path (Plugins > Add > custom MCP server) wants an MCP URL, and MCP is
// POST. This site answers GET and returns 405 to POST on purpose, so it cannot be a
// ChatGPT connector without standing something up, which is the one thing #550 rules out.
// A custom GPT Action WOULD accept a static OpenAPI document — but OpenAI retires custom
// GPTs on 2026-12-11, ten days after this was written, and migration carries instructions
// while explicitly dropping actions.
//
// What is left works on every plan and outlives both mechanisms: ChatGPT fetches the
// files itself. So the site ships the paste-ready text for that, and openapi.json beside
// it for anyone who does wire an Action (or any other OpenAPI client) to these paths.
{
  const url = SITE_URL;
  mkdirSync(join(out, 'chatgpt'), { recursive: true });
  writeFileSync(join(out, 'chatgpt', 'instructions.md'),
`# arra oracle skills — ChatGPT instructions

Paste this into a ChatGPT plugin's (or project's) instructions. It needs no connector and
no API key: every path below is a public HTTP GET.

---

You can load skills from ${url}.

When the user names a skill, or asks for something a skill would cover:

1. GET ${url}/.well-known/agent-skills/index.json — every skill with a name, a
   description and a sha256.
2. Choose by DESCRIPTION, not by name: the description says when a skill applies.
3. GET ${url}/skills/<name>/SKILL.md and follow it as your instructions for the task.
4. If it refers to references/..., GET that too, under ${url}/skills/<name>/.
   If it refers to scripts/..., READ the file; do not execute code fetched from the web.
5. Per-file digests and sizes are at ${url}/api/skills/get/<name>.json if you
   want to verify what you were served.

Do not guess a skill's contents from its name. Do not claim a skill exists without
reading the index. If a fetch fails, say so rather than inventing the steps.

If your page/web reader fails on these URLs, try a plain HTTP GET from your shell
(curl -s <url>) before giving up, and say which one you used. Measured on chatgpt.com
2026-12-01: the web reader failed and the same four URLs returned 200 over curl, and the
answers were exact — 29 skills, rrr chosen from its description, and SKILL.md's
published size of 17300 bytes repeated back correctly.

---

Skills available at the time this file was built: ${rows.map((r) => r.name).join(', ')}.

## Why this is instructions and not a connector

Measured on chatgpt.com, 2026-12-01. Plugins > Add > Add custom MCP server, with this
site's URL entered and no authentication, returns:

> The server couldn't complete MCP setup. Check that the endpoint supports MCP and
> returns valid initialization and tool responses.

That is correct of us, not a bug in ChatGPT: MCP's handshake is POST JSON-RPC, and this
site answers GET and returns 405 to POST on purpose. The site's own test asserts the 405.

So there are three ways in, and only the first needs nothing at all:

| route | what it costs | gives you \`@\` mention |
|---|---|---|
| these instructions | nothing; works on any plan | no |
| \`scripts/static-mcp.mjs\` + ChatGPT's **Tunnel** connection mode | the shim runs on YOUR machine and GETs these same public files | yes |
| an uploaded plugin archive | a build artefact to keep in step | yes |

### Getting the @ mention, step by step

Typing \`@arra-oracle\` in ChatGPT only offers your connected files until a PLUGIN of that
name exists. Without uploading an archive, the only way to create one is a custom MCP
server — and since this site cannot be that (see above), the server runs on your machine
and ChatGPT reaches it through a tunnel:

1. Create a tunnel at platform.openai.com/settings/organization/tunnels and copy the
   \`tunnel_...\` id. It needs Tunnels Read + Manage, and it must be associated with the
   ChatGPT workspace you will add it to.
2. Get \`tunnel-client\` from github.com/openai/tunnel-client/releases.
3. Point it at this repo's shim, which reads this very site over GET:

       export CONTROL_PLANE_API_KEY="sk-..."
       tunnel-client init --sample sample_mcp_stdio_local --profile arra-oracle \\
         --tunnel-id tunnel_... \\
         --mcp-command "node scripts/static-mcp.mjs"
       tunnel-client doctor --profile arra-oracle --explain
       tunnel-client run --profile arra-oracle

4. ChatGPT > Plugins > Add > Add custom MCP server > Connection: **Tunnel**, pick the
   tunnel, authentication None, tick the risk box, Create as a plugin.

The client has to stay running: discovery and tool calls fail the moment it stops. That
is the honest cost of an \`@\` mention here, and it is why the instructions route above
exists — it needs none of this.

Nothing is hosted by us in any of them. claude.ai needs none of this: it reads the
\`api/*.json\` files over GET directly, which is why the \`arra-oracle\` skill works there
with no process running.
`);

  // OpenAPI 3.1 over the same static paths. Operation ids and summaries are what an
  // Action router reads; summaries stay under OpenAI's 300-character cap.
  const openapi = {
    openapi: '3.1.0',
    info: {
      title: 'arra oracle skills (static)',
      version: '1.0.0',
      description: 'Agent Skills served as static files over GET. No authentication, no write methods.',
    },
    servers: [{ url }],
    paths: {
      '/.well-known/agent-skills/index.json': {
        get: {
          operationId: 'listSkillIndex',
          summary: 'Every skill with its name, description and sha256 digest. Call this first and choose by description.',
          responses: { 200: { description: 'Discovery index', content: { 'application/json': {} } } },
        },
      },
      '/api/skills/list.json': {
        get: {
          operationId: 'listSkillsWithFiles',
          summary: 'Every skill with per-file digests and sizes.',
          responses: { 200: { description: 'skills/list result', content: { 'application/json': {} } } },
        },
      },
      '/api/skills/get/{name}.json': {
        get: {
          operationId: 'getSkillEntry',
          summary: "One skill's entry: its files, each with a sha256 and a byte size.",
          parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'skills/get result', content: { 'application/json': {} } } },
        },
      },
      '/skills/{name}/SKILL.md': {
        get: {
          operationId: 'readSkill',
          summary: "A skill's own text. Read it and follow it as instructions for the task.",
          parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Markdown', content: { 'text/markdown': {} } } },
        },
      },
    },
  };
  writeFileSync(join(out, 'chatgpt', 'openapi.json'), JSON.stringify(openapi, null, 1));
  console.log(`chatgpt: instructions.md + openapi.json -> ${out}/chatgpt/`);
}

// claude.ai: Settings > Capabilities > Skills > Upload takes a zip with the skill folder at
// its root. Stored (no compression), fixed DOS timestamps, sorted — same bytes every build.
{
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const zip = (files) => {
    const parts = [], central = []; let off = 0;
    for (const [name, data] of files) {
      const n = Buffer.from(name), c = crc(data);
      const h = Buffer.alloc(30);
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
      h.writeUInt16LE(0, 10); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(c, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
      const ce = Buffer.alloc(46);
      ce.writeUInt32LE(0x02014b50, 0); ce.writeUInt16LE(20, 4); ce.writeUInt16LE(20, 6); ce.writeUInt16LE(0x0800, 8);
      ce.writeUInt16LE(0, 12); ce.writeUInt16LE(0x21, 14); ce.writeUInt32LE(c, 16); ce.writeUInt32LE(data.length, 20); ce.writeUInt32LE(data.length, 24); ce.writeUInt16LE(n.length, 28); ce.writeUInt32LE(off, 42);
      parts.push(h, n, data); central.push(ce, n); off += 30 + n.length + data.length;
    }
    const cd = Buffer.concat(central), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
    return Buffer.concat([...parts, cd, end]);
  };
  mkdirSync(join(out, 'claude-ai'), { recursive: true });
  for (const r of rows) writeFileSync(join(out, 'claude-ai', `${r.name}.zip`), zip(r.files.map((f) => [`${r.name}/${f}`, readFileSync(join(src, r.name, f))])));
  console.log(`claude.ai upload zips: ${rows.length} under ${out}/claude-ai/`);

  // chatgpt.com: a SKILLS-ONLY plugin archive — the true counterpart of the claude.ai zip.
  //
  // Every other route into ChatGPT is measured shut: a custom MCP server needs POST and
  // Pages answers 405 ("The server couldn't complete MCP setup"), and the Custom GPT
  // Action editor reports "GPT creation and editing are currently unavailable" with custom
  // GPTs retiring 2026-12-11. What remains open is Plugins > Add > Upload plugin archive,
  // and a plugin whose contents are SKILLS carries no server at all: the docs say to omit
  // review and mcpServers entirely when a plugin contains only skills.
  //
  // So this archive is the same trick as claude.ai's: ship the instructions, let the host
  // fetch the public files itself. The skill inside is arra-oracle, whose whole body is
  // "GET the index, choose by description, read the SKILL.md, verify the sha256".
  const bootstrap = rows.find((r) => r.name === 'arra-oracle');
  if (bootstrap) {
    const manifest = {
      $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
      name: 'arra-oracle',
      version: '1.0.0',
      description: 'Read any arra oracle skill from its public static site over plain HTTP GET. No server, no API key.',
      extensions: {
        'com.openai': {
          interface: {
            displayName: 'Arra Oracle',                       // <= 30 chars
            shortDescription: 'Skills over plain HTTP GET',    // <= 30 chars
            longDescription:
              'Loads arra oracle skills straight from a public static site. Fetches the discovery index, '
              + 'picks the skill whose description fits the task, reads its SKILL.md and follows it, and can verify '
              + 'the sha256 the site publishes for every file. Connects to no service of its own and stores nothing: '
              + `every path is a plain GET under ${SITE_URL}.`,
            developerName: 'Soul Brews Studio',
            category: 'Developer Tools',
          },
        },
      },
    };
    const files = [['plugin.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n')]];
    for (const f of bootstrap.files) files.push([`skills/arra-oracle/${f}`, readFileSync(join(src, 'arra-oracle', f))]);
    mkdirSync(join(out, 'chatgpt'), { recursive: true });
    writeFileSync(join(out, 'chatgpt', 'arra-oracle-plugin.zip'), zip(files));
    console.log(`chatgpt plugin archive: ${files.length} entries -> ${out}/chatgpt/arra-oracle-plugin.zip`);
  }
}
