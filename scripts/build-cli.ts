#!/usr/bin/env bun
/**
 * Build the published CLI binary.
 *
 * Two things here are not defaults, and both exist so `npx arra-oracle-skills` works for
 * someone who has never installed Bun:
 *
 *   --target node     the bundle must run on plain node, not only under Bun
 *   --external bun    `src/cli/fs-utils.ts` reaches for `Bun.$` through a lazy
 *                     `await import('bun')`, guarded by a runtime `isBun` check. Bundling
 *                     that specifier would resolve it at build time and reintroduce the
 *                     hard dependency the guard exists to remove.
 *
 * And the shebang is rewritten rather than banner-ed: `bun build` carries the ENTRY FILE's
 * own shebang into the output, so `#!/usr/bin/env bun` reappears in dist/ no matter what
 * --banner says. The source keeps its bun shebang because `./src/cli/index.ts` is run
 * directly in a checkout; the published artifact must ask for node.
 */
import { $ } from 'bun';
import { readFileSync, writeFileSync, chmodSync } from 'fs';

await $`bun scripts/ensure-vfs-stub.ts`;
await $`bun build src/cli/index.ts --outdir dist --target node --external bun --minify`;

const out = 'dist/index.js';
const built = readFileSync(out, 'utf8');
const body = built.startsWith('#!') ? built.slice(built.indexOf('\n') + 1) : built;
writeFileSync(out, `#!/usr/bin/env node\n${body}`);
chmodSync(out, 0o755);

const first = readFileSync(out, 'utf8').split('\n')[0];
if (first !== '#!/usr/bin/env node') throw new Error(`shebang is ${JSON.stringify(first)}`);
console.log(`built ${out} — ${(Buffer.byteLength(body) / 1024).toFixed(1)} KB, ${first}`);
