import type { Command } from 'commander';
import { join } from 'path';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import * as p from '@clack/prompts';
import { isCompiled, resolveSkillDir } from '../skill-source.js';

const MANAGED_FIELDS = ['deprecated', 'deprecated-message', 'superseded-by'];

/** Always double-quote — a bare `message: foo: bar` breaks strict YAML
 *  parsers on the `: ` the moment the message contains a colon (#skills-cli-gotchas). */
function yamlQuoteScalar(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function stripManagedFields(frontmatterLines: string[]): string[] {
  return frontmatterLines.filter(
    (line) => !MANAGED_FIELDS.some((field) => line.startsWith(`${field}:`))
  );
}

export function registerDeprecate(program: Command) {
  program
    .command('deprecate <skill> [message]')
    .description(
      'Mark a bundled skill deprecated (npm-deprecate style): stays installable by name, ' +
      'drops out of every profile, and warns whoever installs it anyway'
    )
    .option('--superseded-by <name>', 'Name of the replacement skill')
    .option('--undeprecate', 'Clear deprecation — restore the skill to normal')
    .action(async (skillName: string, message: string | undefined, options: { supersededBy?: string; undeprecate?: boolean }) => {
      if (isCompiled()) {
        p.log.error(
          'deprecate edits skill SOURCE files — run it from a checkout of this repo\n' +
          '  (bun run src/cli/index.ts deprecate ...), not the installed binary.'
        );
        process.exit(1);
      }

      const dir = resolveSkillDir(skillName);
      const skillMdPath = join(dir, 'SKILL.md');
      if (!existsSync(skillMdPath)) {
        p.log.error(`No such skill: ${skillName} (looked in ${dir})`);
        process.exit(1);
      }

      const content = readFileSync(skillMdPath, 'utf-8');
      const lines = content.split('\n');
      if (lines[0].trim() !== '---') {
        p.log.error(`${skillMdPath} has no frontmatter block — refusing to guess where to insert`);
        process.exit(1);
      }
      const closeIdx = lines.indexOf('---', 1);
      if (closeIdx === -1) {
        p.log.error(`${skillMdPath} frontmatter is never closed with '---' — refusing to edit`);
        process.exit(1);
      }

      const before = stripManagedFields(lines.slice(0, closeIdx));
      const after = lines.slice(closeIdx); // starts with the closing '---'

      if (options.undeprecate) {
        writeFileSync(skillMdPath, [...before, ...after].join('\n'));
        p.log.success(`${skillName}: deprecation cleared`);
        p.log.warn('Source only — rebuild before this reaches installed copies (see below).');
        return;
      }

      const additions = ['deprecated: true'];
      if (message) additions.push(`deprecated-message: ${yamlQuoteScalar(message)}`);
      if (options.supersededBy) additions.push(`superseded-by: ${options.supersededBy}`);

      writeFileSync(skillMdPath, [...before, ...additions, ...after].join('\n'));

      p.log.success(`${skillName}: marked deprecated`);
      if (message) p.log.info(`  message: ${message}`);
      if (options.supersededBy) p.log.info(`  superseded by: ${options.supersededBy}`);
      p.log.warn(
        'Source only — rebuild + republish before it reaches installed copies:\n' +
        '  bun run build   (or bun scripts/compile.ts), then bump + release.'
      );
    });
}
