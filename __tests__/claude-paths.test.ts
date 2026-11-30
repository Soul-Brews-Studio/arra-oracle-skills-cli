import { describe, it, expect } from 'bun:test';
import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { claudeConfigDir, claudePath, claudeConfigDirIsCustom } from '../src/cli/claude-config-dir.js';
import { encodeProjectDir, decodeProjectDir } from '../src/cli/claude-project-dir.js';

/**
 * #506 — CLAUDE_CONFIG_DIR moves Claude Code's config; ~/.claude is only the default.
 * #490 — the transcript directory key is a whitelist replacement, not a catch-all.
 *
 * The vectors below are real keys, not invented ones. The `_` vector is the reason this
 * is a whitelist: a `[^A-Za-z0-9-]` catch-all (merged 2026-11-30 in #522 to fix the space
 * case, generalised too far) folds `_` to `-` and silently breaks every path with one.
 */
describe('#506 claudeConfigDir', () => {
  it('defaults to ~/.claude', () => {
    expect(claudeConfigDir({}, '/home/x')).toBe('/home/x/.claude');
  });

  it('honours an absolute CLAUDE_CONFIG_DIR', () => {
    expect(claudeConfigDir({ CLAUDE_CONFIG_DIR: '/tmp/cfg' }, '/home/x')).toBe('/tmp/cfg');
  });

  it('resolves a relative value against home, not the cwd', () => {
    expect(claudeConfigDir({ CLAUDE_CONFIG_DIR: '.claude-alt' }, '/home/x')).toBe('/home/x/.claude-alt');
  });

  it('treats whitespace-only as unset', () => {
    expect(claudeConfigDir({ CLAUDE_CONFIG_DIR: '   ' }, '/home/x')).toBe('/home/x/.claude');
    expect(claudeConfigDirIsCustom({ CLAUDE_CONFIG_DIR: '   ' })).toBe(false);
    expect(claudeConfigDirIsCustom({ CLAUDE_CONFIG_DIR: '/tmp/cfg' })).toBe(true);
  });

  it('claudePath joins under the resolved dir', () => {
    expect(claudePath('plugins', 'x')).toBe(join(claudeConfigDir(), 'plugins', 'x'));
  });
});

describe('#490 encodeProjectDir', () => {
  const vectors: [string, string][] = [
    ['/opt/Code/github.com/Soul-Brews-Studio/arra-oracle-skills-cli',
     '-opt-Code-github-com-Soul-Brews-Studio-arra-oracle-skills-cli'],
    // `_` is KEPT — 15 real keys depend on this
    ['/home/floodboy/00_mz_forwarder', '-home-floodboy-00_mz_forwarder'],
    // a dot directory yields a double dash
    ['/Users/beta/.herdr/worktrees/laris-team/wt', '-Users-beta--herdr-worktrees-laris-team-wt'],
    // upper case is KEPT
    ['/home/alpha/Code/github.com/Arkkra-Co/volt-oracle',
     '-home-alpha-Code-github-com-Arkkra-Co-volt-oracle'],
    // #522's case: a space is a separator
    ['/Users/x/My Code/web', '-Users-x-My-Code-web'],
  ];

  for (const [cwd, key] of vectors) {
    it(`encodes ${cwd}`, () => {
      expect(encodeProjectDir(cwd)).toBe(key);
    });
  }

  it('maps the Windows separators without claiming the exact key', () => {
    // #490's other half. No Windows key exists in the sample, so the assertion is the
    // PROPERTY (`\\` and `:` are separators) rather than an invented expected string.
    const key = encodeProjectDir('C:\\Users\\x\\code');
    expect(key).not.toContain('\\');
    expect(key).not.toContain(':');
    expect(key).toContain('Users-x-code');
  });

  it('does NOT fold underscores (the #522 over-generalisation)', () => {
    expect(encodeProjectDir('/a/b_c')).toBe('-a-b_c');
    expect(encodeProjectDir('/a/b_c')).not.toBe('-a-b-c');
  });

  it('decodeProjectDir strips the home prefix for display', () => {
    const key = encodeProjectDir('/home/x/Code/repo');
    expect(decodeProjectDir(key, '/home/x')).toBe('Code/repo');
  });

  it('agrees with a real key on this machine, when one exists', () => {
    const projects = join(claudeConfigDir(), 'projects');
    if (!existsSync(projects)) return; // CI has no projects dir — vectors above still ran
    const keys = new Set(readdirSync(projects));
    const self = encodeProjectDir(process.cwd());
    // The encoder must produce the key this very test is running under.
    expect(keys.has(self)).toBe(true);
    // No stronger property is asserted on the rest: the first draft of this test claimed
    // "every key starts with '-'", and the real directory answered with a key named
    // `pulse` — not path-derived at all. Writing the claim down is what found it.
  });
});
