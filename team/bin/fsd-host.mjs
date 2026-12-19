// fsd-host.mjs — the author's commands, from their machine or from inside the container (SPEC 1.9 of the native migration). The team state belongs to
// fsd-dispatch (0700): from the machine, the command re-runs itself through docker exec; in the container, root switches user. Arguments go as a list.
//   where(env)                   'local' | 'host' | 'root' | 'closed' (inside the container, a user without access)
//   command(user, argv, { tty, env, cwd }, w)   the full argv to run argv as the container user
//   runAs(user, argv, o)         runs it and returns the spawnSync result
//   relay(name, o)               outside the right place: re-runs the command and exits with its code; in the right place it does nothing
// FSD_CONTAINER: the container name (default fsd). FSD_DOCKER: the docker binary (tests). FSD_HOST_MARK and FSD_HOST_USER: tests.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { userInfo } from 'node:os';

export const TEAM_BIN = '/srv/fsd/team/bin',
  STATE_ROOT = '/var/lib/fsd-state';
export const container = () => process.env.FSD_CONTAINER || 'fsd';
const docker = () => process.env.FSD_DOCKER || 'docker';
/**
 * Where this command runs.
 * @param {NodeJS.ProcessEnv} [env] The environment.
 * @param {{ mark?: string, user?: string }} [o] `mark`: the path that exists only inside the container; `user`: the current user.
 * @returns {'local' | 'host' | 'root' | 'closed'} `local` (role session, supervisor, tests or a team user), `host` (the author's
 *   machine), `root` (root in the container) or `closed` (a container user without access).
 */
export function where(
  env = process.env,
  { mark = env.FSD_HOST_MARK || STATE_ROOT, user = env.FSD_HOST_USER || userInfo().username } = {},
) {
  if (env.FSD_STATE || env.FSD_STATE_ROOT) {
    return 'local';
  } // role session, supervisor, tests
  if (!existsSync(mark)) {
    return 'host';
  }
  return user === 'root' ? 'root' : user.startsWith('fsd-') ? 'local' : 'closed';
}
/**
 * The supervisor's environment: the same as the fsd-dispatch service (fsd-svc). `FSD_NOTIFY_FROM=author`: the author
 * speaks, not the supervisor. {@link relay} uses it by default to re-run a command as fsd-dispatch.
 * @returns {Record<string, string>} A new object with the variables to pass to the command (HOME, FSD_STATE, FSD_REPO, …).
 */
export const supervisorEnv = () => ({
  HOME: '/home/fsd-dispatch',
  FSD_STATE: '/home/fsd-dispatch/.config/fsd-agents',
  FSD_REPO: '/srv/fsd/repo',
  FSD_RUNNER: 'session',
  FSD_SESSION_VIA: 'sudo',
  FSD_STATE_ROOT: STATE_ROOT,
  FSD_NOTIFY_FROM: 'author',
});
// The environment of a role's session (fsd-session-exec), for a shell or command as that role.
export const roleEnv = (role) => ({
  HOME: `/home/fsd-${role}`,
  FSD_AGENT: role,
  FSD_RUNNER: 'session',
  FSD_TEAM: '/srv/fsd/team',
  FSD_REPO: `/home/fsd-${role}/repo`,
  FSD_STATE: `${STATE_ROOT}/${role}`,
  FSD_STATE_ROOT: STATE_ROOT,
  PATH: `${TEAM_BIN}:/usr/local/bin:/usr/bin:/bin`,
  GIT_CONFIG_GLOBAL: `/etc/fsd/profiles/${role}/gitconfig`,
  GIT_TERMINAL_PROMPT: '0',
  GIT_EDITOR: 'true',
});
export function command(user, argv, { tty = false, env = {}, cwd } = {}, w = where()) {
  const e = Object.entries(env);
  if (w === 'host') {
    return [
      docker(),
      'exec',
      ...(tty ? ['-it'] : ['-i']),
      '-u',
      user,
      ...(cwd ? ['-w', cwd] : []),
      ...e.flatMap(([k, v]) => ['-e', `${k}=${v}`]),
      container(),
      ...argv,
    ];
  }
  return ['runuser', '-u', user, '--', 'env', ...(cwd ? ['-C', cwd] : []), ...e.map(([k, v]) => `${k}=${v}`), ...argv];
}
/** The message for a container user who cannot read the team state. */
export const CLOSED =
  'only root and the team users read its state: run it from your machine, or in the container as root';
/**
 * Runs argv as a container user (docker exec from the machine, runuser inside the container).
 * @param {string} user The container user.
 * @param {string[]} argv The command and its arguments.
 * @param {{ tty?: boolean, env?: Record<string, string>, cwd?: string, inherit?: boolean }} [o] Options of `command`; `inherit`
 *   passes the terminal through.
 * @returns {{ status: number | null, stdout: string, stderr: string }} The spawnSync result; status 4 when it cannot run.
 */
export function runAs(user, argv, o = {}) {
  const w = where();
  if (w === 'closed') {
    return { status: 4, stdout: '', stderr: CLOSED };
  }
  const [c, ...a] = command(user, argv, o, w);
  const r = spawnSync(c, a, {
    encoding: 'utf8',
    maxBuffer: 256 << 20,
    stdio: o.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  });
  // docker answers 1 (container stopped or missing) and 125 to 127 with the reason on stderr; without docker, ENOENT.
  if (r.error) {
    return {
      status: 4,
      stdout: '',
      stderr:
        /** @type {NodeJS.ErrnoException} */ (r.error).code === 'ENOENT'
          ? `${c} not found on this machine`
          : /** @type {NodeJS.ErrnoException} */ (r.error).code,
    };
  }
  return r;
}
export const dockerDown = (r) =>
  /No such container|is not running|Cannot connect to the Docker daemon/i.test(`${r.stderr || ''}`);
/**
 * Outside the right place, re-runs the command as the supervisor (or another user) and exits with its code; in the right place it returns.
 * @param {string} name The file name in team/bin.
 * @param {{ user?: string, env?: Record<string, string>, args?: string[] }} [o] The user, the environment and the arguments.
 * @returns {void} Returns only when the command already runs in the right place.
 */
export function relay(name, { user = 'fsd-dispatch', env = supervisorEnv(), args = process.argv.slice(2) } = {}) {
  if (where() === 'local') {
    return;
  }
  const tty = !!(process.stdin.isTTY && process.stdout.isTTY);
  if (where() === 'closed') {
    console.error(`${name}: ${CLOSED}`);
    process.exit(4);
  }
  const probe = where() === 'host' ? runAs(user, ['true']) : { status: 0 };
  if (probe.status !== 0) {
    console.error(
      `${name}: the container ${container()} does not answer (${
        dockerDown(probe)
          ? 'stopped or missing'
          : String(probe.stderr || '')
              .trim()
              .split('\n')[0] || `exit ${probe.status}`
      }); start it with docker start ${container()}`,
    );
    process.exit(4);
  }
  const r = runAs(user, [...(name.endsWith('.mjs') ? ['node'] : []), `${TEAM_BIN}/${name}`, ...args], {
    env,
    tty,
    inherit: true,
  }); // a module is not executable
  if (r.stderr) {
    console.error(`${name}: ${r.stderr}`);
  }
  process.exit(r.status ?? 4);
}
