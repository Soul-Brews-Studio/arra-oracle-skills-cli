import { test, expect, describe } from 'bun:test';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { execFileSync } from 'child_process';
import {
  readSkillLock, updateSkillLock, gitTreeHash, gitHead, buildEntry, OUR_SOURCE,
} from '../src/cli/skill-lock';

// `~/.agents/skills` is shared with Vercel's `npx skills`. These tests pin the two halves
// of being a good guest in someone else's file: write entries it understands, and never
// touch an entry that is not ours.

function scratchRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'arra-lock-repo-'));
  const run = (...args: string[]) =>
    execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  run('init', '-q', '-b', 'main');
  run('config', 'user.email', 't@example.com');
  run('config', 'user.name', 'T');
  mkdirSync(join(dir, 'skills', 'alpha-skill'), { recursive: true });
  writeFileSync(join(dir, 'skills', 'alpha-skill', 'SKILL.md'), '---\nname: alpha-skill\ndescription: x\n---\nbody\n');
  run('add', '-A');
  run('commit', '-qm', 'init');
  return dir;
}

describe('skillFolderHash is the git tree hash of the skill folder', () => {
  test('matches `git rev-parse <commit>:<dir>` exactly', () => {
    const repo = scratchRepo();
    try {
      const head = gitHead(repo)!;
      expect(head).toMatch(/^[0-9a-f]{40}$/);
      const ours = gitTreeHash(repo, head, 'skills/alpha-skill');
      const git = execFileSync('git', ['-C', repo, 'rev-parse', `${head}:skills/alpha-skill`], {
        encoding: 'utf8',
      }).trim();
      expect(ours).toBe(git);
    } finally { rmSync(repo, { recursive: true, force: true }); }
  });

  test('returns null outside a git repo rather than inventing a hash', () => {
    const plain = mkdtempSync(join(tmpdir(), 'arra-lock-nogit-'));
    try {
      expect(gitHead(plain)).toBeNull();
      expect(gitTreeHash(plain, 'HEAD', 'skills/x')).toBeNull();
      // An empty string is visibly not a hash. A fabricated one would make
      // `npx skills update` believe the skill is current when it is not.
      expect(buildEntry({ name: 'x', skillDir: 'skills/x', commit: null, folderHash: null }).skillFolderHash).toBe('');
      expect(buildEntry({ name: 'x', skillDir: 'skills/x', commit: null, folderHash: null }).commit).toBeUndefined();
    } finally { rmSync(plain, { recursive: true, force: true }); }
  });
});

describe('we are a guest in this file', () => {
  test("another source's entry survives byte-exact, and unknown top-level keys are kept", () => {
    const repo = scratchRepo();
    const home = mkdtempSync(join(tmpdir(), 'arra-lock-home-'));
    const lockPath = join(home, '.skill-lock.json');
    const foreign = {
      source: 'cursor/plugins',
      sourceType: 'github',
      sourceUrl: 'https://github.com/cursor/plugins.git',
      commit: '4d5593ed7f5d978ab643800443aad3d8c131d289',
      skillPath: 'harness/pstack/claude-code/skills/blast-radius/SKILL.md',
      skillFolderHash: '88d9b57545971959dd93878d6c6ac7f3a84737b8',
      installedAt: '2026-11-30T06:57:52.234Z',
      updatedAt: '2026-11-30T06:57:52.234Z',
    };
    writeFileSync(lockPath, JSON.stringify({
      version: 3,
      skills: { 'blast-radius': foreign },
      dismissed: { findSkillsPrompt: true },
      lastSelectedAgents: ['claude-code'],
    }));
    try {
      updateSkillLock(['alpha-skill'], { repoRoot: repo, lockPath });
      const after = JSON.parse(readFileSync(lockPath, 'utf8'));
      expect(after.skills['blast-radius']).toEqual(foreign);
      expect(after.dismissed).toEqual({ findSkillsPrompt: true });
      expect(after.lastSelectedAgents).toEqual(['claude-code']);
      expect(after.version).toBe(3);
      expect(after.skills['alpha-skill'].source).toBe(OUR_SOURCE);
      expect(after.skills['alpha-skill'].skillPath).toBe('skills/alpha-skill/SKILL.md');
      expect(after.skills['alpha-skill'].skillFolderHash).toMatch(/^[0-9a-f]{40}$/);
    } finally {
      rmSync(repo, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('our entry for a skill no longer installed is dropped; a foreign one is not', () => {
    const repo = scratchRepo();
    const home = mkdtempSync(join(tmpdir(), 'arra-lock-home2-'));
    const lockPath = join(home, '.skill-lock.json');
    writeFileSync(lockPath, JSON.stringify({
      version: 3,
      skills: {
        'gone-skill': { source: OUR_SOURCE, sourceType: 'github', sourceUrl: 'x', skillPath: 'skills/gone-skill/SKILL.md', skillFolderHash: 'a'.repeat(40), installedAt: 'i', updatedAt: 'u' },
        'their-skill': { source: 'someone/else', sourceType: 'github', sourceUrl: 'y', skillPath: 'p', skillFolderHash: 'b'.repeat(40), installedAt: 'i', updatedAt: 'u' },
      },
    }));
    try {
      const res = updateSkillLock(['alpha-skill'], { repoRoot: repo, lockPath });
      const after = JSON.parse(readFileSync(lockPath, 'utf8'));
      expect(res.removed).toBe(1);
      expect(after.skills['gone-skill']).toBeUndefined();
      expect(after.skills['their-skill']).toBeDefined();   // not ours, not our business
      expect(after.skills['alpha-skill']).toBeDefined();
    } finally {
      rmSync(repo, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('installedAt is preserved across a re-install, updatedAt moves', () => {
    const repo = scratchRepo();
    const home = mkdtempSync(join(tmpdir(), 'arra-lock-home3-'));
    const lockPath = join(home, '.skill-lock.json');
    try {
      updateSkillLock(['alpha-skill'], { repoRoot: repo, lockPath, now: '2020-01-01T00:00:00.000Z' });
      updateSkillLock(['alpha-skill'], { repoRoot: repo, lockPath, now: '2021-01-01T00:00:00.000Z' });
      const e = JSON.parse(readFileSync(lockPath, 'utf8')).skills['alpha-skill'];
      expect(e.installedAt).toBe('2020-01-01T00:00:00.000Z');
      expect(e.updatedAt).toBe('2021-01-01T00:00:00.000Z');
    } finally {
      rmSync(repo, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('an unreadable lock is refused, not overwritten', () => {
    const repo = scratchRepo();
    const home = mkdtempSync(join(tmpdir(), 'arra-lock-home4-'));
    const lockPath = join(home, '.skill-lock.json');
    writeFileSync(lockPath, '{ this is not json');
    try {
      expect(() => updateSkillLock(['alpha-skill'], { repoRoot: repo, lockPath })).toThrow(/Refusing/);
      // The damaged file is still there for a human to look at.
      expect(readFileSync(lockPath, 'utf8')).toBe('{ this is not json');
    } finally {
      rmSync(repo, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('a missing lock starts a valid v3 one', () => {
    const repo = scratchRepo();
    const home = mkdtempSync(join(tmpdir(), 'arra-lock-home5-'));
    const lockPath = join(home, 'nested', '.skill-lock.json');
    try {
      expect(readSkillLock(lockPath)).toEqual({ version: 3, skills: {} });
      updateSkillLock(['alpha-skill'], { repoRoot: repo, lockPath });
      expect(JSON.parse(readFileSync(lockPath, 'utf8')).version).toBe(3);
    } finally {
      rmSync(repo, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });
});
