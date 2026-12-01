// Leak sweep for the public static build (issue #550, step 3).
//
// The shelf is already a public directory, so this gate is not what keeps a secret
// secret. What it prevents is NEWLY publishing fleet-private strings in a
// MACHINE-READABLE index: `.well-known/agent-skills/index.json`, `api/skills/list.json`
// and `llms.txt` are built to be fetched and parsed by agents and crawlers, which is a
// different exposure from the same line sitting in a markdown file nobody indexes.
//
// Every pattern here is one issue #550 names. A hit EXCLUDES the whole skill from the
// static build rather than redacting it, because a half-published skill whose SKILL.md
// no longer matches its digest is worse than an absent one.
//
//   node scripts/static-leaks.mjs [skills dir]     exit 1 if any skill is excluded
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const PATTERNS = [
  // 100.64.0.0/10 — the CGNAT range tailscale assigns. Deliberately NOT a bare 100.*:
  // 100.0.0.0/8 outside that range is ordinary public space and appears in example IPs.
  { id: 'tailnet-ip', re: /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/, why: 'tailnet address' },
  { id: 'tailnet-dns', re: /\b[a-z0-9-]+\.ts\.net\b/i, why: 'MagicDNS name' },
  { id: 'discord-id', re: /\b\d{17,19}\b/, why: 'Discord snowflake id' },
  { id: 'pass-path', re: /\bpass\s+(?:show|insert|edit|rm)\s+\S+/, why: 'password-store path' },
  { id: 'private-host', re: /\b(?:black|white|m5|lima|readyidc|kvmlab1|gb300|yd-linux|yd-readyidc)\.(?:local|lan)\b/i, why: 'private host name' },
  { id: 'wireguard', re: /\b(?:wg-quick@|PrivateKey\s*=|\bwg0\b)/, why: 'retired VPN config' },
  { id: 'credential', re: /\b(?:ghp_|gho_|sk-ant-|sk-proj-|xox[bpsa]-)[A-Za-z0-9_-]{8,}/, why: 'credential-shaped string' },
];

const walk = (d) => readdirSync(d).sort().flatMap((n) => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

/** @returns Map<skillName, {file, line, text, pattern}[]> — only skills WITH findings. */
export function sweep(src = 'skills') {
  const found = new Map();
  for (const name of readdirSync(src).sort()) {
    const dir = join(src, name);
    if (!statSync(dir).isDirectory()) continue;
    const hits = [];
    for (const f of walk(dir)) {
      let text;
      try { text = readFileSync(f, 'utf8'); } catch { continue; }   // a binary file cannot leak a string
      text.split('\n').forEach((line, i) => {
        for (const p of PATTERNS) {
          const m = line.match(p.re);
          if (m) hits.push({ file: relative(src, f), line: i + 1, text: m[0], pattern: p });
        }
      });
    }
    if (hits.length) found.set(name, hits);
  }
  return found;
}

if (import.meta.main ?? process.argv[1]?.endsWith('static-leaks.mjs')) {
  const src = process.argv[2] ?? 'skills';
  const found = sweep(src);
  const total = readdirSync(src).filter((n) => statSync(join(src, n)).isDirectory()).length;
  if (found.size === 0) { console.log(`leak sweep: ${total} skills, 0 excluded`); process.exit(0); }
  console.log(`leak sweep: ${total} skills, ${found.size} EXCLUDED from the static build`);
  for (const [name, hits] of found) {
    console.log(`  ${name}`);
    for (const h of hits) console.log(`    ${h.file}:${h.line}  ${h.pattern.id} (${h.pattern.why}): ${JSON.stringify(h.text)}`);
  }
  process.exit(1);
}
