// Gate for the static Agent Skills site (issue #550). It checks the FILES, never a server:
// the deliverable is what GitHub Pages serves over GET, so every assertion here is one a
// stranger with curl and sha256sum could repeat. The MCP SDK appears only as a library, to
// recompute what the build claims.
//
//   node scripts/static-test.mjs [site dir] [skills dir]      local pre-check
//   node scripts/static-test.mjs <https://…pages URL>         acceptance run, GET only
//
// Nat, 2026-12-01: the acceptance test runs against the LIVE Pages URL; the local run is
// only a pre-check. The local one cannot see Pages' content types, its redirects, or that
// POST is refused — and those are properties of the product, since the product is a site.
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { sweep } from './static-leaks.mjs';

const site = process.argv[2] ?? 'site';
const src = process.argv[3] ?? 'skills';
const live = /^https?:\/\//.test(site);
const base = live ? site.replace(/\/?$/, '/') : site;
const sha = (b) => 'sha256:' + createHash('sha256').update(b).digest('hex');
const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Same source of truth as the build: the COMMITTED files, never a filesystem walk. A gate
// that walked the disk would compare the site against the builder's junk and pass on a
// machine whose junk matches — which is exactly how four git-ignored .pyc files got as far
// as being hashed into the discovery index before this check existed.
const trackedOf = (name) => {
  const rel = execFileSync('git', ['ls-files', '-z', '--', join(src, name)], { encoding: 'utf8' })
    .split('\0').filter(Boolean).map((f) => relative(join(src, name), f)).sort(byCodeUnit);
  return ['SKILL.md', ...rel.filter((f) => f !== 'SKILL.md')];
};

let gets = 0;
async function GET(path) {
  if (!live) return readFileSync(join(base, path));
  const r = await fetch(new URL(path, base));
  if (!r.ok) throw new Error(`GET ${path} -> ${r.status}`);
  gets++;
  return Buffer.from(await r.arrayBuffer());
}
const J = async (p) => JSON.parse((await GET(p)).toString('utf8'));
let checks = 0;
const ok = (s) => { checks++; console.log('  PASS', s); };

console.log(live ? `acceptance run against ${base} (GET only)` : `local pre-check of ${site}/`);
const { skillEntry } = await import('@modelcontextprotocol/server/ext/skills');

// ── 1. membership: the leak sweep decides it, and the site must obey ───────────────
const excluded = sweep(src);
const onDisk = readdirSync(src).sort().filter((n) => statSync(join(src, n)).isDirectory());
const tree = await J('files.json');
const served = tree[''].filter((e) => e.kind === 'directory').map((e) => e.name).sort();
assert.deepEqual(served, onDisk.filter((n) => !excluded.has(n)), 'served skills != shelf minus excluded');
for (const name of excluded.keys()) assert.ok(!served.includes(name), `${name} failed the leak sweep but is on the site`);
ok(`membership: ${served.length} of ${onDisk.length} shelf skills served, ${excluded.size} held back by the leak sweep${excluded.size ? ` (${[...excluded.keys()].join(', ')})` : ''}`);

// Locally, also check the DIRECTORY, not only what files.json advertises. Over GET a site
// cannot be enumerated, so a live run can only verify what the index points at — an extra
// unlisted file would be invisible to it (and to every client, but it would still be
// published). The deploy is gated on this local run, so this is where that is caught.
if (!live) {
  const dirs = readdirSync(join(site, 'skills')).sort();
  assert.deepEqual(dirs, served, 'site/skills holds directories files.json does not list');
  let stray = 0;
  for (const name of served) {
    const want = new Set(trackedOf(name));
    const walkSite = (d) => readdirSync(d, { withFileTypes: true }).sort((a, b) => byCodeUnit(a.name, b.name))
      .flatMap((e) => e.isDirectory() ? walkSite(join(d, e.name)) : [join(d, e.name)]);
    for (const f of walkSite(join(site, 'skills', name))) {
      const rel = relative(join(site, 'skills', name), f);
      if (!want.has(rel)) { console.log('    STRAY', `${name}/${rel}`); stray++; }
    }
  }
  assert.equal(stray, 0, `${stray} published files are not committed to the shelf`);
  ok(`no strays: every published file under site/skills is a committed shelf file`);
}

// ── 2. files.json is the real tree, and the served bytes are the shelf's bytes ─────
const expectTree = {};
for (const name of served) for (const f of trackedOf(name)) {
  const parts = [name, ...f.split('/')];
  for (let i = 0; i < parts.length; i++) {
    const d = parts.slice(0, i).join('/');
    (expectTree[d] ??= {})[parts[i]] = i === parts.length - 1 ? 'file' : 'directory';
  }
}
for (const [dir, kids] of Object.entries(tree)) {
  if (!dir) continue;
  const real = Object.entries(expectTree[dir] ?? {}).sort(([a], [b]) => byCodeUnit(a, b)).map(([name, kind]) => ({ name, kind }));
  assert.deepEqual(kids, real, `files.json disagrees with the committed shelf at ${JSON.stringify(dir)}`);
  // The reverse direction: a committed file missing from files.json would be unlistable.
  assert.ok(real.length > 0, `${dir}: nothing committed, yet the site lists it`);
}
assert.deepEqual(Object.keys(tree).sort(), ['', ...Object.keys(expectTree).filter(Boolean)].sort(), 'files.json and the committed shelf disagree on which directories exist');
ok(`files.json: ${Object.keys(tree).length - 1} skill directories match the shelf exactly`);

let nraw = 0;
for (const name of served) for (const f of trackedOf(name)) {
  assert.equal(sha(await GET(`skills/${name}/${f}`)), sha(readFileSync(join(src, name, f))), `${name}/${f}`);
  nraw++;
}
ok(`raw files: ${nraw} files served byte-identical to skills/`);

// ── 3. frontmatter name == folder name (the SEP requires it) ───────────────────────
for (const name of served) {
  const fm = (await GET(`skills/${name}/SKILL.md`)).toString('utf8').match(/^name:\s*(.+)$/m)?.[1].trim();
  assert.equal(fm, name, `${name}: frontmatter name is ${JSON.stringify(fm)}`);
}
ok(`frontmatter: all ${served.length} skills declare the name of their own folder`);

// ── 4. discovery index: schema, coverage, every digest, archive shape ──────────────
const index = await J('.well-known/agent-skills/index.json');
assert.equal(index.$schema, 'https://schemas.agentskills.io/discovery/0.2.0/schema.json');
assert.deepEqual(index.skills.map((s) => s.name).sort(), served);
for (const s of index.skills) {
  // `url` is relative to the index's own directory, which is how a client resolves it.
  const path = new URL(s.url, 'http://x/.well-known/agent-skills/').pathname.slice(1);
  const b = await GET(path);
  assert.equal(sha(b), s.digest, `${s.name}: digest does not match ${s.url}`);
  assert.ok(s.description?.length > 0, `${s.name}: empty description in the index`);
  if (s.type === 'archive') {
    // SKILL.md first is deliberate: a client streaming the tar meets the manifest before
    // anything else. It is not automatic — `rrr` has a tracked HOSTS.md, which sorts ahead
    // of SKILL.md in code-unit order and was first until the build was made to hoist it.
    assert.ok(b.subarray(0, 100).toString().startsWith('SKILL.md'), `${s.name}: SKILL.md must be first at the archive root`);
    assert.ok(s.url.endsWith('.tar'), `${s.name}: archives must be plain tar — a gzip digest is not reproducible off this machine`);
    // ustar magic at offset 257 proves it is a real tar header, not a compressed blob.
    assert.equal(b.subarray(257, 262).toString(), 'ustar', `${s.name}: no ustar magic`);
  }
}
const arch = index.skills.filter((s) => s.type === 'archive').length;
ok(`discovery index: ${index.skills.length} skills (${arch} archives, ${index.skills.length - arch} skill-md), every sha256 verified against the served bytes`);

// ── 5. api/skills/get/<name>.json equals a fresh skillEntry() over the shelf ───────
// The load-bearing check. These precomputed answers are what a GET-only client consumes
// INSTEAD of talking to a server, so they must be what the SDK itself would produce.
const fresh = [];
for (const name of served) {
  const files = trackedOf(name);
  const entry = await skillEntry(name, Object.fromEntries(files.map((f) => [f, readFileSync(join(src, name, f))])));
  fresh.push(entry);
  const got = await J(`api/skills/get/${name}.json`);
  assert.deepEqual(got.skill, entry, `api/skills/get/${name}.json is not what skillEntry() computes`);
  assert.equal(got.resultType, 'complete');
  assert.equal(got.ttlMs, 300000);
  assert.equal(got.cacheScope, 'public');
  assert.equal(entry.uri, `skill://${name}/SKILL.md`);
}
ok(`api/skills/get: ${served.length} answers deep-equal the SDK's own skillEntry(), with cache hints`);

const list = await J('api/skills/list.json');
assert.deepEqual(list.skills, fresh, 'api/skills/list.json is not the concatenation of the entries');
assert.equal(list.resultType, 'complete');
ok(`api/skills/list.json: ${list.skills.length} entries, identical to the per-skill answers`);

// ── 6. every digest and size the API publishes, against the bytes a client GETs ────
let nres = 0, bytes = 0;
for (const entry of fresh) for (const r of entry.resources) {
  const rel = r.uri.replace('skill://', '');
  const b = await GET(`skills/${rel}`);
  assert.equal(sha(b), r.digest, `${r.uri}: digest`);
  assert.equal(b.length, r.size, `${r.uri}: size`);
  nres++; bytes += b.length;
}
ok(`resources: ${nres} files, ${bytes} bytes — every published digest AND size matches what a client receives`);

// ── 7. directory reads match the shelf, including mimeType and size ───────────────
let ndir = 0;
for (const [dir, kids] of Object.entries(tree)) {
  if (!dir) continue;
  const got = await J(`api/resources/directory/${dir}.json`);
  assert.deepEqual(got.resources.map((r) => r.name), kids.map((k) => k.name), dir);
  for (const r of got.resources) {
    const kind = kids.find((k) => k.name === r.name).kind;
    if (kind === 'directory') assert.equal(r.mimeType, 'inode/directory', `${dir}/${r.name}`);
    else assert.equal(r.size, statSync(join(src, dir, r.name)).size, `${dir}/${r.name}: size`);
    assert.equal(r.uri, `skill://${dir}/${r.name}`);
  }
  ndir++;
}
ok(`api/resources/directory: ${ndir} answers match the shelf (names, kinds, sizes, uris)`);

// ── 8. claude.ai upload zips ───────────────────────────────────────────────────────
for (const name of served) {
  const z = await GET(`claude-ai/${name}.zip`);
  assert.equal(z.readUInt32LE(0), 0x04034b50, `${name}.zip: not a zip`);
  assert.ok(z.includes(Buffer.from(`${name}/SKILL.md`)), `${name}.zip: SKILL.md not at the folder root`);
}
ok(`claude-ai: ${served.length} upload zips, each with <skill>/SKILL.md at its root`);

// ── 8b. the chatgpt layer: instructions that name every served skill, and an
//        OpenAPI document whose server and paths actually resolve on this site ────────
const instr = (await GET('chatgpt/instructions.md')).toString('utf8');
for (const name of served) assert.ok(instr.includes(name), `chatgpt/instructions.md omits ${name}`);
assert.ok(instr.includes('/.well-known/agent-skills/index.json'), 'instructions do not point at the index');
const oas = await J('chatgpt/openapi.json');
assert.equal(oas.openapi, '3.1.0');
assert.ok(oas.servers?.[0]?.url, 'openapi has no server');
for (const [route, item] of Object.entries(oas.paths)) {
  assert.ok(item.get?.operationId, `${route}: no operationId — an Action router needs one`);
  // OpenAI caps endpoint summaries at 300 characters; over that the Action is rejected.
  assert.ok(item.get.summary.length <= 300, `${route}: summary ${item.get.summary.length} > 300`);
  // Every documented path must be a path this site really serves. A template stands in
  // for a real skill so the check is of the route, not of one name.
  const probe = route.replace('{name}', served[0]);
  await GET(probe.replace(/^\//, ''));
}
assert.ok(!Object.values(oas.paths).some((i) => Object.keys(i).some((m) => m !== 'get')),
  'openapi declares a non-GET method; this site answers GET only');
ok(`chatgpt: instructions name all ${served.length} skills; openapi 3.1 with ${Object.keys(oas.paths).length} GET operations, every path fetched`);

// ── 9. llms.txt, and .nojekyll — without which Pages renders SKILL.md to HTML ──────
const llms = (await GET('llms.txt')).toString('utf8');
for (const name of served) assert.ok(llms.includes(`/skills/${name}/SKILL.md`), `llms.txt omits ${name}`);
if (live) {
  // Proof the Jekyll trap is actually avoided on the deployed site: ask for a SKILL.md and
  // require markdown back. .nojekyll is the fix, but only the live response proves it worked.
  const r = await fetch(new URL(`skills/${served[0]}/SKILL.md`, base));
  const ct = r.headers.get('content-type') ?? '';
  assert.ok(/text\/(markdown|plain)/.test(ct), `SKILL.md came back as ${ct}: Jekyll is rendering it`);
  ok(`live: SKILL.md is served as ${ct.split(';')[0]}, so .nojekyll took effect`);
} else {
  assert.ok(existsSync(join(site, '.nojekyll')), '.nojekyll missing: Pages would turn SKILL.md into HTML');
  ok('.nojekyll present; llms.txt links every served skill');
}

// ── 10. the site is GET-only, by design ───────────────────────────────────────────
if (live) {
  // Nothing runs on our side: there is no endpoint to POST to. A client that tries must be
  // refused rather than silently served the file, or someone will mistake this for a
  // remote MCP connector and build against a transport that does not exist.
  const r = await fetch(new URL('api/skills/list.json', base), { method: 'POST', body: '{}' });
  assert.ok(r.status >= 400, `POST returned ${r.status}; the site must refuse it`);
  ok(`live: POST -> ${r.status}, so the site cannot be mistaken for a remote connector`);
}

// ── 10b. the MCP shim answers what ChatGPT's setup check demands ──────────────────
// ChatGPT refuses a plugin whose endpoint cannot "complete MCP setup" — measured
// 2026-12-01, that is exactly what the Pages URL gets, because MCP is POST and Pages
// answers 405. The shim is the supported route (run locally, exposed by ChatGPT's Tunnel
// mode), so initialize and a non-empty tools list are load-bearing, not decoration.
// Driven against the LOCAL build so the gate needs no network.
if (!live) {
  const { spawn } = await import('node:child_process');
  const proc = spawn('node', ['scripts/static-mcp.mjs', site], { stdio: ['pipe', 'pipe', 'pipe'] });
  try {
    let b = '', n = 0; const waiting = new Map();
    proc.stdout.on('data', (c) => { b += c; let i; while ((i = b.indexOf('\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); waiting.get(m.id)?.(m); } });
    const rpc = (method, params = {}) => new Promise((r) => { waiting.set(++n, r); proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });

    const init = (await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'gate', version: '1' } })).result;
    assert.ok(init?.serverInfo?.name, 'initialize returned no serverInfo');
    assert.ok(init.capabilities?.extensions?.['io.modelcontextprotocol/skills'], 'skills extension not advertised');

    const tools = (await rpc('tools/list')).result.tools;
    assert.ok(tools.length > 0, 'empty tools list — ChatGPT rejects setup, and Codex aborts on -32601');
    assert.ok(tools.every((t) => t.annotations?.readOnlyHint), 'a tool is not marked read-only');

    const sl = (await rpc('skills/list')).result;
    assert.equal(sl.skills.length, served.length, 'shim lists a different number of skills than the site serves');

    const one = (await rpc('skills/get', { uri: `skill://${served[0]}/SKILL.md` })).result;
    assert.deepEqual(one, await J(`api/skills/get/${served[0]}.json`), 'shim and static api disagree on skills/get');

    const read = (await rpc('tools/call', { name: 'skills_read', arguments: { skill: served[0] } })).result;
    assert.match(read.content[0].text, /^---/, 'skills_read did not return the SKILL.md');

    const esc = (await rpc('tools/call', { name: 'skills_read', arguments: { skill: 'x', path: '../../files.json' } })).result;
    assert.equal(esc.isError, true, 'skills_read must refuse ..');

    const unknown = await rpc('nope/method');
    assert.equal(unknown.error.code, -32601, 'unknown method must be -32601');
    ok(`mcp shim: initialize + ${tools.length} read-only tools, ${sl.skills.length} skills, skills/get identical to the static api, refuses ..`);
  } finally { proc.kill(); }
}

// ── 11. deterministic rebuild (local only; a URL cannot be rebuilt) ───────────────
// The index publishes digests of archives and zips. If a rebuild produced different bytes,
// those digests would be true only of whichever build happened to deploy, and a client
// verifying a later rebuild would report corruption that is not there.
if (!live) {
  // A filesystem walk IS right here: the two things compared are both build outputs, so
  // "every file present" is the question, not "every file committed".
  const walkOut = (d) => readdirSync(d).sort().flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walkOut(p) : [p];
  });
  const tmp = mkdtempSync(join(tmpdir(), 'arra-static-'));
  try {
    execFileSync('node', ['scripts/static-build.mjs', src, tmp], { stdio: 'pipe' });
    const a = walkOut(site).map((f) => relative(site, f)).sort();
    const b = walkOut(tmp).map((f) => relative(tmp, f)).sort();
    assert.deepEqual(b, a, 'a rebuild produced a different set of files');
    let diff = 0;
    for (const rel of a) if (sha(readFileSync(join(site, rel))) !== sha(readFileSync(join(tmp, rel)))) { console.log('    DIFFERS', rel); diff++; }
    assert.equal(diff, 0, `${diff} files differ between two builds of the same input`);
    ok(`deterministic: a second build of the same shelf produced ${a.length} byte-identical files`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

console.log(`\n${live ? 'ACCEPTANCE' : 'pre-check'} OK — ${checks} checks, ${served.length} skills, ${nres} files, ${bytes} bytes${live ? `, ${gets} GETs` : ''}`);
