// fsd-verify-hook.mjs — verificação depois de cada edição do Stuart na sessão nova (F4.7): um hook PostToolUse, 0 token. Depois de
// Edit/Write/MultiEdit num arquivo de código, roda o tsc do worktree (sem emitir), o node --check dos .mjs/.js e o teste do arquivo (ele
// mesmo, se for teste, ou o irmão <nome>.test.<ext>). Erro → { decision: "block", reason } no stdout: o claude mostra o erro ao agente na
// hora, antes da próxima ferramenta. Passou → nada. Só com FSD_RUNNER=session.
//   plan(filePath, { exists }) → { root, steps: [{ name, cmd, args }] } | null    (puro; o executor roda)
//   verify(input, { run, exists }) → '' | JSON
import { realpathSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, basename, extname, relative } from 'node:path';

/**
 * Um passo da verificação: um comando com os argumentos, e o nome que aparece na mensagem ao agente.
 *
 * @typedef {{ name: string, cmd: string, args: string[] }} Step
 */
/**
 * O resultado de um passo: `ok` diz se passou e `out` traz a saída; `skipped` diz por que ele não rodou.
 *
 * @typedef {{ ok: boolean, out?: string, skipped?: string }} StepResult
 */

const CODE = /\.(ts|tsx|mts|cts|mjs|js)$/;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);
const rootOf = (f, exists) => {
  let d = dirname(f);
  for (;;) {
    if (exists(join(d, 'package.json'))) {
      return d;
    }
    const up = dirname(d);
    if (up === d) {
      return null;
    }
    d = up;
  }
};
/**
 * Decide o que verificar depois da edição de um arquivo, sem rodar nada: o tsc do projeto (para .ts), o
 * `node --check` (para JS), o check-docs do arquivo (quando o repositório o tem) e o teste do arquivo (ele mesmo, se
 * for teste, ou o irmão `<nome>.test.<ext>`).
 *
 * @param {string | undefined} file O caminho absoluto do arquivo editado.
 * @param {{ exists?: (path: string) => boolean }} [options] `exists` troca o `existsSync` nos testes.
 * @returns {{ root: string, steps: Step[] } | null} A raiz do projeto (a pasta do package.json mais próximo) e os
 * passos, em ordem; `null` quando o arquivo não é código ou não está num projeto.
 * @example
 * plan('/r/team/bin/x.mjs'); // { root: '/r', steps: [{ name: 'node --check', ... }, { name: 'teste team/bin/x.test.mjs', ... }] }
 */
export function plan(file, { exists = existsSync } = {}) {
  if (!CODE.test(file || '')) {
    return null;
  }
  const root = rootOf(file, exists);
  if (!root) {
    return null;
  }
  const ext = extname(file),
    ts = /\.(ts|tsx|mts|cts)$/.test(ext),
    isTest = /\.test\.[cm]?[tj]sx?$/.test(file);
  const steps = [];
  const tsc = join(root, 'node_modules', '.bin', 'tsc');
  if (ts && exists(tsc)) {
    const cfg = isTest && exists(join(root, 'tsconfig.test.json')) ? 'tsconfig.test.json' : 'tsconfig.json';
    if (exists(join(root, cfg))) {
      steps.push({ name: `tsc -p ${cfg}`, cmd: tsc, args: ['--noEmit', '-p', join(root, cfg)] });
    }
  }
  if (!ts) {
    steps.push({ name: 'node --check', cmd: process.execPath, args: ['--check', file] });
  }
  // A documentação do arquivo (CONTRIBUTING.md, "Documentação do código"): só no repositório que tem o check-docs.
  const docs = join(root, 'team', 'setup', 'check-docs');
  if (exists(docs) && exists(join(root, 'node_modules', '.bin', 'eslint'))) {
    steps.push({ name: 'check-docs', cmd: process.execPath, args: [docs, file] });
  }
  const sib = join(dirname(file), `${basename(file, ext)}.test${ext}`);
  const test = isTest ? file : exists(sib) ? sib : null;
  if (test) {
    steps.push({
      name: `teste ${relative(root, test)}`,
      cmd: process.execPath,
      args: [...(ts ? ['--import', 'tsx'] : []), '--test', test],
    });
  }
  return { root, steps };
}
// Validação R15: o teste e o tsc rodam código que o agente escreveu, e o hook roda fora do sandbox do Bash. Por isso cada passo roda num
// bwrap que troca por /dev/null a credencial da assinatura e os tokens do ai-memory (os mesmos que o sandbox do perfil nega). Sem o
// bwrap funcionando, a verificação não roda (avisa): nunca o código do agente fora de um sandbox.
/**
 * Os arquivos da casa do usuário que o código do agente não pode ler na verificação: a credencial da assinatura e os
 * tokens do ai-memory. Caminhos relativos ao HOME.
 */
export const SECRETS = [
  '.claude/.credentials.json',
  '.local/share/ai-memory/auth-token',
  '.local/share/ai-memory/auth-header',
];
/**
 * Embrulha um passo num bwrap que troca por /dev/null cada arquivo de {@link SECRETS} que existe; o resto do sistema
 * fica visível como está.
 *
 * @param {Step} step O passo a embrulhar.
 * @param {{ home?: string, exists?: (path: string) => boolean }} [options] `home` é a casa onde procurar os segredos
 * (padrão: o HOME); `exists` troca o `existsSync` nos testes.
 * @returns {{ cmd: string, args: string[] }} O comando `bwrap` com os argumentos, pronto para o spawn.
 * @example
 * sandboxed({ name: 't', cmd: 'node', args: ['--test', 'a.test.mjs'] }, { home: '/h' });
 * // { cmd: 'bwrap', args: ['--die-with-parent', '--dev-bind', '/', '/', '--ro-bind', '/dev/null', '/h/.claude/.credentials.json', '--', 'node', '--test', 'a.test.mjs'] }
 */
export function sandboxed(step, { home = process.env.HOME, exists = existsSync } = {}) {
  const mask = SECRETS.map((f) => join(home || '/nonexistent', f))
    .filter((f) => exists(f))
    .flatMap((f) => ['--ro-bind', '/dev/null', f]);
  return { cmd: 'bwrap', args: ['--die-with-parent', '--dev-bind', '/', '/', ...mask, '--', step.cmd, ...step.args] };
}
const defaultRun = (s, root) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^FSD_/.test(k))); // o teste não vê o estado do papel
  delete env.NODE_TEST_CONTEXT; // um node --test dentro de outro viraria filho e sairia 0
  const w = sandboxed(s);
  const r = spawnSync(w.cmd, w.args, { cwd: root, encoding: 'utf8', timeout: 120000, env });
  const out = `${r.stdout || ''}${r.stderr || ''}${r.error ? r.error.message : ''}`;
  if (r.error || (/^bwrap: /m.test(r.stderr || '') && r.status !== 0 && !r.stdout)) {
    const code = /** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code;
    return {
      ok: true,
      skipped: `sem sandbox para verificar (${(code || (r.stderr || '').split('\n')[0]).toString().slice(0, 80)})`,
    };
  }
  return { ok: r.status === 0, out };
};
// Do teste, só o que diz o que falhou (o TAP inteiro estoura o contexto).
const brief = (name, out) => {
  const l = out.split('\n').filter((x) => x.trim());
  const keep = /^teste /.test(name)
    ? l.filter((x) => /not ok|Error|error:|expected|actual|\+ |- |at .*\.(ts|mjs|js):\d+/.test(x))
    : l;
  return (keep.length ? keep : l).slice(0, 30).join('\n');
};
/**
 * Roda a verificação de uma edição a partir da entrada do hook PostToolUse e diz ao claude o que fazer.
 *
 * @param {{ tool_name?: string, tool_input?: { file_path?: string } } | null} input A entrada do hook, já lida do stdin.
 * @param {{ run?: (step: Step, root: string) => StepResult, exists?: (path: string) => boolean }} [options] `run` roda
 * um passo (padrão: no bwrap, sem as variáveis FSD_*); `exists` troca o `existsSync` nos testes.
 * @returns {string} `''` quando não há o que dizer (outra ferramenta, arquivo que não é código, tudo passou); senão o
 * JSON para o stdout: `decision: "block"` com os erros de cada passo que falhou, ou um aviso quando a verificação não
 * pôde rodar.
 */
export function verify(input, { run = defaultRun, exists = existsSync } = {}) {
  if (!EDIT_TOOLS.has(input?.tool_name)) {
    return '';
  }
  const p = plan(input?.tool_input?.file_path, { exists });
  if (!p || !p.steps.length) {
    return '';
  }
  const bad = [];
  const skipped = [];
  for (const s of p.steps) {
    const r = run(s, p.root);
    if (r.skipped) {
      skipped.push(`${s.name}: ${r.skipped}`);
    } else if (!r.ok) {
      bad.push(`## ${s.name}\n${brief(s.name, r.out)}`);
    }
  }
  if (!bad.length) {
    return skipped.length
      ? JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PostToolUse',
            additionalContext: `Verificação depois da edição não rodou (${skipped.join('; ')}): rode os testes do arquivo pelo Bash antes de entregar.`,
          },
        })
      : '';
  }
  return JSON.stringify({
    decision: 'block',
    reason: `Verificação depois da edição de ${relative(p.root, input.tool_input.file_path)} falhou (corrija antes de seguir):\n\n${bad.join('\n\n')}`,
  });
}
import { fileURLToPath } from 'node:url';
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.FSD_RUNNER !== 'session') {
    process.exit(0);
  }
  let raw = '';
  process.stdin
    .on('data', (d) => {
      raw += d;
    })
    .on('end', () => {
      let input = null;
      try {
        input = JSON.parse(raw);
      } catch {
        process.exit(0);
      }
      const out = verify(input);
      if (out) {
        process.stdout.write(out + '\n');
      }
      process.exit(0);
    });
}
