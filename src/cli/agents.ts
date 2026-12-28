import { homedir } from 'os';
import { join } from 'path';
import { existsSync, readdirSync } from 'fs';
import { AGENTS_HOME, AGENTS_SKILLS_DIR } from './skill-lock.js';
import { execSync } from 'child_process';
import type { AgentConfig, AgentType } from './types.js';
import { claudeConfigDir } from './claude-config-dir.js';

const home = homedir();
// #506: ~/.claude is the default, not the location — CLAUDE_CONFIG_DIR moves it.
const claudeHome = claudeConfigDir();
// #493: Hermes reads the same kind of override, and a profile on top of it.
//
// `skills/oracle/<name>` is right, checked against a real install: Hermes groups skills
// into CATEGORY directories (`skills/apple/apple-notes`, `skills/creative/…`, 15 of them,
// 13 carrying a DESCRIPTION.md), so `oracle` is our category, not an extra level.
//
// The profile is the part that needed fixing. Defaulting to the literal string 'default'
// writes into `profiles/default/`, which on a real install does not exist — the profiles
// here are named `beta` and `ghosty-oracle`. The directory would be created, Hermes would
// never read it, and the installer would report success: the same silent-wrong-place
// failure as #506. So: the env vars win; failing that, if the install has exactly ONE
// profile that one is unambiguous and is used; only a multi-profile install with no env
// var falls back to 'default', which is then a visible miss rather than a silent one.
const hermesHome = process.env.HERMES_HOME || join(home, '.hermes');

/** Is a command on PATH? Same probe thclaws and grok already use, named once. */
function binaryExists(bin: string): boolean {
  try {
    execSync(`command -v ${bin}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Is the Gemini CLI really here?
 *
 * `~/.gemini` is Google's SHARED home, not the Gemini CLI's own marker. Antigravity
 * creates `~/.gemini/antigravity-acp`, `~/.gemini/antigravity-cli` and `~/.gemini/config`
 * in it. On this machine `~/.gemini` exists, no `gemini` binary is on PATH, and we still
 * reported Gemini CLI as installed — so a plain `install -g` wrote a skills directory AND
 * TOML command stubs for an agent that is not on the box. #506's shape again, this time
 * caused by two Google products sharing one dot-dir.
 *
 * The probes, in order of strength: the binary on PATH, then files only the CLI itself
 * writes. `settings.json` is deliberately NOT one of them — it is the shared settings
 * file, and third-party installers write it (ours is 278 bytes of nothing but mcpServers).
 */
export function geminiCliInstalled(
  probes: { hasBinary?: (bin: string) => boolean; exists?: (path: string) => boolean } = {},
): boolean {
  const hasBinary = probes.hasBinary ?? binaryExists;
  const exists = probes.exists ?? existsSync;
  if (hasBinary('gemini')) return true;
  return ['oauth_creds.json', 'google_accounts.json', 'tmp'].some((f) =>
    exists(join(home, '.gemini', f)),
  );
}

/**
 * Does `dir` hold anything other than an MCP config file?
 *
 * Third-party MCP installers create an agent's dot-dir just to drop a config in it, which
 * makes "the directory exists" a useless test for "the agent is installed". On this
 * machine `~/.codeium/windsurf/` contains exactly one file — `mcp_config.json`, 278 bytes,
 * written 2026-10-17 11:58, the same minute as `~/.gemini/settings.json` and
 * `~/.copilot/mcp-config.json.rea.backup`, i.e. by one such tool — and Windsurf itself is
 * not installed at all.
 *
 * Deliberately a shape test, not a list of directory names Windsurf is supposed to create:
 * naming those would be guessing, and this file already carries three bugs that came from
 * a path nobody had looked at.
 */
function hasContentBeyondMcpConfig(dir: string, read: (p: string) => string[] = readdirSync): boolean {
  try {
    return read(dir).some((entry) => !/^mcp[_-]?config\.json(\..*)?$/i.test(entry));
  } catch {
    return false; // no directory at all
  }
}

/**
 * Is Windsurf really here?
 *
 * `~/.codeium` is Codeium's dir, shared by the Windsurf editor, the Codeium editor plugins
 * and anything that writes an MCP config — so the bare `~/.codeium/windsurf` was the same
 * false positive as Gemini's: detected, nothing installed, skills written for an agent
 * that cannot read them.
 */
export function windsurfInstalled(
  probes: {
    hasBinary?: (bin: string) => boolean;
    exists?: (path: string) => boolean;
    read?: (path: string) => string[];
  } = {},
): boolean {
  const hasBinary = probes.hasBinary ?? binaryExists;
  const exists = probes.exists ?? existsSync;
  if (hasBinary('windsurf')) return true;
  if (['/Applications/Windsurf.app', join(home, 'Applications/Windsurf.app')].some(exists)) return true;
  return hasContentBeyondMcpConfig(join(home, '.codeium/windsurf'), probes.read ?? readdirSync);
}

/**
 * Which Hermes skills root — a profile's, or the shared one?
 *
 * An env var wins. Failing that, an install with exactly ONE profile is unambiguous and
 * that profile is used. The interesting case is several profiles and nothing saying which.
 *
 * That used to answer `profiles/default`, with a comment calling it "a visible miss rather
 * than a silent one". It is not visible: the installer creates the directory, reports
 * success, and Hermes never looks there. Measured on the install this repo is developed
 * against — profiles `beta` (15 skill categories) and `ghosty-oracle` (55), no `default`
 * at all, and a populated SHARED store at `~/.hermes/skills` with 57 categories in the
 * same `<category>/<skill>/` shape, `apple/DESCRIPTION.md` and the rest.
 *
 * So the fallback is now the shared store. Both answers are a choice made without the
 * user saying which profile they meant, but one of them names a directory that exists on
 * a real install and the other invents a profile. `multiplex_profiles: true` in
 * `config.yaml` is consistent with profiles overlaying that shared store, though we have
 * not watched Hermes read it — which is why this is written down rather than asserted.
 */
function resolveHermesSkillsRoot(): { relative: string; absolute: string; profile: string | null } {
  const explicit = process.env.HERMES_ACTIVE_PROFILE || process.env.HERMES_PROFILE;
  const profileRoot = (p: string) => ({
    relative: `.hermes/profiles/${p}/skills/oracle`,
    absolute: join(hermesHome, 'profiles', p, 'skills', 'oracle'),
    profile: p,
  });
  if (explicit) return profileRoot(explicit);
  try {
    const dirs = readdirSync(join(hermesHome, 'profiles'), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
      .map((d) => d.name);
    if (dirs.length === 1) return profileRoot(dirs[0]);
  } catch {
    // no profiles directory: either no Hermes here, or a shared-store-only install
  }
  return {
    relative: '.hermes/skills/oracle',
    absolute: join(hermesHome, 'skills', 'oracle'),
    profile: null,
  };
}

const hermesSkills = resolveHermesSkillsRoot();

export function thClawsAvailable(): boolean {
  try {
    execSync('command -v thclaws', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export function grokAvailable(): boolean {
  try {
    execSync('command -v grok', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export const agents: Record<AgentType, AgentConfig> = {
  opencode: {
    name: 'opencode',
    displayName: 'OpenCode',
    skillsDir: '.opencode/skills', // skills/<name>/SKILL.md (agent skills)
    globalSkillsDir: join(home, '.config/opencode/skills'),
    commandsDir: '.opencode/commands', // commands/<name>.md (slash commands)
    globalCommandsDir: join(home, '.config/opencode/commands'),
    useFlatFiles: true, // Commands use flat <name>.md files
    federated: true, // #330: third-party — explicit -a opencode or --all-detected
    detectInstalled: () => existsSync(join(home, '.config/opencode')),
  },
  'claude-code': {
    name: 'claude-code',
    displayName: 'Claude Code',
    skillsDir: '.claude/skills',
    globalSkillsDir: join(claudeHome, 'skills'),
    commandsDir: '.claude/commands',
    globalCommandsDir: join(claudeHome, 'commands'),
    useFlatFiles: true,
    commandsOptIn: true, // Only install commands with --commands flag
    detectInstalled: () => existsSync(claudeHome),
  },
  codex: {
    name: 'codex',
    displayName: 'Codex',
    skillsDir: '.codex/skills',
    globalSkillsDir: join(home, '.codex/skills'),
    commandsDir: '.codex/prompts',
    globalCommandsDir: join(home, '.codex/prompts'),
    useFlatFiles: true,
    detectInstalled: () => existsSync(join(home, '.codex')),
  },
  hermes: {
    name: 'hermes',
    displayName: 'Hermes Agent',
    skillsDir: hermesSkills.relative,
    globalSkillsDir: hermesSkills.absolute,
    detectInstalled: () => existsSync(hermesHome),
  },
  cursor: {
    name: 'cursor',
    displayName: 'Cursor',
    skillsDir: '.cursor/skills',
    globalSkillsDir: join(home, '.cursor/skills'),
    detectInstalled: () => existsSync(join(home, '.cursor')),
  },
  amp: {
    name: 'amp',
    displayName: 'Amp',
    skillsDir: '.agents/skills',
    // `~/.agents/skills` is the AGENTS.md-convention shared store, not a private Amp dir:
    // Vercel's `npx skills` writes skills there and ~20 agents read it directly (only Claude
    // Code gets a symlink). We pointed at `~/.config/agents/skills` instead, which does not
    // exist on any machine checked — so `install -g --agent amp` wrote where nothing reads.
    // Installing here means sharing, so the installer also records what it put there in
    // `~/.agents/.skill-lock.json`; see src/cli/skill-lock.ts for why an unrecorded write
    // is an orphan.
    globalSkillsDir: AGENTS_SKILLS_DIR,
    detectInstalled: () => existsSync(join(home, '.config/amp')) || existsSync(AGENTS_HOME),
  },
  kilo: {
    name: 'kilo',
    displayName: 'Kilo Code',
    // Kilo's own docs (kilo.ai/docs/customize/skills) name `~/.kilo/skills/<name>/SKILL.md`
    // as the global location, and say the user-level `~/.agents/skills` is also discovered
    // by default. `~/.kilocode` is Kilo's *settings* dir and the project-scope prefix; the
    // only source for a GLOBAL `~/.kilocode/skills` is a third-party gist. We had the
    // unverified one, so `install -g -a kilo` wrote where nothing reads — the #506 failure
    // shape again. Project scope keeps `.kilocode/skills`, which the docs do confirm.
    skillsDir: '.kilocode/skills',
    globalSkillsDir: join(home, '.kilo/skills'),
    detectInstalled: () =>
      existsSync(join(home, '.kilo')) || existsSync(join(home, '.kilocode')),
  },
  roo: {
    name: 'roo',
    displayName: 'Roo Code',
    skillsDir: '.roo/skills',
    globalSkillsDir: join(home, '.roo/skills'),
    detectInstalled: () => existsSync(join(home, '.roo')),
  },
  goose: {
    name: 'goose',
    displayName: 'Goose',
    skillsDir: '.goose/skills',
    globalSkillsDir: join(home, '.config/goose/skills'),
    detectInstalled: () => existsSync(join(home, '.config/goose')),
  },
  gemini: {
    name: 'gemini',
    displayName: 'Gemini CLI',
    skillsDir: '.gemini/skills',
    globalSkillsDir: join(home, '.gemini/skills'),
    commandsDir: '.gemini/commands',
    globalCommandsDir: join(home, '.gemini/commands'),
    useFlatFiles: true,
    commandFormat: 'toml',
    detectInstalled: () => geminiCliInstalled(),
  },
  antigravity: {
    name: 'antigravity',
    displayName: 'Antigravity',
    // Measured on Antigravity 2.3.1 (macOS) 2026-11-30. Antigravity ships its own
    // documentation as builtin skills, and `migrate-workflows/SKILL.md` names both
    // destinations in a table: global skills are `~/.gemini/config/skills/<name>/SKILL.md`,
    // workspace skills are `<workspace>/.agents/skills/<name>/SKILL.md` (or `_agents/`).
    // `agy-customizations/docs/skills.md` says the same for the workspace root.
    //
    // Both of our previous values were wrong. `~/.gemini/antigravity/skills` does not
    // exist on a machine with Antigravity installed — the real directories are
    // `~/.gemini/config/skills` (which already held skills put there by other tools),
    // `~/.gemini/antigravity-cli/skills` and the read-only `*/builtin/skills`. And the
    // project dir was `.agent/skills`, singular, which no Antigravity doc mentions.
    // detectInstalled was broken for the same reason: it tested `~/.gemini/antigravity`,
    // a path that does not exist; the app's own dirs are `antigravity-acp`/`antigravity-cli`.
    // This is the #506 shape — we wrote files, reported success, and nothing read them.
    skillsDir: '.agents/skills',
    globalSkillsDir: join(home, '.gemini/config/skills'),
    detectInstalled: () =>
      existsSync(join(home, '.gemini/antigravity-acp')) ||
      existsSync(join(home, '.gemini/antigravity-cli')) ||
      existsSync(join(home, '.gemini/config/skills')),
  },
  copilot: {
    name: 'copilot',
    displayName: 'GitHub Copilot',
    skillsDir: '.github/skills',
    globalSkillsDir: join(home, '.copilot/skills'),
    federated: true, // #330: third-party — explicit -a copilot or --all-detected
    detectInstalled: () => existsSync(join(home, '.copilot')),
  },
  openclaw: {
    name: 'openclaw',
    displayName: 'OpenClaw',
    skillsDir: 'skills',
    globalSkillsDir: join(home, '.openclaw/skills'),
    federated: true, // #330: third-party — explicit -a openclaw or --all-detected
    detectInstalled: () => existsSync(join(home, '.openclaw')),
  },
  droid: {
    name: 'droid',
    displayName: 'Droid',
    skillsDir: '.factory/skills',
    globalSkillsDir: join(home, '.factory/skills'),
    detectInstalled: () => existsSync(join(home, '.factory')),
  },
  windsurf: {
    name: 'windsurf',
    displayName: 'Windsurf',
    skillsDir: '.windsurf/skills',
    globalSkillsDir: join(home, '.codeium/windsurf/skills'),
    detectInstalled: () => windsurfInstalled(),
  },
  cline: {
    name: 'cline',
    displayName: 'Cline',
    skillsDir: '.cline/skills',
    globalSkillsDir: join(home, '.cline/skills'),
    detectInstalled: () => existsSync(join(home, '.cline')),
  },
  aider: {
    name: 'aider',
    displayName: 'Aider',
    skillsDir: '.aider/skills',
    globalSkillsDir: join(home, '.aider/skills'),
    detectInstalled: () => existsSync(join(home, '.aider')),
  },
  continue: {
    name: 'continue',
    displayName: 'Continue',
    skillsDir: '.continue/skills',
    globalSkillsDir: join(home, '.continue/skills'),
    detectInstalled: () => existsSync(join(home, '.continue')),
  },
  zed: {
    name: 'zed',
    displayName: 'Zed',
    // Zed reads skills from EXACTLY two places (zed.dev/docs/ai/skills): the global
    // `~/.agents/skills/` and the worktree's `<worktree>/.agents/skills/`. The docs are
    // explicit that nowhere else is loaded and that a symlink is the only workaround. There
    // is no `~/.zed/skills` — so every `install -g -a zed` we have ever run wrote a
    // directory Zed does not open. Same silent-wrong-place bug as amp (#506) and kilo above.
    skillsDir: '.agents/skills',
    globalSkillsDir: AGENTS_SKILLS_DIR,
    detectInstalled: () =>
      existsSync(join(home, '.zed')) ||
      existsSync(join(home, '.config/zed')) ||
      existsSync(AGENTS_HOME),
  },
  grok: {
    name: 'grok',
    displayName: 'Grok CLI',
    skillsDir: '.grok/skills',
    globalSkillsDir: join(home, '.grok/skills'),
    detectInstalled: () =>
      existsSync(join(home, '.grok')) || grokAvailable(),
  },
  rovo: {
    name: 'rovo',
    displayName: 'Rovo CLI',
    skillsDir: '.agents/skills',
    globalSkillsDir: join(home, '.rovo/skills'),
    federated: true,
    // MCP installers can create ~/.rovo/mcp.json without installing the CLI.
    detectInstalled: () => binaryExists('rovo'),
  },
  thclaws: {
    name: 'thclaws',
    displayName: 'thClaws',
    // Project-scoped install is intentionally out of scope for now — project
    // owners make that decision manually. Only user-global path is supported.
    // skillsDir is kept for the install path resolver but is never written to
    // unless someone passes -g (which is the documented usage).
    skillsDir: '.thclaws/skills',
    globalSkillsDir: join(home, '.config/thclaws/skills'),
    federated: true, // #330: third-party — explicit -a thclaws, --with-thclaws, or --all-detected
    // Detect by binary presence rather than config-dir presence: thClaws may
    // exist on PATH before the user has ever created ~/.config/thclaws.
    detectInstalled: () => thClawsAvailable(),
  },
};

/**
 * Default agents to install to (unless --agent overrides).
 *
 * #330: federated agents (thclaws, opencode, copilot, openclaw) are NOT here —
 * they require explicit opt-in via `-a <name>`, `--with-thclaws`, or
 * `--all-detected`. Only host Anthropic agents auto-install.
 *
 * Original federation contract (#324) shipped thclaws in this list; #330
 * inverts that to make federation install deliberate rather than implicit.
 */
export const defaultAgentNames = ['claude-code', 'codex'];

export function detectInstalledAgents(): string[] {
  return Object.entries(agents)
    .filter(([_, config]) => config.detectInstalled())
    .map(([name]) => name);
}

/**
 * Get default agents to auto-install to.
 *
 * #330: filters federated agents OUT of the auto-detect set. They remain
 * available via explicit `-a <name>` or `--with-<name>` / `--all-detected`.
 */
export function getDefaultAgents(): string[] {
  const installed = detectInstalledAgents();
  // Exclude federated agents — they're opt-in only
  const nonFederated = installed.filter(
    (a) => !agents[a as AgentType]?.federated
  );
  const defaults = defaultAgentNames.filter((a) => nonFederated.includes(a));
  return defaults.length > 0 ? defaults : nonFederated;
}

export function getAgentNames(): string[] {
  return Object.keys(agents);
}
