// bun routes.ts  (cwd = an arra-oracle-v3 checkout, any ref)
// Every HTTP route the app mounts, attributed to the route MODULE that mounts it:
//   METHOD<TAB>PATH<TAB>MODULE
// Routes come from Elysia's own table (what the server serves, not a grep). Modules are the entries of
// createServerRouteModules() in that checkout's src/server.ts, named by the identifiers in its source;
// routes that only createApp() adds (root, docs, SPA) are listed as module "app". Plugins are not loaded.
import { readFileSync, mkdirSync } from 'node:fs';
const tmp = `${process.env.TMPDIR ?? '/tmp'}/feature-ledger-routes-${process.pid}`;
mkdirSync(tmp, { recursive: true });
Object.assign(process.env, { ORACLE_DATA_DIR: tmp, ORACLE_DB_PATH: `${tmp}/oracle.db`, ORACLE_EMBEDDER: 'none', ORACLE_FILE_WATCHER: '0' });
const src = `${process.cwd()}/src/server.ts`;
const server = await import(src);
const runtime: any = { pluginCount: 0, routes: [], mcpTools: [], menu: [], cliSubcommands: [], servers: [],
  callMcpTool: async () => ({}), pluginStatuses: () => [], pluginRegistry: () => [],
  init: async () => {}, reload: async () => {}, stop: async () => {} };

// Module names, in order, from the source of createServerRouteModules.
const text = readFileSync(src, 'utf8');
const body = text.slice(text.indexOf('function createServerRouteModules'), text.indexOf('function mountRouteModules'));
const list = body.match(/apiModules = \[([\s\S]*?)\];/)?.[1] ?? '';
const tail = body.match(/return \[\.\.\.apiModules,([\s\S]*?)\];/)?.[1] ?? '';
const names = (s: string) => {
  const out: string[] = []; let depth = 0, cur = '';
  for (const ch of s) { if ('({['.includes(ch)) depth++; if (')}]'.includes(ch)) depth--; if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch; }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim().match(/^[A-Za-z0-9_]+/)?.[0]?.replace(/^create/, '').replace(/^./, (c) => c.toLowerCase()) ?? '?');
};
const modNames = [...names(list), ...names(tail)];

const rows = new Map<string, string>();
const add = (r: any, mod: string) => {
  const m = String(r.method).toUpperCase();
  if (m === 'OPTIONS' || m === 'HEAD') return;
  const k = `${m}\t${r.path}`;
  if (!rows.has(k)) rows.set(k, mod);
};
const mods: any[] = server.createServerRouteModules(runtime, { current: runtime });
mods.forEach((mod, i) => { for (const r of (mod.routes ?? mod?.router?.history ?? [])) add(r, modNames[i] ?? `module${i}`); });
const app: any = server.createApp({ unifiedPlugins: runtime, dataDir: tmp, vectorUrl: '' });
for (const r of app.routes ?? []) add(r, 'app');
console.log([...rows].map(([k, m]) => `${k}\t${m}`).sort((a, b) => {
  const [, pa, ma] = a.split('\t'), [, pb, mb] = b.split('\t');
  return ma.localeCompare(mb) || pa.localeCompare(pb);
}).join('\n'));
process.exit(0);
