import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { extractDescription } from '../src/cli/skill-source.js';

// Public shelf (skills/) once the move lands; vault (src/skills/) pre-move.
// The README table lists PUBLIC skills only — post-move that's the shelf,
// which also drops the secret release-* rows the old table leaked.
const SKILLS_DIR = existsSync(join(process.cwd(), 'skills'))
  ? join(process.cwd(), 'skills')
  : join(process.cwd(), 'src', 'skills');

// Max description length for compact display
const MAX_DESC_LENGTH = 45;

interface Skill {
  name: string;
  description: string;
  type: string;
  scriptCount: number;
  group: string;
}

/** Reader-facing grouping, in the order the README prints them.
 *  The key is the `group:` value in a skill's own frontmatter — one owner, no
 *  second list to keep in sync. A skill with no group lands in "other", which
 *  is visible in the table and therefore gets fixed. */
const GROUPS: Record<string, { title: string; blurb: string }> = {
  session:  { title: 'Session',   blurb: 'Where am I, what just happened, hand it over' },
  code:     { title: 'Code',      blurb: 'Read a codebase, trace a cause, clone for work' },
  thinking: { title: 'Thinking',  blurb: 'Look again, from more than one angle' },
  oracle:   { title: 'Oracle',    blurb: 'Birth, identity and memory of an oracle' },
  toolkit:  { title: 'Toolkit',   blurb: 'Manage the skills themselves' },
  other:    { title: 'Other',     blurb: 'No `group:` in frontmatter yet' },
};

async function countScripts(skillDir: string): Promise<number> {
  try {
    const files = await readdir(skillDir, { recursive: true });
    return files.filter(f => f.toString().endsWith('.ts') || f.toString().endsWith('.js')).length;
  } catch {
    return 0;
  }
}

function shortenDescription(desc: string): string {
  let short = desc.trim();

  // Strip the installer's own prefix — "[standard] v26.7.25-alpha.1900 G-SKLL | ..."
  // gets prepended to installed copies and leaks back in when a skill is
  // promoted from ~/.claude/skills into the repo.
  short = short.replace(/^\[[^\]]+\]\s*/, '').replace(/^v[\d.]+\S*\s*/, '').replace(/^G-SKLL\s*\|\s*/, '');

  // Strip YAML quoting. Without this, any description written as 'foo' or "foo"
  // rendered with a dangling quote — the table showed `"บำเพ็ญเพียร` and
  // `'Multi-perspective analysis`, which reads like the file is corrupted.
  short = short.replace(/^['"]/, '').replace(/['"]$/, '');

  // Drop the trigger half — everything from "Use when" / "TRIGGER" onward is
  // for the model, not for a human skimming the table.
  short = short.split(/\.\s*Use when/i)[0];
  short = short.split(/\s*TRIGGER(?:\s+when)?[:\s]/i)[0];
  short = short.trim().replace(/\.$/, '');

  if (short.length <= MAX_DESC_LENGTH) return short.replace(/[,;:\s]+$/, '');

  // Cut at a real clause boundary only. Earlier this also split on ", and",
  // " and ", " with ", " via " — which turned "Spawn, lead, and tear down a
  // team" into the meaningless "Spawn, lead".
  for (const sep of [' — ', ' - ', '. ']) {
    const idx = short.indexOf(sep);
    if (idx > 10 && idx < MAX_DESC_LENGTH) return short.substring(0, idx).replace(/[,;:\s]+$/, '');
  }

  // Otherwise truncate on a word boundary and SAY that it was truncated, so a
  // clipped phrase doesn't read as the whole description.
  const truncated = short.substring(0, MAX_DESC_LENGTH);
  const lastSpace = truncated.lastIndexOf(' ');
  const body = lastSpace > MAX_DESC_LENGTH * 0.6 ? truncated.substring(0, lastSpace) : truncated;
  return body.replace(/[,;:\s]+$/, '') + '…';
}

/**
 * Read every markdown file a skill ships, not just SKILL.md.
 *
 * The type column is derived from what the skill DOES, and what it does is spread
 * across its bundled files once the body gets split for progressive disclosure.
 * `learn` spawns 1/3/5 parallel agents depending on the mode; when those prompts
 * moved to `references/agent-prompts.md`, a SKILL.md-only scan silently retyped it
 * from `skill + subagent` to `skill`. The README then told a reader that the skill
 * whose entire purpose is fanning out to subagents spawns none.
 */
async function skillProse(skillName: string): Promise<string> {
  const dir = join(SKILLS_DIR, skillName);
  const refs = join(dir, 'references');
  if (!existsSync(refs)) return '';
  const { readdir } = await import('fs/promises');
  const names = (await readdir(refs)).filter((n) => n.endsWith('.md')).sort();
  const parts = await Promise.all(names.map((n) => readFile(join(refs, n), 'utf-8')));
  return parts.join('\n');
}

function isSubagent(frontmatter: string, body: string): boolean {
  // Check allowed-tools for Task in frontmatter
  if (/allowed-tools:[\s\S]*?- Task/i.test(frontmatter)) {
    return true;
  }

  // Check for actual Task tool invocation patterns (not just mentions)
  const taskToolPatterns = [
    /subagent_type\s*[=:]/i,          // Task tool parameter
    /Task\s+tool.*subagent/i,         // "Task tool with subagent"
    /launch\s+\d+\s+.*agent/i,        // "launch 3 haiku agents"
  ];

  return taskToolPatterns.some(p => p.test(body));
}

async function parseSkill(skillName: string): Promise<Skill | null> {
  const skillPath = join(SKILLS_DIR, skillName, 'SKILL.md');
  
  if (!existsSync(skillPath)) return null;
  
  const content = await readFile(skillPath, 'utf-8');
  const parts = content.split(/^---\s*$/m);
  
  if (parts.length < 3) return null;
  
  const frontmatter = parts[1];
  const body = parts.slice(2).join('---');
  
  const group = (frontmatter.match(/^group:\s*([a-z-]+)\s*$/m)?.[1] ?? 'other').trim();

  // Extract description from frontmatter (block-scalar aware)
  const rawDescription = extractDescription(frontmatter) || `${skillName} skill`;
  
  // Shorten description
  const shortDesc = shortenDescription(rawDescription);
  
  // Count scripts
  const scriptCount = await countScripts(join(SKILLS_DIR, skillName));
  
  // Determine type
  let type: string;
  if (isSubagent(frontmatter, body + '\n' + (await skillProse(skillName)))) {
    type = 'skill + subagent';
  } else if (scriptCount > 0) {
    type = 'skill + code';
  } else {
    type = 'skill';
  }
  
  return {
    name: skillName,
    description: shortDesc,
    type,
    scriptCount,
    group,
  };
}

async function generateTable() {
  const entries = await readdir(SKILLS_DIR, { withFileTypes: true });
  const skills: Skill[] = [];
  
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    
    const skill = await parseSkill(entry.name);
    if (skill) skills.push(skill);
  }
  
  // One flat A→Z list. This used to be three type buckets (subagent / code /
  // plain) separated by blank `| - |` spacer rows, which meant you could not
  // find a skill by name without knowing its type first — and the spacers broke
  // the row numbering into meaningless runs. Type is still a column, so nothing
  // is lost; it is just no longer the primary axis.
  skills.sort((a, b) => a.name.localeCompare(b.name));

  const lines: string[] = [
    '| # | Skill | Group | Type | Description |',
    '|---|-------|-------|------|-------------|',
  ];

  let num = 1;
  for (const s of skills) {
    lines.push(`| ${num++} | **${s.name}** | ${s.group} | ${s.type} | ${s.description} |`);
  }

  if (process.argv.includes('--groups')) {
    // The quick-pick block: what a reader needs before the A→Z index is useful.
    // Every command here is one we have actually run against this repo.
    const out: string[] = [];
    const REPO = 'Soul-Brews-Studio/arra-oracle-skills-cli';
    for (const [key, meta] of Object.entries(GROUPS)) {
      const members = skills.filter((s) => s.group === key);
      if (!members.length) continue;
      out.push(`#### ${meta.title} — ${meta.blurb}`);
      out.push('');
      out.push('| skill | what it does |');
      out.push('|---|---|');
      for (const m of members) out.push(`| \`${m.name}\` | ${m.description} |`);
      out.push('');
      out.push('```bash');
      out.push(`npx skills add ${REPO} -g ${members.map((m) => `-s ${m.name}`).join(' ')}`);
      out.push('```');
      out.push('');
    }
    console.log(out.join('\n').trimEnd());
    return;
  }

  console.log(lines.join('\n'));
}

generateTable().catch(console.error);
