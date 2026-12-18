// fsd-context.mjs — the context configuration of the agents: the only reader of agents.json → claude_common.context,
// with agents.<name>.context on top and, on top of everything, the agents.local.json of this installation (same order, deep merge).
// No default values: a missing field is a configuration error, not a hidden number.
//   import { context } from './fsd-context.mjs'        context('stuart').restartAbove
//   node fsd-context.mjs <agent> <field…>              one value per line (for the bash scripts), e.g. bands.normal.urgentAt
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
/**
 * Reads the context configuration of an agent: agents.json `claude_common.context`, then `agents.<name>.context`, then the
 * same two from agents.local.json on top, merged field by field (also inside objects). There are no default values.
 * @param {string} [agent] The agent name; defaults to `FSD_AGENT`.
 * @returns {Record<string, any>} The merged configuration (`limit`, `restartAbove`, `bands.normal.urgentAt`, …).
 * @throws {Error} When a required field is missing or is not a positive number (a configuration error, not a hidden number).
 * @example
 * context('stuart').restartAbove
 */
export function context(agent = process.env.FSD_AGENT) {
  const cfg = JSON.parse(readFileSync(join(HERE, '..', 'agents.json'), 'utf8'));
  const loc = localConfig();
  // Order: agents.json (common, then the agent) and, on top of everything, the local file (common, then the agent). Merge field
  // by field, also inside objects (bands.normal.urgentAt alone does not erase the rest of bands).
  const c = [
    cfg.claude_common?.context,
    cfg.agents?.[agent]?.context,
    loc.claude_common?.context,
    loc.agents?.[agent]?.context,
  ].reduce((acc, o) => merge(acc, o), {});
  const missing = REQUIRED.filter((k) => !(Number(get(c, k)) > 0));
  if (missing.length) {
    throw new Error(`agents.json/agents.local.json → context missing ${missing.join(', ')}`);
  }
  return c;
}

// ── Above restartAbove (#193): only the wrap-up set passes. One list, here. ──
// Bash: each command of the chain (&&, ||, ;, |) must start with one of these entries (cd and VAR=x before it are ignored).
// Push is not here (#342): fsd-handoff saves the branch (commit, push without a PR, handoff, fsd-restart); fsd-pr open delivers.
// Each entry has a sample in the SAMPLES table of fsd-wrapup.test.mjs, checked against the deny rules and the redirects of each role.
/**
 * The wrap-up set in Bash: what a role above restartAbove can still run.
 * @type {ReadonlyArray<RegExp>}
 */
export const WRAP_BASH = Object.freeze([
  /^git(\s+-C\s+\S+)?\s+(add|commit|status|diff)(\s|$)/,
  /^fsd-handoff(\s|$)/,
  // Read-only checks, to know what is left to save before fsd-handoff.
  /^git(\s+-C\s+\S+)?\s+(log|show|rev-parse)(\s|$)/,
  /^git(\s+-C\s+\S+)?\s+branch(\s+(-[avr]+|-vv|--show-current|--list))*$/,
  /^git(\s+-C\s+\S+)?\s+remote(\s+-v|\s+get-url\s+\S+)?$/,
  /^fsd-pr\s+(--mine|--todo|\d+)(\s|$)/,
  /^fsd-review\s+read(\s|$)/,
  /^fsd-queue(\s|$)/,
  /^fsd-pr\s+open(\s|$)/,
  /^fsd-review\s+post(\s|$)/,
  /^fsd-qa\s+(finish|clean)(\s|$)/, // clean closes the terminal of an abandoned verification (finish already closes its own)
  /^fsd-restart(\s|$)/,
  /^fsd-notify(\s|$)/,
  // Native session: without the card delivery the turn does not end; the delivery and the message are part of the wrap-up.
  /^fsd-deliver(\s|$)/,
  /^fsd-ticket(\s|$)/,
  /^fsd-arch\s+publish(\s|$)/,
  /^fsd-issue\s+triage(\s|$)/,
  /^fsd-say(\s|$)/,
  /^fsd-await(\s|$)/,
]);
const WRAP_TOOLS = [/^mcp__ai-memory__memory_handoff_/];
/**
 * Whether the tool fits the wrap-up set above restartAbove: the ai-memory handoff, or a Bash call in which each
 * command of the chain is in WRAP_BASH (no command substitution and no git with --output).
 * @param {string} tool The tool name.
 * @param {{ command?: string }} [input] The tool input; for Bash, `command`.
 * @returns {boolean} true when it passes.
 */
export function wrapUpAllowed(tool, input = {}) {
  if (WRAP_TOOLS.some((r) => r.test(tool))) {
    return true;
  }
  if (tool !== 'Bash') {
    return false;
  }
  // The body of a heredoc is not a command: what comes after the line with << is dropped. Quotes become empty (";" in a title does not split).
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
  // git log/show/diff with --output writes a file: the wrap-up set only reads (apart from the commit).
  const writes = (p) => /^git\s/.test(p) && /\s--output(=|\s|$)/.test(p);
  return (
    parts.length > 0 && parts.every((p) => /^cd\s+\S+$/.test(p) || (!writes(p) && WRAP_BASH.some((r) => r.test(p))))
  );
}
/**
 * The reason of the refusal above restartAbove: the context size, the limit and fsd-handoff as the way to close.
 * @param {number} used Context tokens in use.
 * @param {number} above The role's restartAbove limit.
 * @returns {string} The text the guard returns to the role.
 */
export function wrapUpReason(used, above) {
  const k = (x) => `${Math.round(x / 1000)}k`;
  return `Context ${k(used)} > ${k(above)}. Close the day now: run fsd-handoff (checks what is only on disk, commit with --commit "<type>: <summary> (#n)", push without opening a PR, handoff, request for a new conversation), save the handoff with memory_handoff_begin and end the turn. The next task opens a new session, which reads the handoff.`;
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
