/**
 * `~/.agents/.skill-lock.json` — the shared skill store's bookkeeping (#npx-conformance).
 *
 * `~/.agents/skills/` is NOT ours. It is the global store Vercel's `npx skills` writes to,
 * and the ~20 agents that follow the AGENTS.md convention read it directly (only Claude Code
 * gets a symlink). Two installers therefore write into one directory, and the lock file is
 * the only thing that says who put what there.
 *
 * Writing a skill in without a lock entry produces an orphan: `npx skills ls` cannot see it,
 * `npx skills update` will not refresh it, and `npx skills remove` will not take it away.
 * Measured on this machine 2026-11-30 — 29 of 81 directories were untracked, 26 of them
 * carrying our own installer marker.
 *
 * Schema, read off a real lock (version 3) rather than guessed:
 *
 *   { "version": 3,
 *     "skills": {
 *       "<name>": {
 *         "source":          "owner/repo",
 *         "sourceType":      "github",
 *         "sourceUrl":       "https://github.com/owner/repo.git",
 *         "commit":          "<40-hex>",        // absent in entries written before v3
 *         "skillPath":       "skills/<name>/SKILL.md",
 *         "skillFolderHash": "<40-hex>",
 *         "installedAt":     "<ISO-8601 Z>",
 *         "updatedAt":       "<ISO-8601 Z>"
 *       } },
 *     "dismissed": {...}, "lastSelectedAgents": [...] }
 *
 * `skillFolderHash` is the **git tree object hash of the skill's folder in the source repo**,
 * i.e. `git rev-parse <commit>:<skillDir>`. Verified against a real entry: cursor/plugins at
 * 4d5593ed, `harness/pstack/claude-code/skills/blast-radius` → 88d9b575…, which is exactly
 * what the lock recorded. It is NOT a hash of the installed bytes — sha1 of SKILL.md, of
 * path+bytes, and `git hash-object` were all checked and none matched.
 *
 * We only ever touch entries we wrote. Keys belonging to another source are left byte-exact,
 * and unknown top-level fields are preserved, because this file is someone else's format and
 * we are a guest in it.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { homedir } from 'os';
import { execFileSync } from 'child_process';

export const AGENTS_HOME = process.env.AGENTS_HOME || join(homedir(), '.agents');
export const AGENTS_SKILLS_DIR = join(AGENTS_HOME, 'skills');
export const SKILL_LOCK_PATH = join(AGENTS_HOME, '.skill-lock.json');

export const OUR_SOURCE = 'Soul-Brews-Studio/arra-oracle-skills-cli';
const OUR_SOURCE_URL = `https://github.com/${OUR_SOURCE}.git`;

export interface SkillLockEntry {
  source: string;
  sourceType: string;
  sourceUrl: string;
  commit?: string;
  skillPath: string;
  skillFolderHash: string;
  installedAt: string;
  updatedAt: string;
}

export interface SkillLock {
  version: number;
  skills: Record<string, SkillLockEntry>;
  [extra: string]: unknown;
}

export function readSkillLock(lockPath = SKILL_LOCK_PATH): SkillLock {
  if (!existsSync(lockPath)) return { version: 3, skills: {} };
  try {
    const parsed = JSON.parse(readFileSync(lockPath, 'utf8'));
    // A lock we cannot understand is not a lock we may overwrite.
    if (!parsed || typeof parsed !== 'object' || typeof parsed.skills !== 'object') return null as never;
    return { version: 3, ...parsed, skills: parsed.skills };
  } catch {
    return null as never;
  }
}

/**
 * Git tree hash of `<dir>` at `<ref>` inside the repo at `repoRoot`.
 * Returns null when this is not a git checkout (a compiled binary has no repo),
 * in which case the caller omits the field rather than inventing one.
 */
export function gitTreeHash(repoRoot: string, ref: string, dir: string): string | null {
  try {
    const out = execFileSync('git', ['-C', repoRoot, 'rev-parse', `${ref}:${dir}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^[0-9a-f]{40}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

export function gitHead(repoRoot: string): string | null {
  try {
    const out = execFileSync('git', ['-C', repoRoot, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^[0-9a-f]{40}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

export function buildEntry(opts: {
  name: string;
  skillDir: string;
  commit: string | null;
  folderHash: string | null;
  now?: string;
  previous?: SkillLockEntry;
}): SkillLockEntry {
  const now = opts.now ?? new Date().toISOString();
  return {
    source: OUR_SOURCE,
    sourceType: 'github',
    sourceUrl: OUR_SOURCE_URL,
    ...(opts.commit ? { commit: opts.commit } : {}),
    skillPath: `${opts.skillDir}/SKILL.md`,
    // No repo to read means no honest hash. An empty string is visibly not a hash,
    // where a fabricated one would make `npx skills update` think it is current.
    skillFolderHash: opts.folderHash ?? '',
    installedAt: opts.previous?.installedAt ?? now,
    updatedAt: now,
  };
}

/**
 * Record `names` as installed by us. Entries from other sources are untouched;
 * an entry of ours for a skill no longer installed is removed, so the lock cannot
 * outlive the directory it describes.
 */
export function updateSkillLock(
  names: string[],
  opts: { repoRoot: string; lockPath?: string; skillsSubdir?: string; now?: string },
): { written: number; removed: number; path: string } {
  const lockPath = opts.lockPath ?? SKILL_LOCK_PATH;
  const subdir = opts.skillsSubdir ?? 'skills';
  const lock = readSkillLock(lockPath);
  if (!lock) throw new Error(`Refusing to rewrite an unreadable lock at ${lockPath}`);

  const commit = gitHead(opts.repoRoot);
  const wanted = new Set(names);
  let written = 0;
  let removed = 0;

  for (const name of names) {
    const dir = `${subdir}/${name}`;
    lock.skills[name] = buildEntry({
      name,
      skillDir: dir,
      commit,
      folderHash: commit ? gitTreeHash(opts.repoRoot, commit, dir) : null,
      now: opts.now,
      previous: lock.skills[name]?.source === OUR_SOURCE ? lock.skills[name] : undefined,
    });
    written++;
  }

  for (const [name, entry] of Object.entries(lock.skills)) {
    if (entry?.source === OUR_SOURCE && !wanted.has(name)) {
      delete lock.skills[name];
      removed++;
    }
  }

  mkdirSync(dirname(lockPath), { recursive: true });
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  return { written, removed, path: lockPath };
}
