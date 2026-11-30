import { homedir } from 'os';
import { join } from 'path';

/**
 * Where Claude Code keeps its configuration (#506).
 *
 * Claude Code honours `CLAUDE_CONFIG_DIR`, so `~/.claude` is only the DEFAULT, not the
 * location. Installing into a hardcoded `~/.claude` on a machine that sets the variable
 * writes skills the agent will never read — and the installer reports success, because
 * writing a file somewhere always succeeds. That is the whole bug: not a crash, a
 * confident write to the wrong place.
 *
 * One resolver, one place to change. A relative path (`.claude/skills`, used for
 * project-local installs) stays relative — the variable addresses the USER-level config,
 * and a project's own `.claude/` is not it.
 */
export function claudeConfigDir(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  const override = env.CLAUDE_CONFIG_DIR?.trim();
  if (!override) return join(home, '.claude');
  // An explicit relative value is resolved against home, not the cwd: the cwd changes
  // between `install` and the agent's own startup, and a skills dir that moves with the
  // shell is worse than one that is merely in the default place.
  return override.startsWith('/') ? override : join(home, override);
}

/** `<claude config dir>/<...parts>` */
export function claudePath(...parts: string[]): string {
  return join(claudeConfigDir(), ...parts);
}

/** True when the user has pointed Claude Code somewhere other than the default. */
export function claudeConfigDirIsCustom(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!env.CLAUDE_CONFIG_DIR?.trim();
}
