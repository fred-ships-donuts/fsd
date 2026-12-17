// fsd-timing.mjs — os tempos do time: a única leitura de agents.json → timing, com o timing do agents.local.json desta
// instalação por cima (merge campo a campo, fsd-local.mjs). Sem valores padrão: campo faltando é erro de configuração,
// não um número escondido. Variável de ambiente, quando existe, passa por cima de tudo (ver ENV).
//   import { timing } from './fsd-timing.mjs'     timing().turn.silentMin
//   node fsd-timing.mjs <campo…>                                um valor por linha (para os scripts bash), ex.: stop.waitSeconds
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { localConfig, merge } from './fsd-local.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REQUIRED = [
  'waits.expireMin',
  'deadlock.cycleMin',
  'deadlock.stallMin',
  'judge.timeoutMin',
  'readyGraceMin',
  'stop.pollSeconds',
  'stop.waitSeconds',
  'cleanup.loopSeconds',
  'cleanup.mergedMin',
  'turn.silentMin',
  'turn.toolGraceMin',
  'turn.toolDefaultMin',
  'turn.maxUnstick',
  'turn.watchSeconds',
  'turn.idleMin',
  'turn.maxNudges',
  'progress.everyMin',
  'progress.cardMin',
  'progress.repeatMin',
  'progress.stallMin',
  'progress.pauseMin',
  'progress.inboxMin',
  // Fluxo novo (maquinas.md §8; turn.maxRetries vem do §4.4).
  'turn.maxRetries',
  'query.answerMin',
  'query.judgeMin',
  'query.adversaryMin',
  'query.adversaryRetryMin',
  'gate.timeoutMin',
  'gate.maxRounds',
  'step.maxMin',
  'step.normalMin',
  'step.mergeHintMin',
  'step.splitHintMin',
  'stepReview.maxMin',
  'fix.maxMin',
  'call.fireMin',
  'tray.maxItems',
  'tray.recommendedItems',
];
// Atalhos antigos, para um teste ou uma sessão só: valem mais que o agents.json.
const ENV = { readyGraceMin: 'FSD_READY_GRACE', 'stop.waitSeconds': 'FSD_STOP_WAIT' };
// Obrigatório = número de verdade e maior que zero: "5", null ou texto contam como faltando.
const isPositive = (v) => typeof v === 'number' && v > 0;
const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
const set = (o, path, v) => {
  const ks = path.split('.');
  const last = ks.pop();
  ks.reduce((x, k) => (x[k] ??= {}), o)[last] = v;
};

// Sinal de vida: o fsd-context-guard grava aqui um arquivo por ferramenta em andamento; o supervisor lê.
// No time nativo fica na pasta de estado do papel: o /tmp da sessão é 0700 do papel, e o supervisor não o lê.
export const liveDir = (agent) =>
  process.env.FSD_STATE_ROOT
    ? join(process.env.FSD_STATE_ROOT, String(agent), 'live')
    : join(tmpdir(), 'fsd-live', String(agent));

let cache,
  localError = null;
// Quem lê o timing são processos sempre ligados (o supervisor): um agents.local.json com
// erro não pode derrubá-los. O ajuste local que não é JSON válido, ou que deixa um campo obrigatório inválido, é
// ignorado com aviso (stderr, e timingLocalError() para o fsd-watch mostrar): vale o agents.json, a configuração do time.
// Campo faltando no próprio agents.json continua sendo erro.
export const timingLocalError = () => (timing(), localError);
/**
 * Os tempos do time: agents.json → timing com o agents.local.json por cima e as variáveis de ENV por cima de tudo.
 * Lido uma vez por processo (cache).
 * @returns {Record<string, any>} o timing mesclado; todo campo de REQUIRED é um número maior que zero.
 * @throws {Error} `agents.json → timing sem <campos>` quando o próprio agents.json deixa um campo obrigatório faltando
 *   ou que não é número maior que zero.
 */
export function timing() {
  if (cache) {
    return cache;
  }
  const base = JSON.parse(readFileSync(join(HERE, '..', 'agents.json'), 'utf8')).timing || {};
  const build = (loc) => {
    const t = structuredClone(merge(base, loc));
    for (const [k, e] of Object.entries(ENV)) {
      if (Number(process.env[e]) > 0) {
        set(t, k, Number(process.env[e]));
      }
    }
    return [t, REQUIRED.filter((k) => !isPositive(get(t, k)))];
  };
  let loc;
  try {
    loc = localConfig().timing;
  } catch (e) {
    localError = e.message;
  }
  let [t, missing] = build(loc);
  if (missing.length && loc !== undefined) {
    const [t0, m0] = build(undefined);
    if (!m0.length) {
      localError = `agents.local.json → timing deixa inválido: ${missing.join(', ')}`;
      [t, missing] = [t0, m0];
    }
  }
  if (missing.length) {
    throw new Error(`agents.json → timing sem ${missing.join(', ')}`);
  }
  if (localError) {
    process.stderr.write(`fsd-timing: ${localError}; vale o agents.json\n`);
  }
  return (cache = t);
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const t = timing();
    for (const k of process.argv.slice(2)) {
      const v = get(t, k);
      if (v === undefined) {
        throw new Error(`timing sem ${k}`);
      }
      console.log(v);
    }
  } catch (e) {
    console.error(`fsd-timing: ${e.message}`);
    process.exit(2);
  }
}
