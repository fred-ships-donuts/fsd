// fsd-session-preflight.mjs — before starting a role's session (F4.1, T4.1.3): refuses without the team hooks, without ai-memory,
// without login, without the ai-memory token in a file or with the ai-memory tunnel closed. Each failure comes with its reason. 0 tokens: reads files, `claude auth status` and a port.
//   requiredHooks · hooksMissing(settingsFiles) · check({ settingsFiles, claude, home, probe }) → [reasons]
import { realpathSync } from 'node:fs';
import { readFileSync, existsSync, accessSync, constants } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { connect } from 'node:net';

/**
 * Hooks a new role session needs, by event, as command names that must appear in its settings: inbox and card
 * (fsd-session-hook), end of turn and contract (Stop), context guard.
 */
export const requiredHooks = {
  PostToolUse: ['fsd-session-hook', 'fsd-context-guard'],
  UserPromptSubmit: ['fsd-session-hook'],
  SessionStart: ['fsd-session-hook'],
  Stop: ['fsd-session-hook'],
};
const cmds = (files) => {
  const out = {};
  for (const f of files) {
    let j = null;
    try {
      j = JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      continue;
    }
    for (const [ev, list] of Object.entries(j.hooks || {})) {
      for (const x of list) {
        for (const h of x.hooks || []) {
          (out[ev] ||= []).push(String(h.command || ''));
        }
      }
    }
  }
  return out;
};
/**
 * The required hooks the settings files do not have.
 * @param {string[]} files the settings.json files of the session.
 * @returns {string[]} one `<event>: <hook>` per missing hook, plus `ai-memory: no hook` when no hook calls ai-memory.
 */
export function hooksMissing(files) {
  const have = cmds(files);
  const miss = [];
  for (const [ev, names] of Object.entries(requiredHooks)) {
    for (const n of names) {
      if (!(have[ev] || []).some((c) => c.includes(n))) {
        miss.push(`${ev}: ${n}`);
      }
    }
  }
  if (
    !Object.values(have)
      .flat()
      .some((c) => /ai-memory/.test(c))
  ) {
    miss.push('ai-memory: no hook');
  }
  return miss;
}
/**
 * The ai-memory binary and port, taken from the hook command itself.
 * @param {string[]} files the settings.json files of the session.
 * @param {string} home the HOME that replaces $HOME and ~.
 * @returns {{ bin: string, port: number, tokenFile: string|null }|null} the binary, the port and the token file, or null without
 *   an ai-memory hook.
 */
export function aiMemoryOf(files, home) {
  const c = Object.values(cmds(files))
    .flat()
    .find((x) => /ai-memory/.test(x));
  if (!c) {
    return null;
  }
  const bin = c.split(/\s+/)[0].replace(/^\$HOME|^~/, home);
  const port = Number(/--server-url\s+\S*:(\d+)/.exec(c)?.[1] || 0);
  // T2.5.2: without --auth-token in the command, the hook authenticates through <data_dir>/auth-token (argv is readable by every uid).
  const dataDir = (/--data-dir\s+(\S+)/.exec(c)?.[1] || '$HOME/.local/share/ai-memory').replace(/^\$HOME|^~/, home);
  return { bin, port, tokenFile: /--auth-token\b/.test(c) ? null : `${dataDir}/auth-token` };
}
const readable = (f) => {
  try {
    return readFileSync(f, 'utf8').trim() !== '';
  } catch {
    return false;
  }
};
export const portOpen = (port, host = '127.0.0.1', ms = 1500) =>
  new Promise((res) => {
    const s = connect({ port, host });
    const t = setTimeout(() => {
      s.destroy();
      res(false);
    }, ms);
    s.on('connect', () => {
      clearTimeout(t);
      s.end();
      res(true);
    });
    s.on('error', () => {
      clearTimeout(t);
      res(false);
    });
  });
// T0.2.3 (F0.2): claude 2.1.322 has no onFailure; a hook whose script does not exist lets the tool through (the guard would open).
// Each hook command with a path ($FSD_TEAM/…, $HOME/…, /…) must exist and be executable; bare names (node, rtk) are in PATH.
const TEAM_DIR = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
export function hookScriptsMissing(files, { home = process.env.HOME, team = process.env.FSD_TEAM || TEAM_DIR } = {}) {
  const out = new Set();
  for (const c of Object.values(cmds(files)).flat()) {
    const exe = c.trim().split(/\s+/)[0] || '';
    if (!exe.includes('/')) {
      continue;
    }
    const p = exe.replace(/^\$\{?HOME\}?|^~/, home || '').replace(/^\$\{?FSD_TEAM\}?/, team || '');
    if (p.includes('$')) {
      out.add(exe);
      continue;
    }
    try {
      accessSync(p, constants.X_OK);
    } catch {
      out.add(p);
    }
  }
  return [...out];
}
/**
 * Checks that a role's session can start.
 * @param {{ settingsFiles: string[], claude?: string, home?: string, team?: string, probe?: (port: number) => Promise<boolean> }} opts
 *   the settings files, the claude binary, HOME, the team folder and the port probe.
 * @returns {Promise<string[]>} the reasons it cannot start; empty when it can.
 */
export async function check({
  settingsFiles,
  claude = 'claude',
  home = process.env.HOME,
  team = process.env.FSD_TEAM || TEAM_DIR,
  probe = portOpen,
}) {
  const why = [];
  for (const m of hooksMissing(settingsFiles)) {
    why.push(`missing hook (${m})`);
  }
  for (const p of hookScriptsMissing(settingsFiles, { home, team })) {
    if (!/ai-memory\/ai-memory$/.test(p)) {
      why.push(`hook script missing (${p})`);
    }
  }
  const aim = aiMemoryOf(settingsFiles, home);
  if (aim && !existsSync(aim.bin)) {
    why.push(`ai-memory not installed (${aim.bin})`);
  }
  if (aim?.tokenFile && !readable(aim.tokenFile)) {
    why.push(`no ai-memory token (${aim.tokenFile})`);
  }
  if (aim?.port && !(await probe(aim.port))) {
    why.push(`ai-memory tunnel closed (127.0.0.1:${aim.port})`);
  }
  let auth = null;
  try {
    auth = JSON.parse(spawnSync(claude, ['auth', 'status'], { encoding: 'utf8', timeout: 20000 }).stdout || 'null');
  } catch {}
  if (!auth?.loggedIn) {
    why.push('claude not logged in (claude auth status: loggedIn false)');
  }
  return why;
}
// CLI (the fsd-session-exec wrapper calls it as the role): node fsd-session-preflight.mjs <settings…> → reasons; exit 1 if any.
import { fileURLToPath } from 'node:url';
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const why = await check({
    settingsFiles: process.argv.slice(2),
    claude: process.env.FSD_PREFLIGHT_CLAUDE || 'claude',
  });
  if (why.length) {
    console.log(`the session does not start:\n${why.map((w) => `- ${w}`).join('\n')}`);
    process.exit(1);
  }
}
