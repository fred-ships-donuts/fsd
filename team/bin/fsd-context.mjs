// fsd-context.mjs — a configuração de contexto dos agentes: a única leitura de agents.json → claude_common.context,
// com agents.<nome>.context por cima e, por cima de tudo, o agents.local.json desta instalação (mesma ordem, merge profundo). Sem valores padrão: campo faltando é erro de configuração, não um número escondido.
//   import { context } from './fsd-context.mjs'        context('stuart').restartAbove
//   node fsd-context.mjs <agente> <campo…>             um valor por linha (para os scripts bash), ex.: bands.normal.urgentAt
//   urgentAbove(context('stuart'))                     contexto (tokens) a partir do qual o guard está na faixa 🔴 pelo piso de livre;
//                                                      o supervisor aposenta a conversa ociosa dali para cima (#216). Um número só, aqui.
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

/**
 * O teto útil (#193): o menor entre a janela útil e o restartAbove. O guard mede o livre a partir dele.
 * @param {Record<string, any>} c Context config of the agent.
 * @returns {number} Tokens.
 */
export function usable(c) {
  return Math.min(c.limit - c.outputReserve, c.restartAbove);
}
/**
 * Faixa urgente pelo piso de livre: livre = usable − atual − marginTokens ≤ urgentFree  ⇔  atual ≥ urgentAbove (#216).
 * @param {Record<string, any>} c Context config of the agent.
 * @returns {number} Context tokens from which the conversation is in the urgent band.
 */
export function urgentAbove(c) {
  return usable(c) - c.marginTokens - c.urgentFree;
}

// ── Acima de restartAbove (#193): só o conjunto de fechamento passa. Uma lista, aqui. ──
// Bash: cada comando do encadeamento (&&, ||, ;, |) tem de começar por uma destas entradas (cd e VAR=x antes são ignorados).
const WRAP_BASH = [
  /^git(\s+-C\s+\S+)?\s+(add|commit|push|status|diff)(\s|$)/,
  /^fsd-pr\s+open(\s|$)/,
  /^fsd-review\s+post(\s|$)/,
  /^fsd-qa\s+(finish|clean)(\s|$)/, // clean fecha o terminal de uma verificação abandonada (o finish já fecha o dele)
  /^fsd-restart(\s|$)/,
  /^fsd-notify(\s|$)/,
  // Sessão nativa: sem a entrega do card o turno não acaba; a entrega e o recado fazem parte do fechamento.
  /^fsd-entrega(\s|$)/,
  /^fsd-arq\s+publish(\s|$)/,
  /^fsd-issue\s+triage(\s|$)/,
  /^fsd-diga(\s|$)/,
  /^fsd-espera(\s|$)/,
];
const WRAP_TOOLS = [/^mcp__ai-memory__memory_handoff_/];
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
  return parts.length > 0 && parts.every((p) => /^cd\s+\S+$/.test(p) || WRAP_BASH.some((r) => r.test(p)));
}
export function wrapUpReason(used, above) {
  const k = (x) => `${Math.round(x / 1000)}k`;
  return `Contexto ${k(used)} > ${k(above)}. Feche o dia agora: passagem de bastão no ai-memory (memory_handoff_begin), commit e push de tudo o que está no disco, e termine o turno. A próxima tarefa abre uma sessão nova, que lê a passagem.`;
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
