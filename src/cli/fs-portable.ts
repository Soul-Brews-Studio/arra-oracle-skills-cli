/**
 * The three Bun APIs this CLI used, as node-compatible functions.
 *
 * Why: `bin` pointed at `src/cli/index.ts` with a `#!/usr/bin/env bun` shebang, so
 * `npx arra-oracle-skills` only worked for people who already had Bun — which is exactly
 * the audience npx exists to serve. Running under plain node means no `Bun` global, and
 * these were the only three shapes in the way (29 call sites, 8 files).
 *
 * The one that is not a rename: **`Bun.write` creates missing parent directories and
 * `fs.writeFileSync` throws ENOENT.** Measured, not assumed — `Bun.write` on
 * `/tmp/bw/deep/nested/x.txt` succeeds from nothing, node fails with ENOENT. The
 * installer leans on that in several places (agent dirs, command dirs, plugin dirs), so a
 * literal port would have turned working installs into a crash on first run for every
 * agent whose directory did not exist yet. `writeText` keeps the Bun behaviour.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { spawnSync, type SpawnSyncReturns } from 'child_process';
import { fileURLToPath } from 'url';

/** Read a file as UTF-8 text. Replaces `await Bun.file(p).text()`. */
export async function readText(path: string): Promise<string> {
  return readFileSync(path, 'utf8');
}

/** Write text, creating parent directories — the behaviour `Bun.write` had. */
export async function writeText(path: string, content: string): Promise<number> {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  return Buffer.byteLength(content);
}

/**
 * Run a command synchronously. Replaces `Bun.spawnSync([cmd, ...args])`.
 * Bun returns `{ success }`; node returns `{ status }`, and `status` is null when the
 * binary is missing — which is the case the caller cares about, so both are exposed.
 */
export function runSync(argv: string[]): SpawnSyncReturns<Buffer> & { success: boolean } {
  const [cmd, ...args] = argv;
  const r = spawnSync(cmd, args, { stdio: 'pipe' });
  return Object.assign(r, { success: r.status === 0 });
}

/**
 * The directory of the module that asks, from its own `import.meta.url`.
 *
 * `import.meta.path` is Bun-only: on node it is `undefined`, and `dirname(undefined)`
 * throws ERR_INVALID_ARG_TYPE before any command can run. That single expression — three
 * call sites — is what made the first node build of this CLI die on `--help`.
 *
 * `import.meta.url` is standard and works in both runtimes, so callers pass it in.
 */
export function moduleDir(metaUrl: string): string {
  return dirname(fileURLToPath(metaUrl));
}
