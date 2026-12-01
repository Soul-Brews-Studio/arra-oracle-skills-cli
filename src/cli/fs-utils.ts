import { existsSync, mkdirSync, rmSync, cpSync, renameSync, copyFileSync } from 'fs';

export type ShellMode = 'auto' | 'shell' | 'no-shell';

const isWindows = process.platform === 'win32';

/**
 * Is this process Bun? Every shell branch below needs `Bun.$`, which plain node does not
 * have — and a static `import { $ } from 'bun'` is evaluated at load, so under `npx` it
 * threw before any ShellMode check could decline it. That single import was what stopped
 * this CLI running on node at all; the fs fallbacks it guards were already here.
 */
const isBun = typeof (globalThis as Record<string, unknown>).Bun !== 'undefined';

/** `Bun.$`, imported only when it is really going to be used. The build marks `bun`
 *  external so this specifier survives bundling and is resolved at call time. */
async function sh() {
  const mod = await import('bun');
  return mod.$;
}

function useShell(mode: ShellMode): boolean {
  // Node cannot take the shell path whatever the caller asked for. `--shell` on node used
  // to be a crash; it is now a no-op that quietly does the same work through fs.
  if (!isBun) return false;
  if (mode === 'shell') return true;
  if (mode === 'no-shell') return false;
  // auto: shell on Unix, fs on Windows
  return !isWindows;
}

export async function mkdirp(dir: string, mode: ShellMode = 'auto'): Promise<void> {
  if (useShell(mode)) {
    await (await sh())`mkdir -p ${dir}`.quiet();
  } else {
    mkdirSync(dir, { recursive: true });
  }
}

export async function rmrf(path: string, mode: ShellMode = 'auto'): Promise<void> {
  if (!existsSync(path)) return;
  if (useShell(mode)) {
    await (await sh())`rm -rf ${path}`.quiet();
  } else {
    rmSync(path, { recursive: true, force: true });
  }
}

export async function cpr(src: string, dest: string, mode: ShellMode = 'auto'): Promise<void> {
  if (useShell(mode)) {
    await (await sh())`cp -r ${src} ${dest}`.quiet();
  } else {
    cpSync(src, dest, { recursive: true });
  }
}

export async function mv(src: string, dest: string, mode: ShellMode = 'auto'): Promise<void> {
  if (useShell(mode)) {
    await (await sh())`mv ${src} ${dest}`.quiet();
  } else {
    renameSync(src, dest);
  }
}

export async function rmf(path: string, mode: ShellMode = 'auto'): Promise<void> {
  if (!existsSync(path)) return;
  if (useShell(mode)) {
    await (await sh())`rm -f ${path}`.quiet();
  } else {
    rmSync(path, { force: true });
  }
}

export async function cp(src: string, dest: string, mode: ShellMode = 'auto'): Promise<void> {
  if (useShell(mode)) {
    await (await sh())`cp ${src} ${dest}`.quiet();
  } else {
    copyFileSync(src, dest);
  }
}
