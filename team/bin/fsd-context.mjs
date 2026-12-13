// fsd-context.mjs — a configuração de contexto dos agentes: a única leitura de agents.json → claude_common.context,
// com agents.<nome>.context por cima e, por cima de tudo, o agents.local.json desta instalação (mesma ordem, merge profundo). Sem valores padrão: campo faltando é erro de configuração, não um número escondido.
//   import { context } from './fsd-context.mjs'        context('stuart').restartAbove
//   node fsd-context.mjs <agente> <campo…>             um valor por linha (para os scripts bash), ex.: bands.normal.urgentAt
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localConfig, merge } from './fsd-local.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REQUIRED = [
  'limit',
  'outputReserve',
  'urgentFree',
  'mediumFree',
  'restartAbove',
  'marginTokens',
  'heavyFactor',
  'bands.normal.urgentAt',
  'bands.normal.mediumAt',
  'bands.heavy.urgentAt',
  'bands.heavy.mediumAt',
];
const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
export function context(agent = process.env.FSD_AGENT) {
  const cfg = JSON.parse(readFileSync(join(HERE, '..', 'agents.json'), 'utf8'));
  const loc = localConfig();
  // Ordem: agents.json (comum, depois o agente) e, por cima de tudo, o local (comum, depois o agente). Merge campo a
  // campo, também dentro de objetos (bands.normal.urgentAt sozinho não apaga o resto de bands).
  const c = [
    cfg.claude_common?.context,
    cfg.agents?.[agent]?.context,
    loc.claude_common?.context,
    loc.agents?.[agent]?.context,
  ].reduce((acc, o) => merge(acc, o), {});
  const missing = REQUIRED.filter((k) => !(Number(get(c, k)) > 0));
  if (missing.length) {
    throw new Error(`agents.json/agents.local.json → context sem ${missing.join(', ')}`);
  }
  return c;
}

// ── Acima de restartAbove (#193): só o conjunto de fechamento passa. Uma lista, aqui. ──
// Bash: cada comando do encadeamento (&&, ||, ;, |) tem de começar por uma destas entradas (cd e VAR=x antes são ignorados).
// O push não está aqui (#342): o fsd-handoff salva o branch (commit, push sem PR, passagem, fsd-restart); o fsd-pr open entrega.
// Cada entrada tem uma amostra na tabela SAMPLES do fsd-wrapup.test.mjs, conferida contra as regras de deny e os redirects de cada papel.
/**
 * O conjunto de fechamento no Bash: o que um papel acima de restartAbove ainda pode rodar.
 * @type {ReadonlyArray<RegExp>}
 */
export const WRAP_BASH = Object.freeze([
  /^git(\s+-C\s+\S+)?\s+(add|commit|status|diff)(\s|$)/,
  /^fsd-handoff(\s|$)/,
  // Conferências só de leitura, para saber o que falta salvar antes do fsd-handoff.
  /^git(\s+-C\s+\S+)?\s+(log|show|rev-parse)(\s|$)/,
  /^git(\s+-C\s+\S+)?\s+branch(\s+(-[avr]+|-vv|--show-current|--list))*$/,
  /^git(\s+-C\s+\S+)?\s+remote(\s+-v|\s+get-url\s+\S+)?$/,
  /^fsd-pr\s+(--mine|--todo|\d+)(\s|$)/,
  /^fsd-review\s+read(\s|$)/,
  /^fsd-queue(\s|$)/,
  /^fsd-pr\s+open(\s|$)/,
  /^fsd-review\s+post(\s|$)/,
  /^fsd-qa\s+(finish|clean)(\s|$)/, // clean fecha o terminal de uma verificação abandonada (o finish já fecha o dele)
  /^fsd-restart(\s|$)/,
  /^fsd-notify(\s|$)/,
  // Sessão nativa: sem a entrega do card o turno não acaba; a entrega e o recado fazem parte do fechamento.
  /^fsd-entrega(\s|$)/,
  /^fsd-ticket(\s|$)/,
  /^fsd-arq\s+publish(\s|$)/,
  /^fsd-issue\s+triage(\s|$)/,
  /^fsd-diga(\s|$)/,
  /^fsd-espera(\s|$)/,
]);
const WRAP_TOOLS = [/^mcp__ai-memory__memory_handoff_/];
/**
 * Se a ferramenta cabe no conjunto de fechamento acima de restartAbove: a passagem do ai-memory, ou um Bash em que
 * cada comando do encadeamento está em WRAP_BASH (sem substituição de comando nem git com --output).
 * @param {string} tool O nome da ferramenta.
 * @param {{ command?: string }} [input] A entrada da ferramenta; no Bash, `command`.
 * @returns {boolean} true quando passa.
 */
export function wrapUpAllowed(tool, input = {}) {
  if (WRAP_TOOLS.some((r) => r.test(tool))) {
    return true;
  }
  if (tool !== 'Bash') {
    return false;
  }
  // O corpo de um heredoc não é comando: o que vem depois da linha com << é descartado. Aspas viram vazio (";" num título não separa).
  const lines = String(input.command || '').split('\n');
  const cut = lines.findIndex((l) => l.includes('<<'));
  const text = (cut < 0 ? lines : lines.slice(0, cut + 1)).join('\n').replace(/'[^']*'|"[^"]*"/g, "''");
  if (/`|\$\(/.test(text)) {
    return false;
  }
  const parts = text
    .split(/&&|\|\||;|\||\n/)
    .map((x) =>
      x
        .replace(/<<.*$/, '')
        .replace(/^\s*(\w+=\S*\s+)*/, '')
        .trim(),
    )
    .filter(Boolean);
  // git log/show/diff com --output grava um arquivo: o conjunto de fechamento só lê (fora o commit).
  const writes = (p) => /^git\s/.test(p) && /\s--output(=|\s|$)/.test(p);
  return (
    parts.length > 0 && parts.every((p) => /^cd\s+\S+$/.test(p) || (!writes(p) && WRAP_BASH.some((r) => r.test(p))))
  );
}
/**
 * O motivo da recusa acima de restartAbove: o tamanho do contexto, o limite e o fsd-handoff como o caminho para fechar.
 * @param {number} used Tokens de contexto em uso.
 * @param {number} above O limite restartAbove do papel.
 * @returns {string} O texto que o guard devolve ao papel.
 */
export function wrapUpReason(used, above) {
  const k = (x) => `${Math.round(x / 1000)}k`;
  return `Contexto ${k(used)} > ${k(above)}. Feche o dia agora: rode fsd-handoff (confere o que está só no disco, commit com --commit "<tipo>: <resumo> (#n)", push sem abrir PR, passagem, pedido de conversa nova), grave a passagem com memory_handoff_begin e termine o turno. A próxima tarefa abre uma sessão nova, que lê a passagem.`;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [agent, ...keys] = process.argv.slice(2);
  try {
    const c = context(agent);
    for (const k of keys) {
      console.log(get(c, k));
    }
  } catch (e) {
    console.error(`fsd-context: ${e.message}`);
    process.exit(2);
  }
}
