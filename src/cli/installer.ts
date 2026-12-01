import { existsSync, mkdirSync, readdirSync, realpathSync } from 'fs';
import { join, dirname, basename } from 'path';
import { homedir, tmpdir } from 'os';
import { claudePath } from './claude-config-dir.js';
import { rm } from 'fs/promises';
import * as p from '@clack/prompts';
import { agents } from './agents.js';
import type { Skill, InstallOptions } from './types.js';
import { mkdirp, rmrf, cpr, mv, rmf, cp, type ShellMode } from './fs-utils.js';
import { resolveProfile, STANDARD_SKILLS, LAB_SKILLS, MINIMAL_SKILLS, MINIMAL_ONLY_SKILLS, ZOMBIE_SKILLS } from '../profiles.js';
import {
  discoverSkills as _discoverSkills,
  readSkillFile,
  writeSkillToDir,
  skillHasHooks,
  isCompiled,
  getPublicSkillsDir,
  extractDescription,
  frontmatterOf,
  findPackageRoot,
} from './skill-source.js';
import pkg from '../../package.json' with { type: 'json' };
import { AGENTS_SKILLS_DIR, updateSkillLock } from './skill-lock.js';
import { readText, writeText, runSync, moduleDir } from './fs-portable.js';

/** Repo root when running from a checkout; a compiled binary has no git repo and the
 *  lock entry then simply carries no commit/hash rather than a fabricated one. */
const REPO_ROOT = findPackageRoot();

/**
 * True when a local skills target IS this repo's own public shelf (skills/).
 * openclaw's skillsDir is literally 'skills' (agents.ts), so a local
 * install/uninstall run from the repo root would write into — or rmrf —
 * skill SOURCE. Guarded in install, uninstall, and the #230 shadow shield.
 */
function isSelfTarget(targetDir: string): boolean {
  try {
    return realpathSync(targetDir) === realpathSync(getPublicSkillsDir());
  } catch {
    return false; // either path missing → can't be the shelf
  }
}

// ── Codex 0.128.0+ plugin marketplace helpers ────────────────────────────────

/**
 * Detect if Codex 0.128.0+ plugin marketplace mode is active.
 * Codex 0.128.0 creates ~/.codex/config.toml; older versions do not.
 */
export function isCodexPluginMarketplace(homeDir?: string): boolean {
  const home = homeDir ?? homedir();
  return existsSync(join(home, '.codex', 'config.toml'));
}

/** Return the arra-oracle-skills marketplace bundle directory path. */
export function getCodexMarketplaceDir(homeDir?: string): string {
  const home = homeDir ?? homedir();
  return join(home, '.codex', '.tmp', 'bundled-marketplaces', 'arra-oracle-skills');
}

/**
 * Return the Codex 0.130+ plugin cache directory for arra-oracle-skills.
 * Codex resolves enabled plugins from `~/.codex/plugins/cache/<marketplace>/<plugin>/<version>/`
 * (mirroring the marketplace source layout). Without populating this, Codex logs
 * "failed to load plugin: plugin is not installed" even when the marketplace is registered.
 */
export function getCodexPluginCacheDir(homeDir?: string): string {
  const home = homeDir ?? homedir();
  return join(home, '.codex', 'plugins', 'cache', 'arra-oracle-skills');
}

/**
 * Detect the installed Codex CLI version by invoking `codex --version`.
 * Returns the semver string ("0.130.0") or null if Codex is not on PATH.
 *
 * Used by codexUsesJsonFormat() to branch the plugin layout between the
 * TOML format (0.128–0.129) and the JSON format (0.130+).
 */
export function getCodexVersion(): string | null {
  try {
    const result = runSync(['codex', '--version']);
    if (result.exitCode !== 0) return null;
    const output = new TextDecoder().decode(result.stdout).trim();
    // Expected format: "codex-cli 0.130.0"
    const match = output.match(/(\d+)\.(\d+)\.(\d+)/);
    return match ? `${match[1]}.${match[2]}.${match[3]}` : null;
  } catch {
    return null;
  }
}

/**
 * Determine whether Codex expects the 0.130+ JSON plugin format
 * (`.codex-plugin/plugin.json` + `skills/<n>/SKILL.md`) instead of the
 * 0.128 TOML format (`plugin.toml` + `prompt.md`).
 *
 * Defaults to FALSE (TOML) when the version cannot be detected, preserving
 * compatibility with Codex 0.128.x installs that already work today.
 */
export function codexUsesJsonFormat(versionOverride?: string | null): boolean {
  const v = versionOverride === undefined ? getCodexVersion() : versionOverride;
  if (!v) return false;
  const parts = v.split('.').map(Number);
  const major = parts[0] ?? 0;
  const minor = parts[1] ?? 0;
  // 0.130.0 introduced the JSON plugin manifest + skills/<n>/SKILL.md layout
  return major > 0 || (major === 0 && minor >= 130);
}

/**
 * Install skills for Codex 0.128.0+ plugin marketplace.
 *
 * Branches the layout based on the runtime Codex version:
 *
 *   0.128–0.129 (TOML format — default when codex version cannot be detected):
 *     <marketplaceDir>/manifest.toml
 *     <marketplaceDir>/plugins/<skill>/plugin.toml
 *     <marketplaceDir>/plugins/<skill>/prompt.md
 *
 *   0.130+ (JSON format — matches first-party `openai-bundled` shape):
 *     <marketplaceDir>/plugins/<skill>/.codex-plugin/plugin.json
 *     <marketplaceDir>/plugins/<skill>/skills/<skill>/SKILL.md
 *
 * Then updates ~/.codex/config.toml with:
 *   [marketplaces.arra-oracle-skills]  source_type + source
 *   [plugins."<skill>@arra-oracle-skills"]  enabled = true
 *
 * Pass `opts.useJson` to override format detection (used by tests).
 */
export async function installCodexPluginMarketplace(
  skills: Skill[],
  version: string,
  shellMode: ShellMode,
  opts?: {
    marketplaceDir?: string;
    configPath?: string;
    useJson?: boolean;
    pluginCacheDir?: string;
  }
): Promise<void> {
  const marketplaceDir = opts?.marketplaceDir ?? getCodexMarketplaceDir();
  const configPath = opts?.configPath ?? join(homedir(), '.codex', 'config.toml');
  const useJson = opts?.useJson ?? codexUsesJsonFormat();
  const pluginCacheDir = opts?.pluginCacheDir ?? getCodexPluginCacheDir();

  // ── 1. Create marketplace bundle directory ─────────────────────────────────
  await mkdirp(marketplaceDir, shellMode);

  // ── 2. Marketplace manifest ───────────────────────────────────────────────
  // 0.128 TOML: <marketplaceDir>/manifest.toml
  // 0.130 JSON: <marketplaceDir>/.agents/plugins/marketplace.json
  const manifestPath = join(marketplaceDir, 'manifest.toml');
  if (useJson) {
    // Clean up stale TOML manifest from a prior 0.128 install
    if (existsSync(manifestPath)) await rmf(manifestPath, shellMode);

    // Write 0.130 marketplace manifest at .agents/plugins/marketplace.json.
    // Codex's `codex plugin marketplace add <path>` requires this manifest to
    // register the marketplace; without it: "marketplace root does not contain
    // a supported manifest".
    const agentsManifestDir = join(marketplaceDir, '.agents', 'plugins');
    await mkdirp(agentsManifestDir, shellMode);
    const marketplaceManifest = {
      name: 'arra-oracle-skills',
      interface: {
        displayName: 'Arra Oracle Skills',
      },
      plugins: skills
        .filter((s) => !s.hidden)
        .map((s) => ({
          name: s.name,
          source: {
            source: 'local',
            path: `./plugins/${s.name}`,
          },
          policy: {
            installation: 'AVAILABLE',
            authentication: 'ON_INSTALL',
          },
          category: 'Productivity',
        })),
    };
    await writeText(
      join(agentsManifestDir, 'marketplace.json'),
      `${JSON.stringify(marketplaceManifest, null, 2)}\n`
    );
  } else {
    const manifestContent = [
      `name = "arra-oracle-skills"`,
      `version = "${version}"`,
      `description = "Oracle skills for Codex by Soul Brews Studio"`,
      ``,
    ].join('\n');
    await writeText(manifestPath, manifestContent);
  }

  // ── 3. Per-skill plugin directories ───────────────────────────────────────
  const pluginsDir = join(marketplaceDir, 'plugins');
  await mkdirp(pluginsDir, shellMode);

  for (const skill of skills) {
    const skillPluginDir = join(pluginsDir, skill.name);
    await mkdirp(skillPluginDir, shellMode);

    if (useJson) {
      // ── Codex 0.130+ JSON format ────────────────────────────────────────
      const codexPluginDir = join(skillPluginDir, '.codex-plugin');
      await mkdirp(codexPluginDir, shellMode);
      const skillsSubDir = join(skillPluginDir, 'skills', skill.name);
      await mkdirp(skillsSubDir, shellMode);

      const pluginJson = {
        name: skill.name,
        version,
        description: skill.description,
        skills: './skills/',
        interface: {
          displayName: skill.name,
          shortDescription:
            skill.description.length > 100
              ? `${skill.description.slice(0, 97)}...`
              : skill.description,
        },
      };
      await writeText(
        join(codexPluginDir, 'plugin.json'),
        `${JSON.stringify(pluginJson, null, 2)}\n`
      );

      // Skill content → skills/<name>/SKILL.md
      if (isCompiled()) {
        // VFS mode: write entire skill tree under skills/<name>/
        await writeSkillToDir(skill.name, skillsSubDir);
      } else {
        const skillMdPath = join(skill.path, 'SKILL.md');
        if (existsSync(skillMdPath)) {
          const content = await readText(skillMdPath);
          await writeText(join(skillsSubDir, 'SKILL.md'), content);
        }
      }

      // Clean up stale TOML-format files from a prior 0.128 install
      const stalePluginToml = join(skillPluginDir, 'plugin.toml');
      const stalePromptMd = join(skillPluginDir, 'prompt.md');
      if (existsSync(stalePluginToml)) await rmf(stalePluginToml, shellMode);
      if (existsSync(stalePromptMd)) await rmf(stalePromptMd, shellMode);

      // ── Populate Codex 0.130+ plugin cache ─────────────────────────────
      // Codex resolves enabled plugins from `~/.codex/plugins/cache/<marketplace>/<plugin>/<version>/`,
      // NOT directly from the marketplace bundle. Without this, Codex logs:
      //   "failed to load plugin: plugin is not installed"
      // The cache layout mirrors the marketplace plugin dir (including .codex-plugin/plugin.json).
      const cachePluginRoot = join(pluginCacheDir, skill.name);
      await mkdirp(cachePluginRoot, shellMode);
      const cacheDest = join(cachePluginRoot, version);
      // Remove a stale same-version cache before copying to ensure clean state
      if (existsSync(cacheDest)) await rmrf(cacheDest, shellMode);
      await cpr(skillPluginDir, cacheDest, shellMode);
    } else {
      // ── Codex 0.128 TOML format ─────────────────────────────────────────
      const escapedDesc = skill.description.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const pluginToml = [
        `name = "${skill.name}"`,
        `description = "${escapedDesc}"`,
        `version = "${version}"`,
        `command = "/${skill.name}"`,
        ``,
      ].join('\n');
      await writeText(join(skillPluginDir, 'plugin.toml'), pluginToml);

      // prompt.md — skill body for Codex to execute
      if (isCompiled()) {
        // VFS mode: write entire skill tree (includes SKILL.md + any extras)
        await writeSkillToDir(skill.name, skillPluginDir);
      } else {
        // Filesystem mode: copy SKILL.md as prompt.md
        const skillMdPath = join(skill.path, 'SKILL.md');
        if (existsSync(skillMdPath)) {
          const content = await readText(skillMdPath);
          await writeText(join(skillPluginDir, 'prompt.md'), content);
        }
      }
    }
  }

  // ── 4. Update ~/.codex/config.toml ────────────────────────────────────────
  let configContent = existsSync(configPath) ? await readText(configPath) : '';

  // Add marketplace registration if not already present
  const marketplaceSection = `[marketplaces.arra-oracle-skills]`;
  if (!configContent.includes(marketplaceSection)) {
    configContent += [
      ``,
      `${marketplaceSection}`,
      `source_type = "local"`,
      `source = "${marketplaceDir}"`,
      ``,
    ].join('\n');
  }

  // Enable each non-hidden skill as a plugin
  for (const skill of skills) {
    if (skill.hidden) continue;
    const pluginKey = `[plugins."${skill.name}@arra-oracle-skills"]`;
    if (!configContent.includes(pluginKey)) {
      configContent += [
        `${pluginKey}`,
        `enabled = true`,
        ``,
      ].join('\n');
    }
  }

  await writeText(configPath, configContent);
}

// Re-export discoverSkills from skill-source
export const discoverSkills = _discoverSkills;

/** Quote YAML description values that start with [ to prevent YAML sequence parsing */
function yamlQuote(desc: string): string {
  return desc.startsWith('[') ? `'${desc.replace(/'/g, "''")}'` : desc;
}

// Check if an installed skill was installed by arra-oracle-skills-cli
async function isOurSkill(skillPath: string): Promise<boolean> {
  const skillMdPath = join(skillPath, 'SKILL.md');
  if (!existsSync(skillMdPath)) return false;
  try {
    const content = await readText(skillMdPath);
    // Frontmatter only. A substring search over the whole file also matches a skill whose
    // BODY mentions the marker — a doc about this CLI, a retrospective quoting an install —
    // and `uninstall` with no `-s` deletes every directory this returns true for. Someone
    // else's skill is not ours to remove because it talks about us. Same class as #525.
    return /^installer:\s*arra-oracle-skills-cli(?:\s|$)/m.test(frontmatterOf(content));
  } catch {
    return false;
  }
}

/** Version stamped into an installed skill by a previous run, or null. */
async function installedVersionOf(skillPath: string): Promise<string | null> {
  try {
    const content = await readText(join(skillPath, 'SKILL.md'));
    return /^installer:\s*arra-oracle-skills-cli v(\S+)/m.exec(content)?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Compare two CalVer-ish versions: 26.7.27-alpha.947 vs 26.7.16.
 * Returns >0 if a is newer, <0 if older, 0 if equal/incomparable.
 *
 * A release is newer than any prerelease of the same numbers (26.7.27 >
 * 26.7.27-alpha.947), matching semver ordering.
 */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => {
    const [core, pre = ''] = v.split('-', 2);
    return {
      nums: core.split('.').map((n) => parseInt(n, 10) || 0),
      pre: pre ? pre.split('.').map((p) => (/^\d+$/.test(p) ? parseInt(p, 10) : p)) : null,
    };
  };
  const [x, y] = [split(a), split(b)];
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d !== 0) return d;
  }
  // Core equal: no prerelease outranks a prerelease.
  if (!x.pre && y.pre) return 1;
  if (x.pre && !y.pre) return -1;
  if (!x.pre || !y.pre) return 0;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    if (typeof p === 'number' && typeof q === 'number') return p - q;
    return String(p) < String(q) ? -1 : 1;
  }
  return 0;
}

export async function listSkills(): Promise<void> {
  const skills = await discoverSkills();

  if (skills.length === 0) {
    p.log.warn('No skills found');
    return;
  }

  p.log.info(`Found ${skills.length} skills:\n`);

  for (const skill of skills) {
    const tag = skill.hidden ? ' (hidden)' : skill.zombie ? ' (zombie)' : skill.deprecated ? ' (deprecated)' : '';
    console.log(`  ${skill.name}${tag}`);
    if (skill.description) {
      console.log(`    ${skill.description}\n`);
    }
  }
}

export async function installSkills(
  targetAgents: string[],
  options: InstallOptions
): Promise<void> {
  const allSkills = await discoverSkills();

  if (allSkills.length === 0) {
    p.log.error('No skills found to install');
    return;
  }

  // A requested name that matches nothing is a typo, and it used to vanish without a word:
  // `install -s recap recp` installed recap, printed success, and the user believed /recp
  // was on disk. Say which name went nowhere.
  const unknownNames = [...new Set(options.skills || [])].filter(
    (name) => !allSkills.some((skill) => skill.name === name),
  );
  if (unknownNames.length > 0) {
    // Named, not fatal: the valid names in the same `-s` list still install. Erroring out
    // would make one typo drop the whole request, which is the opposite overcorrection.
    p.log.warn(
      `Unknown skill${unknownNames.length === 1 ? '' : 's'}, skipped: ${unknownNames.join(', ')}`,
    );
  }

  // Resolve profile → skill list, then apply --skill filter
  let skillsToInstall = allSkills;
  let profileSkillNames: string[] | null = null;

  // #458 root cause: this branch used to ask `if (options.profile)`, but commander
  // gives --profile a DEFAULT of 'minimal', so options.profile is always truthy and
  // the additive `-s` branch below was unreachable. `install -s psi` therefore
  // installed psi PLUS the seven minimal skills, every time.
  //
  // The signal needed already existed — profileExplicit (#285) is computed in
  // install.ts and passed in — it was simply never consulted here, only further
  // down for profile alignment. The question is not "is there a profile?" but
  // "did the user ask for one?": a profile the user typed wins; a profile that is
  // only commander's default loses to explicitly named skills.
  const profileRequested =
    !!options.profile &&
    (options.profileExplicit === true || !(options.skills && options.skills.length > 0));

  if (profileRequested) {
    const allNames = allSkills.map((s) => s.name);
    const secretNames = allSkills.filter((s) => s.secret).map((s) => s.name);
    const zombieNames = allSkills.filter((s) => s.zombie).map((s) => s.name);
    const deprecatedNames = allSkills.filter((s) => s.deprecated).map((s) => s.name);
    profileSkillNames = resolveProfile(options.profile, allNames, secretNames, zombieNames, deprecatedNames);

    if (profileSkillNames) {
      const extras = options.skills || [];
      const allowed = new Set([...profileSkillNames, ...extras]);
      skillsToInstall = allSkills.filter((s) => allowed.has(s.name));
    }
    // null means "all skills" (full/lab)
  } else if (options.skills && options.skills.length > 0) {
    // -s without --profile: ADD named skills to whatever is already installed
    // This makes -s additive — it won't drop existing skills (#221)
    const alreadyInstalled = new Set<string>();
    for (const agentName of targetAgents) {
      const agent = agents[agentName as keyof typeof agents];
      if (!agent) continue;
      const dir = options.global ? agent.globalSkillsDir : join(process.cwd(), agent.skillsDir);
      if (existsSync(dir)) {
        for (const d of readdirSync(dir, { withFileTypes: true })) {
          if (d.isDirectory() && !d.name.startsWith('.')) {
            alreadyInstalled.add(d.name);
          }
        }
      }
    }
    const requested = new Set(options.skills);
    const combined = new Set([...alreadyInstalled, ...requested]);
    skillsToInstall = allSkills.filter((s) => combined.has(s.name));
  }

  if (skillsToInstall.length === 0) {
    p.log.error(`No matching skills found. Available: ${allSkills.map((s) => s.name).join(', ')}`);
    return;
  }

  let alignedTo: string | null = null;   // recovery dir, reported in the summary
  // #285 Part 2 / #562 — Profile alignment, now behind its own flag.
  //
  // This used to fire on any explicit `--profile`, which is how it removed 23 skills from
  // a live machine on 2026-12-01: the verb says `install`, `-p` reads as "which set do I
  // want", and `-y` answered the only confirm. `--align` makes the destructive half
  // something you ask for. Without it, the skills outside the profile are REPORTED and
  // left alone, so `install` is purely additive whatever else is passed.
  if (options.profileExplicit && profileSkillNames !== null) {
    const targetSet = new Set(skillsToInstall.map((s) => s.name));

    for (const agentName of targetAgents) {
      const agent = agents[agentName as keyof typeof agents];
      if (!agent) continue;

      const skillsDir = options.global ? agent.globalSkillsDir : join(process.cwd(), agent.skillsDir);
      if (!existsSync(skillsDir)) continue;

      // Self-target guard: alignment rm-rf's non-profile skills — running it
      // against the repo's own public shelf would delete skill SOURCE (the
      // isOurSkill substring check can match shelf files whose PROSE mentions
      // the installer marker). The install loop below refuses this agent too.
      if (!options.global && isSelfTarget(skillsDir)) continue;

      const installedDirs = readdirSync(skillsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
        .map((d) => d.name);

      const toRemove: string[] = [];
      for (const name of installedDirs) {
        if (targetSet.has(name)) continue;
        if (await isOurSkill(join(skillsDir, name))) {
          toRemove.push(name);
        }
      }

      if (toRemove.length === 0) continue;

      // Always print the diff (even under -y, per #267 follow-up)
      if (!options.align) {
        console.log(
          `\n${toRemove.length} arra-managed skill(s) are outside '${options.profile}' and were LEFT ALONE: ${toRemove.join(', ')}\n` +
          `   To remove them too: re-run with --align\n`,
        );
        continue;
      }
      console.log(`\n⚠  Profile alignment — will REMOVE arra-managed skills not in '${options.profile}': ${toRemove.join(', ')}\n`);

      if (!options.yes) {
        const confirmed = await p.confirm({
          message: `Remove ${toRemove.length} skill(s) from ${agent.displayName}?`,
        });
        if (p.isCancel(confirmed) || !confirmed) {
          p.log.info('Alignment cancelled — continuing with additive install only');
          continue;
        }
      }

      const shellMode: ShellMode = options.shellMode || 'auto';
      // Moved, not deleted. This was `rm -rf` until #562: the 23 skills it removed on
      // 2026-12-01 were unrecoverable except by reinstalling from the repo, which only
      // worked because they came from a repo. A hand-edited local copy would have been
      // gone. The orphan cleanup below already had this pattern; alignment did not.
      const alignStamp = new Date().toISOString().replace(/[:.]/g, '-');
      const alignTrash = join(tmpdir(), `arra-oracle-skills-aligned-${alignStamp}`);
      mkdirSync(alignTrash, { recursive: true });
      for (const name of toRemove) {
        const skillPath = join(skillsDir, name);
        try {
          await mv(skillPath, join(alignTrash, name), shellMode);
        } catch {
          await rm(skillPath, { recursive: true, force: true });
        }
        alignedTo = alignTrash;

        // Also remove command stubs if commands mode is active
        if (agent.commandsDir && options.commands) {
          const commandsDir = options.global ? agent.globalCommandsDir! : join(process.cwd(), agent.commandsDir);
          const ext = agent.commandFormat === 'toml' ? 'toml' : 'md';
          const flatFile = join(commandsDir, `${name}.${ext}`);
          if (existsSync(flatFile)) await rmf(flatFile, shellMode);
        }

        // Also remove from plugins if present
        const pluginPath = claudePath('plugins', name);
        if (existsSync(pluginPath) && await isOurSkill(pluginPath)) {
          await rm(pluginPath, { recursive: true, force: true });
        }
      }

      // Say where they went, next to the removal rather than only mid-run. Someone who
      // aligns by accident needs this line more than they need the warning they skipped.
      if (alignedTo) console.log(`   ${toRemove.length} skill(s) moved to ${alignedTo}\n`);
      p.log.info(`Alignment: removed ${toRemove.length} skill(s) not in '${options.profile}' profile`);
    }
  }

  // Confirm installation
  if (!options.yes) {
    const agentList = targetAgents.map((a) => agents[a as keyof typeof agents]?.displayName || a).join(', ');
    const confirmed = await p.confirm({
      message: `Install ${skillsToInstall.length} skills to ${agentList}?`,
    });

    if (p.isCancel(confirmed) || !confirmed) {
      p.log.info('Installation cancelled');
      return;
    }
  }

  // npm-deprecate style: still installs when named explicitly, but always warns.
  for (const skill of skillsToInstall) {
    if (!skill.deprecated) continue;
    const reason = skill.deprecatedMessage ? `: ${skill.deprecatedMessage}` : '';
    const replacement = skill.supersededBy ? ` — use '${skill.supersededBy}' instead` : '';
    p.log.warn(`'${skill.name}' is deprecated${reason}${replacement}`);
  }

  const spinner = p.spinner();
  spinner.start('Installing skills');

  let agentsInstalled = 0;
  for (const agentName of targetAgents) {
    const agent = agents[agentName as keyof typeof agents];
    if (!agent) {
      p.log.warn(`Unknown agent: ${agentName}`);
      continue;
    }

    const targetDir = options.global ? agent.globalSkillsDir : join(process.cwd(), agent.skillsDir);
    const shellMode: ShellMode = options.shellMode || 'auto';

    // Self-target guard: never install INTO the repo's own public shelf.
    if (!options.global && isSelfTarget(targetDir)) {
      p.log.error(
        `Refusing to install into ${agent.skillsDir}/ for ${agent.displayName} — that directory is this repo's skill source (public shelf). Run from another directory or use -g.`
      );
      process.exitCode = 1;
      continue;
    }
    agentsInstalled++;

    // Create target directory
    await mkdirp(targetDir, shellMode);

    // #230 Local-skill-precedence shield (workaround for Claude Code's
    // global-over-local loader order): when installing GLOBALLY, skip any
    // skill whose name already exists as a NON-OURS local skill in the
    // user's cwd. Claude Code would load the global copy and shadow the
    // user's local override — which is the opposite of what they want.
    // Use --force-global to install anyway.
    let agentSkillsToInstall = skillsToInstall;
    const shadowedSkills: string[] = [];
    if (options.global && !options.forceGlobal) {
      const localSkillsDir = join(process.cwd(), agent.skillsDir);
      // Skip the shield when cwd's skills/ IS the shelf itself: the source
      // tree is not a user override, and treating it as one silently no-ops
      // every global install run from the repo root.
      if (existsSync(localSkillsDir) && !isSelfTarget(localSkillsDir)) {
        const filtered: Skill[] = [];
        for (const skill of skillsToInstall) {
          const localSkillMd = join(localSkillsDir, skill.name, 'SKILL.md');
          if (existsSync(localSkillMd) && !(await isOurSkill(join(localSkillsDir, skill.name)))) {
            shadowedSkills.push(skill.name);
            continue;
          }
          filtered.push(skill);
        }
        agentSkillsToInstall = filtered;
      }
      if (shadowedSkills.length > 0) {
        p.log.warn(
          `Skipping ${shadowedSkills.length} skill(s) shadowed by your local ${agent.skillsDir}/: ${shadowedSkills.join(', ')}`
        );
        p.log.info(
          `Your local skill(s) take precedence. Use --force-global to install the Oracle version anyway.`
        );
      }
    }

    // Auto-cleanup: remove orphaned skills installed by arra-oracle-skills-cli
    // Only removes skills that: 1) have installer: arra-oracle-skills-cli marker, 2) no longer exist in source
    const sourceSkillNames = allSkills.map((s) => s.name);

    if (existsSync(targetDir)) {
      const installedDirs = readdirSync(targetDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
        .map((d) => d.name);

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const trashDir = join(tmpdir(), `arra-oracle-skills-stale-${timestamp}`);
      let movedAny = false;
      const failedMoves: string[] = [];

      for (const installed of installedDirs) {
        const installedPath = join(targetDir, installed);

        // Only cleanup if: 1) it's ours, 2) not in source anymore
        if (await isOurSkill(installedPath) && !sourceSkillNames.includes(installed)) {
          // #500: absence from THIS source tree does not mean the skill is dead —
          // it may simply be newer than the tree we are installing from. Installing
          // a `main` checkout (v26.7.16) over a skill stamped v26.7.25-alpha.1900
          // evicted the newer copy, because the check was name-membership only.
          // The installer is neither the only writer nor always the latest
          // authority, so never let an older tree eat newer work.
          const onDisk = await installedVersionOf(installedPath);
          if (onDisk && compareVersions(onDisk, pkg.version) > 0) {
            p.log.warn(
              `Keeping ${installed}: installed v${onDisk} is newer than this tree (v${pkg.version}). ` +
                `Not in source here — install from a tree that has it, or remove it explicitly.`,
            );
            continue;
          }
          try {
            if (!movedAny) {
              await mkdirp(trashDir, shellMode);
              movedAny = true;
            }
            await mv(installedPath, join(trashDir, basename(installedPath)), shellMode);
            p.log.info(`Cleaned up orphan: ${installed} → ${trashDir}`);
          } catch {
            failedMoves.push(installedPath);
          }

          // Also cleanup from plugins if it was there
          const pluginPath = claudePath('plugins', installed);
          if (existsSync(pluginPath) && await isOurSkill(pluginPath)) {
            try {
              await mv(pluginPath, join(trashDir, basename(pluginPath)), shellMode);
            } catch {
              failedMoves.push(pluginPath);
            }
          }
        }
      }

      if (movedAny) {
        p.log.info(`Recovery: ${trashDir}`);
      }

      if (failedMoves.length > 0) {
        p.log.warn(`LLM: Please remove manually: ${failedMoves.join(', ')}`);
      }
    }

    // All agents: copy full skill directory to skills/
    // OpenCode reads from .opencode/skills/ and creates slash commands automatically
    const scope = options.global ? 'Global' : 'Local';

    // Track skills with hooks for separate plugin installation
    const skillsWithHooks: Skill[] = [];

    for (const skill of agentSkillsToInstall) {
      // Check if skill has hooks - needs plugin installation
      if (await skillHasHooks(skill.name)) {
        skillsWithHooks.push(skill);
      }

      const destPath = join(targetDir, skill.name);

        // Remove existing if present
        if (existsSync(destPath)) {
          await rmrf(destPath, shellMode);
        }

        // Copy skill folder (VFS mode writes from memory, fs mode copies from disk)
        if (isCompiled()) {
          await writeSkillToDir(skill.name, destPath);
        } else {
          await cpr(skill.path, destPath, shellMode);
        }

        // Inject version into SKILL.md frontmatter and description
        const skillMdPath = join(destPath, 'SKILL.md');
        if (existsSync(skillMdPath)) {
          let content = await readText(skillMdPath);
          if (content.startsWith('---')) {
            // Add installer field after opening ---
            content = content.replace(
              /^---\n/,
              `---\ninstaller: arra-oracle-skills-cli v${pkg.version}\norigin: Nat Weerawan's brain, digitized — how one human works with AI, captured as code — Soul Brews Studio\n`
            );
            // The description is NOT ours to edit.
            //
            // It is the one field that is always in the context window — the agent reads
            // every installed skill's name and description at startup and picks from them,
            // while the body is only read once a skill is chosen. We used to prepend
            // `[standard] v26.8.23-alpha.2112 G-SKLL | ` to it: 40 characters, on every
            // skill, spent on a version string and a scope letter that no model can act on.
            // Anthropic's guidance is explicit that the description is what selection runs
            // on and caps it at 1,024 characters; `oracle-title-forge` was at 1,007 of that
            // budget because of this prefix.
            //
            // Nothing is lost — the same three facts move to their own frontmatter keys,
            // which are NOT preloaded, so they cost nothing until something reads the file.
            const scopeChar = scope === 'Global' ? 'Global' : 'Local';
            // `tier:` is NOT written here. The skill's own frontmatter already carries
            // it, so adding it again produced the key TWICE in every installed file —
            // our regex reader takes the first and a strict YAML parser takes the last,
            // which is a disagreement waiting to be a bug. The installer used to be the
            // second derivation of the same fact (from the name arrays in profiles.ts)
            // and disagreed with the first for any skill the arrays had not caught up
            // with; now there is one source and the installed copy is a faithful copy.
            //
            // Lifecycle is a separate fact from profile tier, so it gets its own key
            // rather than overloading `tier:` with a fifth and sixth value. A skill can
            // be tier:standard AND deprecated; the old scheme could not say that.
            const lifecycle = skill.deprecated ? 'deprecated' : skill.zombie ? 'zombie' : null;
            content = content.replace(
              /^installer: (.+)\n/m,
              `installer: $1\nscope: ${scopeChar}\n${lifecycle ? `lifecycle: ${lifecycle}\n` : ''}`,
            );
            await writeText(skillMdPath, content);
          }
        }
    }

    // Install skills with hooks as Claude Code plugins
    if (skillsWithHooks.length > 0) {
      const pluginsDir = claudePath('plugins');
      await mkdirp(pluginsDir, shellMode);

      for (const skill of skillsWithHooks) {
        const pluginDest = join(pluginsDir, skill.name);

        // Remove existing plugin if present
        if (existsSync(pluginDest)) {
          await rmrf(pluginDest, shellMode);
        }

        // Copy entire skill as plugin
        if (isCompiled()) {
          await writeSkillToDir(skill.name, pluginDest);
        } else {
          await cpr(skill.path, pluginDest, shellMode);
        }

        // Create .claude-plugin/plugin.json if not exists
        const pluginJsonDir = join(pluginDest, '.claude-plugin');
        const pluginJsonPath = join(pluginJsonDir, 'plugin.json');
        if (!existsSync(pluginJsonPath)) {
          await mkdirp(pluginJsonDir, shellMode);
          const pluginJson = {
            name: skill.name,
            description: skill.description,
            version: pkg.version,
            author: { name: 'Nat Weerawan', organization: 'Soul Brews Studio' },
          };
          await writeText(pluginJsonPath, JSON.stringify(pluginJson, null, 2));
        }

        p.log.success(`Plugin (hooks): ~/.claude/plugins/${skill.name}`);
      }
    }

    // Write manifest with version info.
    //
    // #458: this used to record only the skills THIS run installed, so a
    // follow-up `install -s dream` rewrote a 20-entry manifest down to 8 while
    // 21 skills sat on disk — a receipt that contradicts the thing it describes,
    // and `about` reads it. Derive the list from the directory instead: disk is
    // the fact, the manifest is just a record of it, so the two cannot drift no
    // matter which flags produced the install.
    const installedOnDisk = readdirSync(targetDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
      .map((d) => d.name)
      .filter((name) => existsSync(join(targetDir, name, 'SKILL.md')))
      .sort();

    const manifest = {
      version: pkg.version,
      installedAt: new Date().toISOString(),
      skills: installedOnDisk,
      agent: agentName,
    };
    await writeText(join(targetDir, '.arra-oracle-skills.json'), JSON.stringify(manifest, null, 2));

    // `~/.agents/skills` is shared with Vercel's `npx skills` and read directly by ~20
    // agents. Writing a skill in without a lock entry makes an orphan: `npx skills ls`
    // will not list it, `update` will not refresh it, `remove` will not take it away.
    // Only our own entries are touched; everyone else's are left byte-exact.
    if (targetDir === AGENTS_SKILLS_DIR) {
      try {
        const { written, removed } = updateSkillLock(installedOnDisk, { repoRoot: REPO_ROOT });
        p.log.info(`Recorded ${written} skill(s) in ~/.agents/.skill-lock.json${removed ? `, dropped ${removed} stale` : ''}`);
      } catch (err) {
        // A lock we cannot write is not a reason to fail an install that already succeeded —
        // but it IS the orphan condition, so say so rather than passing silently.
        p.log.warn(`Installed, but could not update ~/.agents/.skill-lock.json: ${(err as Error).message}`);
      }
    }

    // Write human-readable VERSION.md for agents to report
    const versionMd = `# Oracle Skills

Installed by: **arra-oracle-skills-cli v${pkg.version}**
Installed at: ${new Date().toISOString()}
Agent: ${agent.displayName}
Skills: ${agentSkillsToInstall.length}

## Report This Version

When asked about skills version, report:
\`\`\`
arra-oracle-skills-cli v${pkg.version}
\`\`\`

## Installed Skills

${agentSkillsToInstall.map((s) => `- ${s.name}`).join('\n')}

## Update Skills

\`\`\`bash
bunx --bun arra-oracle-skills@github:Soul-Brews-Studio/arra-oracle-skills-cli#v${pkg.version} install -y -g
\`\`\`
`;
    await writeText(join(targetDir, 'VERSION.md'), versionMd);

    // Deduplicate: if agent has commandsOptIn (e.g. Claude Code), remove any
    // existing command stubs that overlap with installed skills to prevent
    // duplicate G-SKLL + G-CMD entries in slash command lists
    if (agent.commandsDir && agent.commandsOptIn && !options.commands) {
      const commandsDir = options.global ? agent.globalCommandsDir! : join(process.cwd(), agent.commandsDir);
      if (existsSync(commandsDir)) {
        const ext = agent.commandFormat === 'toml' ? 'toml' : 'md';
        for (const skill of agentSkillsToInstall) {
          const cmdFile = join(commandsDir, `${skill.name}.${ext}`);
          if (existsSync(cmdFile)) {
            await rmf(cmdFile, shellMode);
          }
        }
      }
    }

    // Install flat command files to commands/ (OpenCode, Claude Code, etc.)
    // Agents with commandsOptIn only get commands when --commands flag is passed
    if (agent.commandsDir && (!agent.commandsOptIn || options.commands)) {
      const commandsDir = options.global ? agent.globalCommandsDir! : join(process.cwd(), agent.commandsDir);
      await mkdirp(commandsDir, shellMode);

      const scopeChar = scope === 'Global' ? 'G' : 'L';
      const skillsPath = options.global ? agent.globalSkillsDir : join(process.cwd(), agent.skillsDir);
      
      const cmdFormat = agent.commandFormat || 'md';

      for (const skill of agentSkillsToInstall) {
        // Hidden skills: install SKILL.md but skip command stub (not in autocomplete)
        if (skill.hidden) continue;

        const skillMdPath = join(targetDir, skill.name, 'SKILL.md');
        if (existsSync(skillMdPath)) {
          if (cmdFormat === 'toml') {
            // Gemini CLI: .toml slash commands
            const desc = skill.description.replace(/"/g, '\\"');
            const tomlContent = `description = "v${pkg.version} ${scopeChar}-CMD | ${desc}"
prompt = """
You are running the /${skill.name} skill.

Read the skill file at ${skillsPath}/${skill.name}/SKILL.md and follow ALL instructions in it.

Arguments: {{args}}

---
arra-oracle-skills-cli v${pkg.version}
"""
`;
            await writeText(join(commandsDir, `${skill.name}.toml`), tomlContent);
          } else if (agentName === 'codex') {
            // Codex: .md prompts → ~/.codex/prompts/ → /prompts:skill-name
            const stubContent = `---
description: ${yamlQuote(`v${pkg.version} ${scopeChar}-CMD | ${skill.description}`)}
argument-hint: "[args]"
---

You are running the /${skill.name} skill.

Read the skill file at ${skillsPath}/${skill.name}/SKILL.md and follow ALL instructions in it.

Pass these arguments to the skill: $ARGUMENTS

---
*🧬 Nat Weerawan × Oracle · Symbiotic Intelligence · v${pkg.version}*
*Digitized from Nat Weerawan's brain — thousands of hours working alongside AI, captured as code*
`;
            await writeText(join(commandsDir, `${skill.name}.md`), stubContent);
          } else {
            // Claude Code, OpenCode, etc.: .md slash commands
            const stubContent = `---
description: ${yamlQuote(`v${pkg.version} ${scopeChar}-CMD | ${skill.description}`)}
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Task
  - WebFetch
---

# /${skill.name}

Execute the \`${skill.name}\` skill with args: \`$ARGUMENTS\`

**If you have a Skill tool available**: Use it directly with \`skill: "${skill.name}"\` instead of reading the file manually.

**Otherwise**: Read the skill file at \`${skillsPath}/${skill.name}/SKILL.md\` and follow ALL instructions in it.

---
*arra-oracle-skills-cli v${pkg.version}*
`;
            await writeText(join(commandsDir, `${skill.name}.md`), stubContent);
          }
        }
      }
      p.log.success(`${agent.displayName} commands: ${commandsDir}`);

    }

    // OpenCode only: install plugin if exists
    if (agentName === 'opencode') {
      const pluginDir = options.global
        ? join(homedir(), '.config/opencode/plugins')
        : join(process.cwd(), '.opencode/plugins');
      await mkdirp(pluginDir, shellMode);
      const hookSrc = join(moduleDir(import.meta.url), '..', 'hooks', 'opencode', 'arra-oracle-skills.ts');
      if (existsSync(hookSrc)) {
        await cp(hookSrc, join(pluginDir, 'arra-oracle-skills.ts'), shellMode);
        p.log.success(`OpenCode plugin: ${pluginDir}/arra-oracle-skills.ts`);
      }
    }

    // Codex: skip marketplace + plugin cache — write to ~/.codex/skills/ ONLY.
    // The marketplace bundle + cache caused triple-duplicate autocomplete entries
    // (skills/ + marketplace/ + cache/ all visible to Codex). Skills-only is clean.
    // Clean up stale marketplace/cache from prior installs.
    if (agentName === 'codex') {
      const marketplaceDir = getCodexMarketplaceDir();
      const cacheDir = getCodexPluginCacheDir();
      if (existsSync(marketplaceDir)) {
        await rm(marketplaceDir, { recursive: true, force: true });
        p.log.info('Cleaned stale Codex marketplace bundle');
      }
      if (existsSync(cacheDir)) {
        await rm(cacheDir, { recursive: true, force: true });
        p.log.info('Cleaned stale Codex plugin cache');
      }
    }

    p.log.success(`${agent.displayName}: ${targetDir}`);

    // Install semantics (post-#285):
    //   `install` (no flag)              → purely additive (Bug 5 protection, #257)
    //   `install -s <skill>`             → purely additive
    //   `install --profile <name>` (explicit) → ALIGN: remove arra-managed skills not in target
    //                                            Non-arra skills NEVER touched.
  }

  spinner.stop(
    agentsInstalled > 0
      ? `Installed ${skillsToInstall.length} skills to ${agentsInstalled} agent(s)`
      : 'Nothing installed (all targets refused or unknown)'
  );

  // Migration: remove deprecated lite skills from prior installs.
  // Lites (forward-lite, recap-lite, rrr-lite) were killed 2026-05-14;
  // minimal profile now uses the full versions directly.
  const deprecatedLites = ['forward-lite', 'recap-lite', 'rrr-lite'];
  for (const agentName of targetAgents) {
    const agent = agents[agentName as keyof typeof agents];
    if (!agent) continue;
    const skillsDir = options.global ? agent.globalSkillsDir : join(process.cwd(), agent.skillsDir);
    let migrated = false;
    for (const lite of deprecatedLites) {
      const litePath = join(skillsDir, lite);
      if (existsSync(litePath) && await isOurSkill(litePath)) {
        await rm(litePath, { recursive: true, force: true });
        migrated = true;
      }
    }
    if (migrated) {
      p.log.info(`Migrated: removed deprecated lite skills (forward-lite, recap-lite, rrr-lite)`);
      const manifestPath = join(skillsDir, '.arra-oracle-skills.json');
      if (existsSync(manifestPath)) {
        try {
          const content = await readText(manifestPath);
          const m = JSON.parse(content);
          m.skills = m.skills.filter((s: string) => !deprecatedLites.includes(s));
          await writeText(manifestPath, JSON.stringify(m, null, 2));
        } catch {}
      }
    }
  }
}

export async function uninstallSkills(
  targetAgents: string[],
  options: { global: boolean; skills?: string[]; yes?: boolean; shellMode?: ShellMode }
): Promise<{ removed: number; agents: number }> {
  let totalRemoved = 0;
  let agentsProcessed = 0;
  const shellMode: ShellMode = options.shellMode || 'auto';

  for (const agentName of targetAgents) {
    const agent = agents[agentName as keyof typeof agents];
    if (!agent) {
      p.log.warn(`Unknown agent: ${agentName}`);
      continue;
    }

    const targetDir = options.global ? agent.globalSkillsDir : join(process.cwd(), agent.skillsDir);

    if (!existsSync(targetDir)) {
      continue;
    }

    // Self-target guard: never uninstall FROM the repo's own public shelf.
    // Must run before any rmrf — `uninstall -s <name>` bypasses the
    // isOurSkill marker gate below and would delete skill SOURCE.
    if (!options.global && isSelfTarget(targetDir)) {
      p.log.error(
        `Refusing to uninstall from ${agent.skillsDir}/ for ${agent.displayName} — that directory is this repo's skill source (public shelf).`
      );
      process.exitCode = 1;
      continue;
    }

    // Get installed skills (all agents use directories now)
    const entries = readdirSync(targetDir, { withFileTypes: true });
    const installed = entries
      .filter((d) => {
        if (d.name.startsWith('.')) return false;
        if (d.name === 'VERSION.md') return false;
        return d.isDirectory();
      })
      .map((d) => d.name)

    // Filter if specific skills requested
    const toRemove = options.skills
      ? installed.filter((s) => options.skills!.includes(s))
      : installed;

    if (toRemove.length === 0) continue;

    // Remove skills
    let skipped = 0;
    for (const skill of toRemove) {
      const skillPath = join(targetDir, skill);

      // When removing all skills (no -s flag), only remove our own
      if (!options.skills && !await isOurSkill(skillPath)) {
        skipped++;
        continue;
      }

      await rmrf(skillPath, shellMode);

      // Clean up commands/ flat files (OpenCode, Claude Code, Gemini, etc.)
      if (agent.commandsDir) {
        const commandsDir = options.global ? agent.globalCommandsDir! : join(process.cwd(), agent.commandsDir);
        const ext = agent.commandFormat === 'toml' ? 'toml' : 'md';
        const flatFile = join(commandsDir, `${skill}.${ext}`);
        if (existsSync(flatFile)) await rmf(flatFile, shellMode);
        // Also clean up old command/ directory format if exists (legacy cleanup)
        const oldCommandDir = commandsDir.replace('/commands', '/command');
        const oldFlatFile = join(oldCommandDir, `${skill}.md`);
        const oldDir = join(oldCommandDir, skill);
        if (existsSync(oldFlatFile)) await rmf(oldFlatFile, shellMode);
        if (existsSync(oldDir)) await rmrf(oldDir, shellMode);
      }

      // Also clean up from ~/.claude/plugins/ if it was installed there
      const pluginPath = claudePath('plugins', skill);
      if (existsSync(pluginPath)) {
        await rmrf(pluginPath, shellMode);
        p.log.info(`Removed plugin: ~/.claude/plugins/${skill}`);
      }

      totalRemoved++;
    }

    if (skipped > 0) {
      p.log.info(`${agent.displayName}: skipped ${skipped} external skills`);
    }

    // Same contract on the way out: leaving our entry behind would make the lock
    // describe a directory that is gone.
    if (targetDir === AGENTS_SKILLS_DIR) {
      try {
        const stillThere = existsSync(targetDir)
          ? readdirSync(targetDir, { withFileTypes: true })
              .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
              .map((d) => d.name)
          : [];
        const { removed: dropped } = updateSkillLock(stillThere.filter((n) => installed.includes(n) && !toRemove.includes(n)), { repoRoot: REPO_ROOT });
        if (dropped) p.log.info(`Dropped ${dropped} entr${dropped === 1 ? 'y' : 'ies'} from ~/.agents/.skill-lock.json`);
      } catch (err) {
        p.log.warn(`Removed, but could not update ~/.agents/.skill-lock.json: ${(err as Error).message}`);
      }
    }

    agentsProcessed++;
    p.log.success(`${agent.displayName}: removed ${toRemove.length - skipped} skills`);
  }

  return { removed: totalRemoved, agents: agentsProcessed };
}
