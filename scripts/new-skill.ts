#!/usr/bin/env bun
/**
 * bun run new <name> [-- "<description>"]
 *
 * Scaffolds skills/<name>/SKILL.md with frontmatter `bun run compile` accepts,
 * then compiles so the new skill is in marketplace.json before you write a line
 * of it. Nothing clever: one file, the two required keys, and the rules that
 * `compile` would otherwise reject you for breaking.
 *
 * --vault puts it in src/skills/ with hidden + internal set, for a skill that
 * needs a fleet, a toolchain, or this repo to be useful (the day-one test).
 */
import { mkdir, writeFile, access } from 'fs/promises';
import { join } from 'path';
import { $ } from 'bun';

const argv = process.argv.slice(2);
const vault = argv.includes('--vault');
const [name, ...rest] = argv.filter((a) => a !== '--vault');
const description = rest.join(' ').trim();

if (!name) {
  console.error('usage: bun run new <name> ["description"] [--vault]');
  process.exit(1);
}

// The same rules compile.ts enforces, checked here so the failure arrives before the file does.
if (!/^[a-z0-9-]+$/.test(name)) {
  console.error(`✗ "${name}" must be lowercase letters, digits and hyphens only`);
  process.exit(1);
}
if (name.length > 64) {
  console.error(`✗ "${name}" is ${name.length} chars (max 64)`);
  process.exit(1);
}
if (/claude|anthropic/i.test(name)) {
  console.error(`✗ "${name}" may not contain "claude" or "anthropic"`);
  process.exit(1);
}

const root = vault ? join('src', 'skills') : 'skills';
const dir = join(root, name);
const other = join(vault ? 'skills' : join('src', 'skills'), name);

const exists = async (p: string) => access(p).then(() => true, () => false);
if (await exists(dir)) {
  console.error(`✗ ${dir} already exists`);
  process.exit(1);
}
if (await exists(other)) {
  console.error(`✗ "${name}" already exists in the other root (${other}) — that is a split-brain; git mv it instead`);
  process.exit(1);
}

const desc =
  description ||
  `One line on what this does. Use when user says "${name}". Do NOT trigger for <the neighbouring skill>.`;

const frontmatter = vault
  ? ['---', `name: ${name}`, `description: ${desc}`, 'hidden: true', 'metadata:', '  internal: true', '---']
  : ['---', `name: ${name}`, `description: ${desc}`, '---'];

const body = [
  '',
  `# /${name}`,
  '',
  '> One sentence a stranger could act on.',
  '',
  '```text',
  `/${name}            # what the bare call does`,
  '```',
  '',
  '## 1. First step',
  '',
  'Every claim carries the command that produced it.',
  '',
  '```bash',
  'echo "replace me"',
  '```',
  '',
  '## Rules',
  '',
  '- Keep SKILL.md under 500 lines; move detail to `references/`.',
  `- Scripts live in \`${dir}/scripts/\` and need \`chmod +x\`.`,
  '',
];

await mkdir(dir, { recursive: true });
await writeFile(join(dir, 'SKILL.md'), [...frontmatter, ...body].join('\n'));

console.log(`✓ ${join(dir, 'SKILL.md')}`);
console.log(vault
  ? '  vault: installable by name (-s), never advertised'
  : '  shelf: listed in marketplace.json and served by `npx skills add`');
console.log('');
await $`bun scripts/compile.ts`.nothrow();
console.log('');
console.log(`next:  $EDITOR ${join(dir, 'SKILL.md')}   then  bun run check`);
