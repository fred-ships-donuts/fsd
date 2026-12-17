// fsd-host.mjs — os comandos do autor, da máquina dele ou de dentro do container (SPEC 1.9 da migração nativa). O estado do time é do
// fsd-dispatch (0700): da máquina, o comando se reexecuta por docker exec; no container, o root troca de usuário. Argumentos vão como lista.
//   where(env)                   'local' | 'host' | 'root' | 'closed' (dentro do container, usuário sem acesso)
//   command(user, argv, { tty, env, cwd }, w)   o argv completo para rodar argv como o usuário do container
//   runAs(user, argv, o)         roda e devolve o resultado do spawnSync
//   relay(name, o)               fora do lugar certo: reexecuta o comando e sai com o código dele; no lugar certo não faz nada
// FSD_CONTAINER: o nome do container (padrão fsd). FSD_DOCKER: o docker (testes). FSD_HOST_MARK e FSD_HOST_USER: testes.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { userInfo } from 'node:os';

export const TEAM_BIN = '/srv/fsd/team/bin',
  STATE_ROOT = '/var/lib/fsd-state';
export const container = () => process.env.FSD_CONTAINER || 'fsd';
const docker = () => process.env.FSD_DOCKER || 'docker';
export function where(
  env = process.env,
  { mark = env.FSD_HOST_MARK || STATE_ROOT, user = env.FSD_HOST_USER || userInfo().username } = {},
) {
  if (env.FSD_STATE || env.FSD_STATE_ROOT) {
    return 'local';
  } // sessão de papel, supervisor, testes
  if (!existsSync(mark)) {
    return 'host';
  }
  return user === 'root' ? 'root' : user.startsWith('fsd-') ? 'local' : 'closed';
}
// O ambiente do supervisor: o mesmo do serviço fsd-dispatch (fsd-svc). FSD_NOTIFY_FROM=author: quem fala é o autor, não o supervisor.
export const supervisorEnv = () => ({
  HOME: '/home/fsd-dispatch',
  FSD_STATE: '/home/fsd-dispatch/.config/fsd-agents',
  FSD_REPO: '/srv/fsd/repo',
  FSD_RUNNER: 'session',
  FSD_SESSION_VIA: 'sudo',
  FSD_STATE_ROOT: STATE_ROOT,
  FSD_NOTIFY_FROM: 'author',
});
// O ambiente da sessão de um papel (fsd-session-exec), para um shell ou comando como ele.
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
export const CLOSED =
  'só o root e os usuários do time leem o estado dele: rode da sua máquina, ou no container como root';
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
  // O docker responde 1 (container parado ou inexistente) e 125 a 127 com a razão no stderr; sem o docker, ENOENT.
  if (r.error) {
    return {
      status: 4,
      stdout: '',
      stderr: r.error.code === 'ENOENT' ? `${c} não encontrado nesta máquina` : r.error.code,
    };
  }
  return r;
}
export const dockerDown = (r) =>
  /No such container|is not running|Cannot connect to the Docker daemon/i.test(`${r.stderr || ''}`);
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
      `${name}: o container ${container()} não responde (${
        dockerDown(probe)
          ? 'parado ou inexistente'
          : String(probe.stderr || '')
              .trim()
              .split('\n')[0] || `exit ${probe.status}`
      }); suba-o com docker start ${container()}`,
    );
    process.exit(4);
  }
  const r = runAs(user, [...(name.endsWith('.mjs') ? ['node'] : []), `${TEAM_BIN}/${name}`, ...args], {
    env,
    tty,
    inherit: true,
  }); // módulo não é executável
  if (r.stderr) {
    console.error(`${name}: ${r.stderr}`);
  }
  process.exit(r.status ?? 4);
}
