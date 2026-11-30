/**
 * Claude Code's transcript directory name for a working directory (#490).
 *
 * Claude Code stores a session under `<config dir>/projects/<key>/<uuid>.jsonl`, where the
 * key is the cwd with certain characters replaced by `-`. Getting the rule wrong does not
 * raise: the lookup simply finds nothing, and every caller reports "no sessions" for a
 * directory full of them.
 *
 * The rule, read off 2,738 real keys in a live projects dir rather than guessed:
 *
 *   | input            | key                 | evidence                                  |
 *   |------------------|---------------------|-------------------------------------------|
 *   | leading `/`      | leading `-`         | every key starts with `-`                 |
 *   | `/`              | `-`                 | `-opt-Code-github-com-...`                |
 *   | `.`              | `-`                 | `/Users/beta/.herdr/...` -> `-Users-beta--herdr-...` |
 *   | `_`              | **kept**            | `-home-floodboy-00_mz_forwarder` (15 such keys) |
 *   | upper case       | **kept**            | `-home-alpha-Code-github-com-Arkkra-Co-...` |
 *
 * The `_` row is why this is a whitelist and not `[^A-Za-z0-9-]`. A catch-all also maps
 * `_` to `-`, which silently breaks every path containing one — on this machine's data
 * that is 15 directories, all of which worked before the "generalisation".
 *
 * Space is mapped because a contributor hit it as a real failure (#522): a cwd like
 * `/Users/x/My Code/web` found no transcript. No key in the sample proves the space case
 * either way, so it is treated as a separator like `/` and `.`, and said so here rather
 * than presented as measured.
 *
 * Windows (`C:\Users\...`) is #490's other half: `\` and `:` are mapped for the same
 * reason, and are likewise unverified against a real Windows key. If a Windows user
 * reports a miss, that is the line to fix — with their key pasted in.
 */
const SEPARATORS = /[/.\\: \t]/g;

export function encodeProjectDir(cwd: string): string {
  return '-' + cwd.replace(/^\//, '').replace(SEPARATORS, '-');
}

/** Best-effort inverse, for display only: `-` became `/`, `.`, space or `\` and the
 *  original is not recoverable. Trims the home prefix when it matches. */
export function decodeProjectDir(key: string, home: string): string {
  const homeKey = encodeProjectDir(home);
  let name = key;
  if (name.startsWith(homeKey)) name = name.slice(homeKey.length);
  return name.replace(/^-+/, '').replace(/-/g, '/');
}
