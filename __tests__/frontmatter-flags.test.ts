import { describe, it, expect } from 'bun:test';
import { discoverSkills, frontmatterOf } from '../src/cli/skill-source.js';
import { resolveProfile } from '../src/profiles.js';

/**
 * Flags (hidden / secret / zombie / deprecated) are frontmatter, not prose.
 *
 * The regexes used to scan the whole SKILL.md, so a skill that DOCUMENTED the keys
 * flagged itself. /evolution shipped with a row explaining how to spot a retired
 * skill (`deprecated: true`) and was dropped from `full` and `lab` on arrival — all
 * 313 tests green, because nothing asserted against the real roots.
 */
describe('frontmatter flags', () => {
  it('frontmatterOf returns only the leading --- block', () => {
    const doc = ['---', 'name: x', 'description: y', '---', '', 'body: deprecated: true'].join('\n');
    expect(frontmatterOf(doc)).toBe('name: x\ndescription: y');
    expect(frontmatterOf(doc)).not.toContain('body');
  });

  it('frontmatterOf is empty for a file with no frontmatter', () => {
    expect(frontmatterOf('# just a heading\ndeprecated: true\n')).toBe('');
  });

  it('a body mentioning a flag does not set it', async () => {
    const skills = await discoverSkills();
    const evolution = skills.find((s) => s.name === 'evolution');
    expect(evolution).toBeDefined();
    // Its body documents `deprecated: true` as a thing to hunt for.
    expect(evolution!.deprecated).toBeUndefined();
    expect(evolution!.hidden).toBeUndefined();
  });

  it('a real frontmatter flag still sets it', async () => {
    const skills = await discoverSkills();
    const titleForge = skills.find((s) => s.name === 'oracle-title-forge');
    expect(titleForge?.deprecated).toBe(true);

    const featureLedger = skills.find((s) => s.name === 'feature-ledger');
    expect(featureLedger?.hidden).toBe(true);
  });

  it('a falsely-flagged skill would leave the profiles that carry it', async () => {
    const skills = await discoverSkills();
    const names = skills.map((s) => s.name);
    const deprecated = skills.filter((s) => s.deprecated).map((s) => s.name);
    const lab = resolveProfile('lab', names, [], [], deprecated) ?? names;
    expect(lab).toContain('evolution');
    expect(lab).not.toContain('oracle-title-forge');
  });
});
