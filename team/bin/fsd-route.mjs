// fsd-route.mjs — routing of denials and questions (F3.4, T3.4.4). route() is pure; apply() runs it.
//   route({ type: 'denial', agent, command, reason })        → notice to Kevin (through the messenger) + entry in denials.jsonl.
//                                                              The author allows the command through a PR; the session does not lock.
//   route({ type: 'doubt', agent, topic, text, ref })       → technical: Mel · flow: Kevin · author: comment
//                                                              "Deadlock: author decision needed" on the ref (D8, the author decides)
//   The asker never gets their own question: a technical one from Mel goes to Kevin; a flow one from Kevin becomes an author decision.
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Topics a question can have: `technical` goes to Mel, `flow` to Kevin, `author` becomes a comment asking the author to decide.
 */
export const TOPICS = ['technical', 'flow', 'author'];
const short = (s, n = 160) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
/**
 * Builds the GitHub comment that asks the author for a decision on a deadlock.
 * @param {{ agent: string, text: string, ref: string, author?: string }} ev the asking agent, the question, the PR or issue ref
 *   and the author's login (default `FSD_AUTHOR`).
 * @returns {string} the markdown body of the comment.
 */
export function authorComment({ agent, text, ref, author = 'FSD_AUTHOR' }) {
  return [
    '**Deadlock: author decision needed**',
    '',
    `@${author} ${agent} needs your decision on ${ref}.`,
    '',
    `Question: ${short(text, 1000)}`,
    '',
    'Options:',
    `1. Write a \`Decision (author, <date>)\` comment on ${ref}.`,
    `2. Ask the team to drop or rescope the work on ${ref}.`,
  ].join('\n');
}
/**
 * Turns a denial or a question into the actions that route it (pure, no side effects).
 * @param {{ type: string, agent?: string, command?: string, reason?: string, topic?: string, text?: string, ref?: string }} ev
 *   a `denial` (command and reason) or a `doubt` (topic, text and optional ref).
 * @returns {Array<{ type: string, [key: string]: unknown }>} the `message`, `log`, `comment` or `error` actions to run with apply().
 */
export function route(ev) {
  if (ev.type === 'denial') {
    const line = `${ev.agent} had a command denied: ${short(ev.command)}${ev.reason ? ` (${short(ev.reason, 80)})` : ''}. The session goes on; if the command is needed, open an issue for the author to allow it through a PR.`;
    return [
      ...(ev.agent === 'kevin' ? [] : [{ type: 'message', to: 'kevin', text: line }]),
      {
        type: 'log',
        file: 'denials.jsonl',
        entry: { agent: ev.agent, command: short(ev.command, 500), reason: ev.reason || null },
      },
    ];
  }
  if (ev.type === 'doubt') {
    if (!TOPICS.includes(ev.topic)) {
      return [{ type: 'error', text: `question type: ${TOPICS.join(' | ')}` }];
    }
    let topic = ev.topic;
    if (topic === 'flow' && ev.agent === 'kevin') {
      topic = 'author';
    } // the flow owner does not ask himself
    if (topic === 'author') {
      return ev.ref
        ? [{ type: 'comment', ref: ev.ref, body: authorComment(ev) }]
        : [{ type: 'error', text: 'a question for the author needs --ref #N (the PR or issue)' }];
    }
    const to = topic === 'technical' ? (ev.agent === 'mel' ? 'kevin' : 'mel') : 'kevin';
    return [{ type: 'message', to, text: `[doubt ${topic}] ${ev.text}`, ...(ev.ref ? { ref: ev.ref } : {}) }];
  }
  return [{ type: 'error', text: `unknown event: ${ev.type}` }];
}
/**
 * Runs the actions from route(): message through the messenger (sender = the asker), entry in the state folder, comment
 * through the agent's gh.
 * @param {Array<{ type: string, [key: string]: unknown }>} actions the actions returned by route().
 * @param {{ agent: string }} opts the agent that asked, used as the message sender.
 * @returns {Promise<string[]>} one line per action: `to <role>`, `logged in <file>`, `comment on <ref>`, `not saved: …` or `error: …`.
 */
export async function apply(actions, { agent }) {
  const out = [];
  for (const a of actions) {
    if (a.type === 'message') {
      const { say } = await import('./fsd-messenger.mjs');
      const r = say({ to: a.to, text: a.text, ref: a.ref }, { from: agent });
      out.push(r.ok ? `to ${a.to}` : `not saved: ${r.errors.join('; ')}`);
    } else if (a.type === 'log') {
      const { stateDir } = await import('./fsd-lib.mjs');
      mkdirSync(stateDir(), { recursive: true });
      appendFileSync(join(stateDir(), a.file), JSON.stringify({ t: new Date().toISOString(), ...a.entry }) + '\n');
      out.push(`logged in ${a.file}`);
    } else if (a.type === 'comment') {
      const L = await import('./fsd-lib.mjs');
      L.ghw(['issue', 'comment', a.ref.replace(/^#/, ''), '--body-file', '-'], { input: a.body });
      out.push(`comment on ${a.ref}`);
    } else if (a.type === 'error') {
      out.push(`error: ${a.text}`);
    }
  }
  return out;
}
