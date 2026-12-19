// fsd-session.mjs — lifecycle of each role's session (F3.2, T3.2.1). Each role has one conversation: $FSD_STATE/dispatch/sessions.json
// ({ <role>: { sessionId, active } }) keeps the id of its current session.
// How claude 2.1.322 behaves (F0.2, fase0.md): --bg picks the id (ignores --session-id) and prints it ("backgrounded · <id>");
// --resume with flags creates a copy that carries the history, with a new id; without flags, the session starts with the options it
// saved in the role's home. Here every turn passes the fixed root flags (the role does not change its own profile, F4.1), so each turn
// is a copy with the whole conversation and the new id is saved. A live session (idle or working) also makes a copy: idle → stop
// first; working → the task waits for the end of the turn.
//   status({ agents, stored, hookState })   { <role>: { state: 'working'|'idle'|'off', id?, sessionId? } } for decide()
//   planStart / planTurn / planStop / planBoot   the argv of the claude calls (pure); the runner runs them and reads the id from the output
//   bgId(output)   the short id that --bg printed
// State: on = the role's session shows in `claude agents --json` (by sessionId), with pid or status (isLive); working/idle = the hook (fsd-session-hook).
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const CFG = JSON.parse(readFileSync(join(ROOT, 'agents.json'), 'utf8'));
export const ROLES = Object.keys(CFG.agents);
const stDir = () => join(process.env.FSD_STATE || join(process.env.HOME || '', '.config', 'fsd-agents'), 'dispatch');
export const loadStored = () => {
  try {
    return JSON.parse(readFileSync(join(stDir(), 'sessions.json'), 'utf8'));
  } catch {
    return {};
  }
};
export function saveStored(s) {
  mkdirSync(stDir(), { recursive: true });
  const f = join(stDir(), 'sessions.json'),
    tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(s, null, 1) + '\n');
  renameSync(tmp, f);
}

/**
 * Saves only this role's entry: the author's fsd-stop and the supervisor write at the same time, and one writing the whole
 * file would erase the conversation the other opened.
 * @param {string} role the role.
 * @param {object} entry the role's entry ({ sessionId, active, ... }).
 * @returns {void}
 */
export function saveRole(role, entry) {
  const all = loadStored();
  all[role] = entry;
  saveStored(all);
}

// In the container (E2, FSD_SESSION_VIA=sudo) the supervisor runs as fsd-dispatch and talks to each role's session only through the
// fsd-session-exec wrapper, as the role: claude's native supervisor is per uid. Validation R2: fsd-dispatch's gather and fsd-session use
// the same liveAgents(), otherwise the supervisor saw only the sessions of its own uid (none) and every role was off.
export const via = () => process.env.FSD_SESSION_VIA === 'sudo';
/**
 * Runs the fsd-session-exec wrapper as a role's user (`sudo -n -u fsd-<role>`), the only way the supervisor reaches that
 * role's sessions in the container (see {@link via}).
 * @param {string} role The role whose user runs the wrapper.
 * @param {...string} args The wrapper's arguments (verb and its arguments).
 * @returns {import('node:child_process').SpawnSyncReturns<string>} The spawnSync result, as text (buffer up to 256 MB: the
 *   transcript goes over 1 MB).
 */
export const sx = (role, ...args) =>
  spawnSync('sudo', ['-n', '-u', `fsd-${role}`, '/usr/local/sbin/fsd-session-exec', ...args], {
    encoding: 'utf8',
    maxBuffer: 256 << 20,
  }); // the transcript goes over 1 MB
/**
 * Lists the live claude sessions (`claude agents --json`); in the container, those of every role through the wrapper.
 * @param {{ claude?: string, cwd?: string }} [opts] the claude binary and the folder to run it in.
 * @returns {object[]} the sessions as claude lists them.
 * @throws {Error} when the list cannot be read.
 */
export function liveAgents({ claude = process.env.FSD_CLAUDE || 'claude', cwd } = {}) {
  // Without the list there is no way to say a role is off: "no session" by mistake would open a copy of one that is working.
  const parse = (r, who) => {
    let v;
    if (r.status === 0) {
      try {
        v = JSON.parse(r.stdout || '[]');
      } catch {}
    }
    if (!Array.isArray(v)) {
      throw new Error(
        `could not read the sessions${who}: ${(r.stderr || r.stdout || r.error?.code || `exit ${r.status}`).trim().split('\n')[0].slice(0, 160)}`,
      );
    }
    return v;
  };
  return via()
    ? ROLES.flatMap((r) => parse(sx(r, 'agents'), ` of ${r}`))
    : parse(spawnSync(claude, ['agents', '--json'], { encoding: 'utf8', ...(cwd ? { cwd } : {}) }), '');
}

export const stopSession = (role, id, { claude = process.env.FSD_CLAUDE || 'claude' } = {}) =>
  via() ? sx(role, 'stop', id) : spawnSync(claude, ['stop', id], { encoding: 'utf8' });

/**
 * The transcript of a conversation, as text. In the container, through the role's wrapper; outside it, from claude's projects.
 * @param {string} role the role that owns the conversation.
 * @param {string} sessionId the conversation id.
 * @returns {string} the JSONL transcript, or '' when there is none.
 */
export function transcript(role, sessionId) {
  if (!sessionId) {
    return '';
  }
  if (via()) {
    const r = sx(role, 'transcript', sessionId);
    return r.status === 0 ? r.stdout || '' : '';
  }
  const base = join(process.env.CLAUDE_CONFIG_DIR || join(process.env.HOME || '', '.claude'), 'projects');
  try {
    for (const d of readdirSync(base)) {
      try {
        return readFileSync(join(base, d, `${sessionId}.jsonl`), 'utf8');
      } catch {}
    }
  } catch {}
  return '';
}

// The claude daemon retires an idle session (60 min) and exits; if it stopped in "blocked", the record stays and `agents --json` keeps
// listing the row with no pid and no status. That row is an off session: stop on it always fails, and the turn would never open.
export const isLive = (a) => a?.pid != null || a?.status != null;
export function status({ agents = [], stored = {}, hookState = () => null }) {
  const out = {};
  for (const r of ROLES) {
    const sid = stored[r]?.sessionId;
    const live = sid && agents.find((a) => a.sessionId === sid && a.kind === 'background' && isLive(a));
    if (!live) {
      out[r] = { state: 'off', ...(sid ? { sessionId: sid } : {}) };
      continue;
    }
    out[r] = { state: hookState(r)?.state === 'working' ? 'working' : 'idle', id: live.id, sessionId: sid };
  }
  return out;
}
// Fixed flags of the role's session (study §4, piece 3). The mode and the profile settings come in E4 (F4.1); here they are configurable.
// Flags of the role's session (T4.1.2; same as fsd-session-exec's): bypass (D6), only the profile settings, owned by root (team hooks +
// the role, with worktree.bgIsolation "none" and the env block), no other settings source.
export const profileSettings = (role) => `/etc/fsd/profiles/${role}/settings.json`;
export function baseArgs(role, { settings = profileSettings(role) } = {}) {
  return [
    '--bg',
    '--name',
    role,
    '--permission-mode',
    'bypassPermissions',
    '--setting-sources',
    'local',
    '--settings',
    settings,
    '--append-system-prompt-file',
    settings.replace(/settings\.json$/, 'system.md'),
  ];
}
export function planStart(role, prompt, { stored = {}, opts } = {}) {
  const sid = stored[role]?.sessionId;
  return [
    {
      argv: [...baseArgs(role, opts), ...(sid ? ['--resume', sid] : []), prompt],
      sessionId: '$OUT',
      ...(sid ? { from: sid } : {}),
    },
  ];
}
export const bgId = (out) => /backgrounded · ([0-9a-f]{6,16})/.exec(String(out || ''))?.[1] || null;
/**
 * Plans a turn: idle → stop + resume (the conversation goes on in the copy, with the old session off); off → resume/start;
 * working → refused.
 * @param {string} role the role.
 * @param {string} prompt the text of the turn.
 * @param {{ st?: object, stored?: object, opts?: object }} [ctx] the role's current state, the stored sessions and the flag options.
 * @returns {{ refused?: string, steps?: object[] }} the refusal, or the claude calls to run.
 */
export function planTurn(role, prompt, { st, stored = {}, opts } = {}) {
  if (st?.state === 'working') {
    return { refused: `${role} is working: --resume would create a copy; the task waits for the end of the turn` };
  }
  const stop = st?.state === 'idle' && st.id ? [{ argv: ['stop', st.id] }] : [];
  return { steps: [...stop, ...planStart(role, prompt, { stored, opts })] };
}
export const planStop = (role, { st }) => (st?.id ? [{ argv: ['stop', st.id] }] : []);
/**
 * After a restart (respawn --all only takes live sessions): each active role that is off and was cut in the middle of a turn comes
 * back by id, with a notice. An idle one waits: the next task already resumes the conversation, and waking it for nothing rereads
 * the whole context (costly).
 * @param {{ stored?: object, st?: object, opts?: object, interrupted?: (role: string) => boolean }} [ctx] the stored sessions, the
 *   current state, the flag options and the test for a cut turn.
 * @returns {Array<{ role: string, steps: object[] }>} the roles to wake and their claude calls.
 */
export function planBoot({ stored = {}, st = {}, opts, interrupted = () => true } = {}) {
  return ROLES.filter((r) => stored[r]?.active && st[r]?.state === 'off' && stored[r].sessionId && interrupted(r)).map(
    (r) => ({
      role: r,
      steps: planStart(
        r,
        '[fsd] Session woken after a container restart. Follow the task card and the inbox; nothing new arrived.',
        { stored, opts },
      ),
    }),
  );
}
