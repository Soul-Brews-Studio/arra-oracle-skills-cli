#!/usr/bin/env bun

// Build-time define for compiled binaries
declare const IS_COMPILED: boolean;

// No runtime check any more: this CLI runs on node as well as Bun.
//
// It used to refuse node outright — "requires Bun runtime", exit 1 — and that was honest
// at the time: Bun.file/Bun.write/Bun.spawnSync, a static `import { $ } from 'bun'`, and
// `import.meta.path` were all on the startup path. They are gone (src/cli/fs-portable.ts
// holds the replacements, fs-utils.ts reaches for Bun.$ only when it is really Bun), so
// the guard would now reject a runtime that works, and `npx arra-oracle-skills` is the
// whole point of removing it. The shell fast paths still prefer Bun when it is present.

import { program } from 'commander';
import pkg from '../../package.json' with { type: 'json' };

import { registerInstall } from './commands/install.js';
import { registerInit } from './commands/init.js';
import { registerUninstall } from './commands/uninstall.js';
import { registerSelect } from './commands/select.js';
import { registerAgents } from './commands/agents.js';
import { registerList } from './commands/list.js';
import { registerProfiles } from './commands/profiles.js';
import { registerAbout } from './commands/about.js';
import { registerAwaken } from './commands/awaken.js';
import { registerXray } from './commands/xray.js';
import { registerShortcut } from './commands/shortcut.js';
import { registerContacts } from './commands/contacts.js';
import { registerDeprecate } from './commands/deprecate.js';

const VERSION = pkg.version;

program
  .name('arra-oracle-skills')
  .description('Install Oracle skills to Claude Code, OpenCode, Cursor, and 11+ AI coding agents')
  .version(VERSION);

// Register all commands (agents first — most useful for discovery)
registerAgents(program);
registerInstall(program, VERSION);
registerInit(program, VERSION);
registerUninstall(program, VERSION);
registerSelect(program, VERSION);
registerList(program);
registerProfiles(program);
registerAbout(program, VERSION);
registerAwaken(program, VERSION);
registerXray(program, VERSION);
registerShortcut(program);
registerContacts(program);
registerDeprecate(program);

program.parse();
