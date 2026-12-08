// fsd-commitlint.mjs — o commitlint do clone principal, para quem confere mensagens de commit (fsd-pr open, fsd-handoff).
//   commitlintBin()               caminho do binário; faltando, roda npm ci uma vez (L.die com 2 ou 3 se não der)
//   lintMessage(msg, { issue, dir }) confere uma mensagem com o commitlint.config.mjs de dir (ou do clone principal):
//                                 { ok, problems: [linhas ✖] }
import * as L from './fsd-lib.mjs';
import { existsSync, mkdirSync, rmdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * Caminho do commitlint, que vem das devDependencies do clone principal. Faltando, roda npm ci uma vez (trava em
 * .git/fsd-npm-ci.lock contra dois fsd-pr ao mesmo tempo, com prazo) e confere de novo: sem retentativa.
 * @returns {string} O executável `node_modules/.bin/commitlint` do clone principal; sem ele, sai com erro.
 */
export function commitlintBin() {
  const bin = join(L.REPO_DIR, 'node_modules', '.bin', 'commitlint');
  if (existsSync(bin)) {
    return bin;
  }
  const pkg = join(L.REPO_DIR, 'package.json');
  if (!existsSync(pkg)) {
    L.die(`falta o commitlint e não há package.json em ${L.REPO_DIR} (FSD_REPO certo?)`, 2);
  }
  const lock = join(L.REPO_DIR, '.git', 'fsd-npm-ci.lock'),
    WAIT_MS = 10 * 60000,
    deadline = Date.now() + WAIT_MS;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') {
        L.die(`não consegui criar ${lock}: ${e.code}`, 3);
      }
      let age = 0;
      try {
        age = Date.now() - statSync(lock).mtimeMs;
      } catch {
        continue;
      }
      if (age > WAIT_MS) {
        try {
          rmdirSync(lock);
        } catch (x) {
          L.die(`trava velha ${lock} não sai (${x.code}): apague à mão`, 3);
        }
        continue;
      } // npm ci que morreu
      if (Date.now() > deadline) {
        L.die(`outro npm ci está rodando em ${L.REPO_DIR} há mais de 10 min; tente de novo`, 3);
      }
      spawnSync('sleep', ['5']);
    }
  }
  let r = null;
  if (!existsSync(bin)) {
    // outro fsd-pr pode ter instalado enquanto esperávamos
    console.log(`falta o commitlint: rodando npm ci em ${L.REPO_DIR} (uma vez)…`);
    r = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], {
      cwd: L.REPO_DIR,
      encoding: 'utf8',
      timeout: WAIT_MS,
      killSignal: 'SIGKILL',
    });
  }
  try {
    rmdirSync(lock);
  } catch {} // solta a trava antes de qualquer saída
  if (r && (r.error || r.status !== 0)) {
    L.die(
      `npm ci falhou em ${L.REPO_DIR}: ${L.firstLine(r.stderr || r.stdout || String(/** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code || r.signal))}`,
      3,
    );
  }
  if (!existsSync(bin)) {
    L.die(
      `npm ci terminou mas o commitlint não veio: o package.json de ${L.REPO_DIR} não o tem (atualize a develop com git pull)`,
      2,
    );
  }
  return bin;
}
/**
 * Confere uma mensagem de commit com o commitlint.config.mjs do worktree (ou do clone principal).
 * @param {string} msg A mensagem inteira (cabeçalho, corpo e rodapé).
 * @param {{ issue?: number | string, dir?: string }} [opts] `issue`: tarefa cujo (#n) o cabeçalho tem de trazer;
 *   `dir`: worktree onde o commit vai ser feito.
 * @returns {{ ok: boolean, problems: string[] }} `ok` quando passa; `problems`: as linhas ✖ do commitlint.
 */
export function lintMessage(msg, { issue, dir } = {}) {
  const bin = commitlintBin();
  const cfg = [dir && join(dir, 'commitlint.config.mjs'), join(L.REPO_DIR, 'commitlint.config.mjs')].find(
    (p) => p && existsSync(p),
  );
  const r = spawnSync(bin, cfg ? ['--config', cfg] : [], {
    input: msg,
    cwd: dir || L.REPO_DIR,
    encoding: 'utf8',
    env: { ...process.env, FSD_ISSUE: issue ? String(issue) : '' },
    timeout: 90000,
    killSignal: 'SIGKILL',
  });
  const problems = `${r.stdout || ''}\n${r.stderr || ''}`
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('✖') && !/found \d+ problems/.test(l));
  const ok = r.status === 0 && !r.error;
  if (!ok && !problems.length) {
    problems.push(
      `✖ commitlint: ${L.firstLine(r.stderr || r.stdout || String(/** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code || r.signal))}`,
    );
  }
  return { ok, problems };
}
