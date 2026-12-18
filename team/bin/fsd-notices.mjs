// fsd-notices.mjs — notices that wake (SPEC 1.1 of the native migration). From the supervisor and the author to a role: one file per
// notice in $FSD_STATE/dispatch/notices/<id>.json. The list comes out in the format of the outbox messages (with file), so decide()
// treats them the same: whoever works gets it in the inbox, whoever is idle or off gets a turn, and deliver/consume delete the file.
//   add({ to, text, from, urgent, quiet, ref, key, at })   a key equal to that of a notice not yet delivered: replaces the text, no duplicate
//   list()                                          { messages, rejected }: the unreadable or invalid one leaves the queue and comes back in rejected
//   rescue(role, from)                              what was left in the inbox of a role that is not working becomes a notice (or it would wake nobody)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { AGENTS, stateDir, inboxCount, inboxDrain } from './fsd-lib.mjs';

/**
 * Senders besides the roles that may leave a notice.
 * @type {string[]}
 */
export const SENDERS = ['supervisor', 'author'];
export const noticesDir = () => join(stateDir(), 'dispatch', 'notices');
const valid = (n) =>
  n &&
  typeof n === 'object' &&
  AGENTS.includes(n.to) &&
  typeof n.text === 'string' &&
  n.text.trim() !== '' &&
  (SENDERS.includes(n.from) || AGENTS.includes(n.from));
const files = () => {
  try {
    return readdirSync(noticesDir())
      .filter((f) => f.endsWith('.json'))
      .sort();
  } catch {
    return [];
  }
};
const read = (f) => {
  try {
    return JSON.parse(readFileSync(join(noticesDir(), f), 'utf8'));
  } catch {
    return null;
  }
};

/**
 * Queues a notice for a role.
 *
 * @param {{ to: string, text: string, from?: string, urgent?: boolean, quiet?: boolean, ref?: string, key?: string, at?: number }} notice
 *   key: replaces the not yet delivered notice with the same key and target; at: ms.
 * @returns {{ ok: boolean, error?: string, id?: string, replaced?: boolean }} The id, and whether it replaced another notice.
 */
export function add({ to, text, from = 'supervisor', urgent = false, quiet = false, ref, key, at = Date.now() }) {
  // The supervisor's old text marks urgency with a leading "[urgente] ": it becomes the field, which decides whether to wake whoever is off.
  const m = /^\[urgente\]\s*/.exec(String(text ?? ''));
  const n = {
    from,
    to,
    text: String(text ?? '')
      .slice(m ? m[0].length : 0)
      .slice(0, 4000),
    urgent: urgent || !!m,
    ...(quiet ? { quiet: true } : {}),
    ...(ref ? { ref } : {}),
    ...(key ? { key } : {}),
    at: new Date(at).toISOString(),
  };
  if (!valid(n)) {
    return { ok: false, error: `invalid notice for ${JSON.stringify(to)}` };
  }
  const same = key
    ? files().find((f) => {
        const x = read(f);
        return x?.key === key && x?.to === to;
      })
    : null;
  const id = same ? same.replace(/\.json$/, '') : `${at}-${randomBytes(3).toString('hex')}`;
  mkdirSync(noticesDir(), { recursive: true });
  const f = join(noticesDir(), `${id}.json`),
    tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(n) + '\n', { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, f);
  return { ok: true, id, replaced: !!same };
}
/**
 * The queued notices, in the outbox message format; an unreadable or invalid file is deleted and comes back in rejected.
 *
 * @returns {{ messages: any[], rejected: { file: string, errors: string[] }[] }} The notices and the refused files.
 */
export function list() {
  const messages = [],
    rejected = [];
  for (const f of files()) {
    const file = join(noticesDir(), f),
      n = read(f);
    if (!valid(n)) {
      rejected.push({ file, errors: ['unreadable or invalid notice'] });
      try {
        unlinkSync(file);
      } catch {}
      continue;
    }
    messages.push({
      id: `n-${f.replace(/\.json$/, '')}`,
      file,
      from: n.from,
      to: n.to,
      text: n.text,
      urgent: !!n.urgent,
      ...(n.quiet ? { quiet: true } : {}),
      ...(n.ref ? { ref: n.ref } : {}),
      trusted: true,
    });
  }
  return { messages, rejected };
}
/**
 * The inbox is only read when a tool ends or a turn starts. What arrives after the last tool stays there with nobody knowing:
 * it becomes a notice.
 *
 * @param {string} role The role.
 * @param {{ at?: number }} [opts] at: the time of the first notice, in ms.
 * @returns {number} How many notices were queued.
 */
export function rescue(role, { at = Date.now() } = {}) {
  if (!inboxCount(role)) {
    return 0;
  }
  let k = 0;
  for (const n of inboxDrain(role)) {
    if (
      add({
        to: role,
        from: SENDERS.includes(n.from) || AGENTS.includes(n.from) ? n.from : 'supervisor',
        text: n.text,
        at: at + k,
      }).ok
    ) {
      k++;
    }
  }
  return k;
}
