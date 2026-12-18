// fsd-task.mjs — the task card (F3.4: T3.4.1 a task becomes a message, T3.4.5 the card is injected again).
//   acceptanceOf(body)                  the items of the issue "## Acceptance" section, in order (list with -, * or 1.)
//   taskCard({ task, issue, notes })    the card text: card, kind, numbered acceptance, contract, Definition of Done and the
//                                       delivery command with --acceptance N (F3.7 traceability checks the N items)
//   saveCard(agent, text) · loadCard(agent) · clearCard(agent)   $FSD_STATE/session-state/<agent>.card.md
// The markers [fsd-cartão], [fsd-mensagens: N] and [urgente] are kept: the messenger, the evals, the audit fixtures and fake-agent read them.
import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { loadSchema } from './fsd-contract.mjs';
import { roleStateDir, shareMode, clock } from './fsd-lib.mjs';

/**
 * The contract each task kind delivers in, when it is not the kind itself (a fix delivers in the code contract).
 * @type {Record<string, string>}
 */
export const CONTRACT_OF = { fix: 'code-delivery' };
const WHAT = {
  triage: 'Triage the issue: decide, size it and put it in the right column.',
  architecture: 'Write the plan on the card and the numbered acceptance; list files and risks.',
  review: 'Review the PR at the given head: read the diff, check each acceptance item and the CI.',
  'code-delivery': 'Implement the card with tests, open the PR in the format and cover each acceptance item.',
  fix: 'Fix what the review asked for on the PR, on the same branch, and cover each acceptance item again.',
  qa: 'Verify the PR at the given head: run each acceptance item and record the evidence.',
};
export function acceptanceOf(body) {
  const m = /^##\s+Acceptance\b[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/im.exec(String(body || ''));
  if (!m) {
    return [];
  }
  return m[1]
    .split('\n')
    .map((l) => /^\s*(?:[-*]|\d+[.)])\s+(?:\[[ x]\]\s+)?(.+?)\s*$/i.exec(l)?.[1])
    .filter(Boolean);
}
/**
 * The text of the task card the role gets at the start of the turn.
 * @param {{ task: { kind: string, head?: string, acceptance?: string[] }, issue: { number: number, title?: string, body?: string },
 *   notes?: string[] }} opts the task, the issue of its card and the requests to address.
 * @returns {string} the card: card, kind, numbered acceptance, contract, Definition of Done and the delivery command.
 */
export function taskCard({ task, issue, notes = [] }) {
  const contract = CONTRACT_OF[task.kind] || task.kind;
  const items = task.acceptance || acceptanceOf(issue.body);
  let dod = [];
  try {
    dod = loadSchema(contract)['x-dod'] || [];
  } catch {}
  const lines = [
    `[fsd-cartão] ${task.kind} · #${issue.number}${issue.title ? ` ${issue.title}` : ''}${task.head ? ` · head ${task.head}` : ''}`,
    WHAT[task.kind] || '',
    '',
    // Validation R4: triage is Kevin's, who sizes the issue; the issue acceptance is not part of it.
    ...(task.kind === 'triage'
      ? []
      : [
          items.length
            ? `Acceptance (${items.length} items; cite each one by number in the delivery):`
            : 'Acceptance: the issue has no "## Acceptance" section. Ask Kevin before starting (fsd-say kevin).',
        ]),
    ...(task.kind === 'triage' ? [] : items.map((x, i) => `${i + 1}. ${x}`)),
    ...(notes.length ? ['', 'Requests to address:', ...notes.map((x) => `- ${x}`)] : []),
    '',
    `Contract: team/contracts/${contract}.schema.json (example in team/contracts/examples/${contract}/valid.json).`,
    ...(dod.length ? [`Definition of Done (all true in "dod"): ${dod.join(', ')}.`] : []),
    task.kind === 'triage'
      ? `Deliver with: fsd-issue triage ${issue.number} --delivery <file.json>. Without a valid delivery the card does not move.`
      : `Deliver with: fsd-deliver <file.json>${items.length ? ` --acceptance ${items.length}` : ''}. Without a valid delivery the card does not move.`,
  ];
  return lines
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n')
    .trim();
}
// Validation R1: the card and the task live in the role folder (the supervisor writes them, the role hook reads them and counts the Stop notices).
const file = (agent) => {
  if (!/^[a-z0-9_-]+$/.test(agent || '')) {
    throw new Error(`invalid agent: ${agent}`);
  }
  return join(roleStateDir(agent), 'session-state', `${agent}.card.md`);
};
const put = (f, data) => {
  mkdirSync(dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, data, { mode: shareMode(0o600) });
  renameSync(tmp, f);
};
/**
 * Saves the card text and, with meta, the task whose delivery the Stop hook (T3.7.6) requires. Without meta, only the card
 * (injected again).
 * @param {string} agent the role.
 * @param {string} text the card text.
 * @param {{ kind: string, n: number, acceptance?: number }} [meta] the task: kind, card number and number of acceptance items.
 * @returns {void}
 */
export function saveCard(agent, text, meta) {
  put(file(agent), text + '\n');
  if (meta) {
    put(
      taskFile(agent),
      JSON.stringify({
        kind: meta.kind,
        contract: CONTRACT_OF[meta.kind] || meta.kind,
        n: meta.n,
        acceptance: meta.acceptance ?? null,
        at: clock(),
        blocks: 0,
      }) + '\n',
    );
  }
}
export const loadCard = (agent) => {
  try {
    return readFileSync(file(agent), 'utf8').trim();
  } catch {
    return '';
  }
};
const taskFile = (agent) => file(agent).replace(/\.card\.md$/, '.task.json');
export const loadTask = (agent) => {
  try {
    return JSON.parse(readFileSync(taskFile(agent), 'utf8'));
  } catch {
    return null;
  }
};
export const saveTask = (agent, t) => put(taskFile(agent), JSON.stringify(t) + '\n');
/**
 * Validation R23: the supervisor keeps the card and the task from before opening the turn and puts them back if the call fails.
 * @param {string} agent the role.
 * @returns {{ card: string|null, task: string|null }} the raw card and task files, null when missing.
 */
export function snapshot(agent) {
  const rd = (f) => {
    try {
      return readFileSync(f, 'utf8');
    } catch {
      return null;
    }
  };
  return { card: rd(file(agent)), task: rd(taskFile(agent)) };
}
export function restore(agent, snap) {
  for (const [f, v] of [
    [file(agent), snap.card],
    [taskFile(agent), snap.task],
  ]) {
    if (v == null) {
      rmSync(f, { force: true });
    } else {
      put(f, v);
    }
  }
}
export const clearCard = (agent) => {
  rmSync(file(agent), { force: true });
  rmSync(taskFile(agent), { force: true });
};
/**
 * T3.4.1: the turn action of decide() becomes the turn text: the card (when there is a task) and the messages that go along.
 * @param {{ action: { task?: object, ids?: string[] }, issue: object|null, messages?: object[], notes?: string[] }} opts the
 *   turn action, the issue ({ number, title, body }) of the task card, the outbox messages (those whose ids are in action.ids
 *   go in) and the requests to address.
 * @returns {string} the turn prompt.
 */
export function turnPrompt({ action, issue, messages = [], notes = [] }) {
  const parts = [];
  if (action.task) {
    parts.push(taskCard({ task: action.task, issue, notes }));
  }
  const mine = messages.filter((m) => (action.ids || []).includes(m.id));
  if (mine.length) {
    parts.push(
      `[fsd-mensagens: ${mine.length}]\n${mine.map((m) => `${m.from}: ${m.urgent ? '[urgente] ' : ''}${m.ref ? `${m.ref}: ` : ''}${m.text}`).join('\n')}`,
    );
  }
  if (!action.task) {
    parts.push('Answer only if needed (fsd-say <role> "<text>"). No new task: end the turn.');
  }
  return parts.join('\n\n');
}
