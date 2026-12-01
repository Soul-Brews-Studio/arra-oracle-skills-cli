#!/usr/bin/env node
// Agent Skills over MCP (SEP-2640), read from the static site. Nothing is hosted: this
// process only issues GETs — to the Pages site by default, or to a local build folder.
//
//   node scripts/static-mcp.mjs [site URL or folder]
//
// WHY THIS EXISTS, given that the product is the static files.
//
// It was deliberately left out of PR #551: the scope note called it optional and lowest
// priority, and a GET-only site needs no server. Testing chatgpt.com on 2026-12-01
// reversed that. ChatGPT's own words, from Plugins > Add > Add custom MCP server with the
// Pages URL entered:
//
//   "The server couldn't complete MCP setup. Check that the endpoint supports MCP and
//    returns valid initialization and tool responses."
//
// ChatGPT requires a real `initialize` plus a tool list, which is POST JSON-RPC. GitHub
// Pages answers 405 to POST — by design, and the site's own gate asserts it. So on
// chatgpt.com there is no way to reach the files through a URL alone, and the alternatives
// were rejected: an uploaded plugin archive is not what Nat asked for, and anything we
// host breaks "nothing runs on our side".
//
// What is left is the connection mode ChatGPT offers beside Server URL: **Tunnel**. The
// MCP server runs on the READER's machine — this file — and reads the same public static
// files everyone else reads. Nothing moves to our infrastructure, and the site stays the
// single source of truth.
//
// claude.ai does not need this: it reads the static api/*.json over GET directly, which is
// why /arra-oracle works there with no process at all.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const SITE = process.argv[2] ?? process.env.ARRA_SKILLS_SITE
  ?? 'https://soul-brews-studio.github.io/arra-oracle-skills-cli/';
const remote = /^https?:\/\//.test(SITE);
const base = remote ? SITE.replace(/\/?$/, '/') : resolve(SITE);

async function get(path) {
  if (!remote) return new Uint8Array(await readFile(join(base, path)));
  const r = await fetch(new URL(path, base));
  if (!r.ok) throw new Error(`GET ${path} -> ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}
const text = async (p) => new TextDecoder().decode(await get(p));
const json = async (p) => JSON.parse(await text(p));

// The site already publishes every answer this server has to give: api/skills/list.json
// IS the skills/list result, and api/skills/get/<name>.json IS the skills/get result. So
// each handler is a fetch and a pass-through, and the two can never disagree — the site's
// gate checks those files against the SDK's own skillEntry().
const handlers = {
  initialize: () => ({
    protocolVersion: '2025-11-25',
    capabilities: { tools: {}, resources: {}, extensions: { 'io.modelcontextprotocol/skills': { directoryRead: true } } },
    serverInfo: { name: 'arra-oracle-skills-static', version: '1.0.0' },
    instructions: `Agent Skills read from the static site at ${SITE}. Find them with skills_index, read one with skills_read, then follow its SKILL.md.`,
  }),
  'skills/list': () => json('api/skills/list.json'),
  'skills/get': async ({ uri }) => {
    const name = String(uri ?? '').replace(/^skill:\/\//, '').split('/')[0];
    return json(`api/skills/get/${name}.json`);
  },
  'resources/directory/read': async ({ uri }) =>
    json(`api/resources/directory/${String(uri ?? '').replace(/^skill:\/\//, '')}.json`),
  'resources/read': async ({ uri }) => {
    const path = String(uri ?? '').replace(/^skill:\/\//, '');
    if (path.split('/').includes('..')) throw new Error('path leaves the site');
    return { contents: [{ uri, mimeType: path.endsWith('.md') ? 'text/markdown' : 'text/plain', text: await text(`skills/${path}`) }] };
  },
  // Tools, not only the skills extension: every client lists tools at startup, and Codex
  // CLI aborts on tools/list -> -32601 when a server has none. ChatGPT's setup check also
  // asks for "valid initialization and tool responses", so an empty list is not enough.
  'tools/list': () => ({
    tools: [
      {
        name: 'skills_index',
        title: 'List skills',
        description: 'List every skill on the static site with its description and files.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      },
      {
        name: 'skills_read',
        title: 'Read a skill file',
        description: 'Read one file of a skill, e.g. skill="rrr" path="references/manifest.md" (default SKILL.md). Follow SKILL.md like a loaded skill.',
        inputSchema: { type: 'object', properties: { skill: { type: 'string' }, path: { type: 'string' } }, required: ['skill'] },
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      },
    ],
  }),
  'tools/call': async ({ name, arguments: args = {} }) => {
    const out = (t) => ({ content: [{ type: 'text', text: t }] });
    if (name === 'skills_index') {
      const list = await json('api/skills/list.json');
      return out(list.skills.map((s) => {
        const n = s.frontmatter?.name ?? s.uri?.replace(/^skill:\/\//, '').split('/')[0];
        return `${n}: ${s.frontmatter?.description ?? ''}\n  files: ${(s.resources ?? []).map((r) => r.uri.replace(`skill://${n}/`, '')).join(', ')}`;
      }).join('\n\n'));
    }
    if (name === 'skills_read') {
      const path = args.path ?? 'SKILL.md';
      if (path.split('/').includes('..')) return { isError: true, content: [{ type: 'text', text: 'path leaves the site' }] };
      return out(await text(`skills/${args.skill}/${path}`));
    }
    return { isError: true, content: [{ type: 'text', text: `unknown tool ${name}` }] };
  },
  'resources/list': async () => {
    const list = await json('api/skills/list.json');
    return { resources: list.skills.flatMap((s) => s.resources ?? []) };
  },
  'notifications/initialized': () => null,
  ping: () => ({}),
};

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', async (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    const h = handlers[msg.method];
    if (!h) {
      if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } });
      continue;
    }
    try {
      const result = await h(msg.params ?? {});
      if (msg.id !== undefined && result !== null) send({ jsonrpc: '2.0', id: msg.id, result });
    } catch (e) {
      if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: e.message } });
    }
  }
});
function send(o) { process.stdout.write(JSON.stringify(o) + '\n'); }
process.stderr.write(`arra-oracle-skills static MCP — reading ${SITE}\n`);
