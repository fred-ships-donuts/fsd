// fsd-messenger.mjs — messages between agents (F3.3). The sender is the Unix owner of the file in the outbox, never the text (A4).
//   say(msg, { from })            fsd-say: writes $FSD_STATE/outbox/<from>/<id>.json (0600). from only picks the folder
//   collect({ uidToRole })        the supervisor reads the outboxes: { messages, rejected }. from = uidToRole(file owner);
//                                 with no Unix user per role (before E2), falls back to the folder name and marks trusted: false
//   deliver(m)                    puts it in the target's inbox ($FSD_STATE/inbox/<to>, the same as fsd-inbox) and removes it from the outbox
//   hook(event, input)            hook of the new session (FSD_RUNNER=session): PostToolUse and UserPromptSubmit deliver the inbox
//                                 as additionalContext and mark "working"; Stop marks "idle"; SessionStart and UserPromptSubmit
//                                 re-inject the task card (fsd-task.mjs) ($FSD_STATE/session-state/<agent>.json)
// The "[fsd-mensagens: N]" and "[urgente] " markers stay as they are: fsd-task, fsd-notices, the docs and the evals read them.
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  statSync,
  unlinkSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  AGENTS,
  CFG,
  stateDir,
  stateRoot,
  roleStateDir,
  shareMode,
  inboxAppend,
  inboxDrain,
  noticeLine,
  clock,
} from './fsd-lib.mjs';
import { checkDelivery } from './fsd-contract.mjs';
import { loadCard, loadTask, saveTask, clearCard } from './fsd-task.mjs';
import { list as leases } from './fsd-lease.mjs';
import { ctxOf, blownOf } from './fsd-eod.mjs';

/**
 * Outbox of a role: <role state>/outbox/<role>. Validation R1: in the native team, the role folder, which only the role and
 * the supervisor write.
 *
 * @param {string} [role] The role (the stateDir() outbox root without one).
 * @returns {string} The folder.
 */
export const outboxDir = (role) => (role ? join(roleStateDir(role), 'outbox', role) : join(stateDir(), 'outbox'));
const atomic = (f, data) => {
  const tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, data, { mode: shareMode(0o600) });
  renameSync(tmp, f);
};

/**
 * fsd-say: writes the message to the sender's outbox (the sender is not in the file: it comes from the owner).
 *
 * @param {{ to: string, text: string, urgent?: boolean, quiet?: boolean, ref?: string }} msg quiet: does not open a turn;
 *   goes with the next one (command notices, which the supervisor already covers with the task).
 * @param {{ from: string }} who The sender (FSD_AGENT).
 * @returns {{ ok: boolean, errors?: string[], id?: string, file?: string }} The id and file, or the errors.
 */
export function say({ to, text, urgent = false, quiet = false, ref }, { from }) {
  const m = {
    kind: 'message',
    from,
    to,
    text,
    urgent: !!urgent,
    ...(quiet ? { quiet: true } : {}),
    ...(ref ? { ref } : {}),
  };
  const { errors } = checkDelivery(m);
  if (!AGENTS.includes(from)) {
    errors.push(`$.from: ${JSON.stringify(from)} is not an agent (FSD_AGENT)`);
  }
  if (from === to) {
    errors.push('$.to: message to yourself');
  }
  if (errors.length) {
    return { ok: false, errors };
  }
  const dir = outboxDir(from);
  mkdirSync(dir, { recursive: true, mode: shareMode(0o700) });
  const id = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  const file = join(dir, `${id}.json`);
  const { from: _ignored, ...body } = m; // the sender is not in the file: it comes from the owner
  atomic(file, JSON.stringify({ ...body, at: new Date().toISOString() }) + '\n');
  return { ok: true, id, file };
}

/**
 * Unix user of each role: agents.json → agents.<role>.unix_user (default fsd-<role>), resolved by getent.
 *
 * @returns {((uid: number) => string | null) | null} uid → role, or null when no role has a Unix user.
 */
export function defaultUidToRole() {
  const map = new Map();
  for (const a of AGENTS) {
    const u = CFG.agents[a].unix_user || `fsd-${a}`;
    try {
      const line = execFileSync('getent', ['passwd', u], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      const uid = Number(line.split(':')[2]);
      if (Number.isInteger(uid)) {
        map.set(uid, a);
      }
    } catch {}
  }
  return map.size ? (uid) => map.get(uid) || null : null;
}
/**
 * The supervisor reads the outboxes. The sender comes from the file owner (uidToRole); without it, from the folder name.
 *
 * @param {{ uidToRole?: ((uid: number) => string | null) | null }} [opts] uid → role (getent by default).
 * @returns {{ messages: any[], rejected: { file: string, from?: string | null, errors: string[] }[] }} The valid messages
 *   and the refused files.
 */
export function collect({ uidToRole = defaultUidToRole() } = {}) {
  const messages = [],
    rejected = [];
  // With the native team root, only each role's outbox in its own folder; an outbox/<other> the role creates in its folder is not read.
  let roles = stateRoot() ? [...AGENTS] : [];
  if (!stateRoot()) {
    try {
      roles = readdirSync(outboxDir());
    } catch {
      return { messages, rejected };
    }
  }
  for (const dirRole of roles.sort()) {
    let files = [];
    try {
      files = readdirSync(outboxDir(dirRole))
        .filter((f) => f.endsWith('.json'))
        .sort();
    } catch {
      continue;
    }
    for (const f of files) {
      const file = join(outboxDir(dirRole), f);
      let body, st;
      try {
        st = statSync(file);
        body = JSON.parse(readFileSync(file, 'utf8'));
      } catch (e) {
        rejected.push({ file, errors: [`unreadable: ${e.message}`] });
        continue;
      }
      const from = uidToRole ? uidToRole(st.uid) : AGENTS.includes(dirRole) ? dirRole : null;
      const m = { kind: 'message', ...body, from };
      delete m.at;
      const errors = from ? checkDelivery(m).errors : [`unknown sender (uid ${st.uid})`];
      if (from && m.to === from) {
        errors.push('$.to: message to yourself');
      }
      if (errors.length) {
        rejected.push({ file, from, errors });
        continue;
      }
      messages.push({
        id: f.replace(/\.json$/, ''),
        file,
        from,
        to: m.to,
        text: m.text,
        urgent: !!m.urgent,
        ...(m.quiet ? { quiet: true } : {}),
        ...(m.ref ? { ref: m.ref } : {}),
        trusted: !!uidToRole,
      });
    }
  }
  return { messages, rejected };
}
export const messageText = (m) => `${m.urgent ? '[urgente] ' : ''}${m.ref ? `${m.ref}: ` : ''}${m.text}`;
/**
 * Removes the message from the outbox without putting it in the inbox (it went with the turn text, validation R23).
 *
 * @param {{ file: string }} m The collected message.
 * @returns {void}
 */
export function consume(m) {
  try {
    unlinkSync(m.file);
  } catch {}
}
export function deliver(m) {
  inboxAppend(m.to, m.from, messageText(m));
  consume(m);
}

const stateFile = (agent) => join(roleStateDir(agent), 'session-state', `${agent}.json`);
export const sessionState = (agent) => {
  try {
    return JSON.parse(readFileSync(stateFile(agent), 'utf8'));
  } catch {
    return null;
  }
};
/**
 * The role's session hook: records the session state and hands the pending notices to the agent.
 * @param {string} event Hook event name (SessionStart, PostToolUse, Stop, ...).
 * @param {any} [input] The hook's JSON input.
 * @param {string} [agent] The role; nothing happens outside the team's roles.
 * @returns {any} The hook output (hookSpecificOutput with additionalContext, or a decision), or null when there is nothing to say.
 */
export function hook(event, input = {}, agent = process.env.FSD_AGENT) {
  if (!AGENTS.includes(agent)) {
    return null;
  }
  // Validation R11: at the end of the turn the hook also writes the conversation context (the transcript belongs to the role; the supervisor reads the number here).
  const mark = (state, ctx, more = {}) => {
    mkdirSync(join(roleStateDir(agent), 'session-state'), { recursive: true });
    atomic(
      stateFile(agent),
      JSON.stringify({
        state,
        at: new Date(clock()).toISOString(),
        session_id: input.session_id || null,
        ...(ctx ? { ctx } : {}),
        ...more,
      }) + '\n',
    );
  };
  const ctx = () => (input.transcript_path ? ctxOf(input.transcript_path) : 0);
  // Validation R29: the Stop gates in a single chain; idle is only written when none blocks (otherwise the next round saw the role
  // idle and cut the continuation).
  if (event === 'Stop') {
    const g = stopChain(input) || stopGate(agent);
    if (g) {
      return g;
    }
    mark('idle', ctx());
    return null;
  }
  // Validation R3: a turn that ends in an API error (StopFailure: rate limit, overload) or a stopped/dead session (SessionEnd)
  // cannot leave the state at working forever, or the role never gets a turn again.
  // The supervisor sees the error and whether the conversation blew up (then no turn in it works again: it is retired).
  if (event === 'StopFailure') {
    mark('idle', ctx(), {
      error: String(input.error || input.error_type || 'API error').slice(0, 80),
      ...(input.transcript_path && blownOf(input.transcript_path) ? { blown: true } : {}),
    });
    return null;
  }
  if (event === 'SessionEnd') {
    mark('off');
    return null;
  }
  if (!['PostToolUse', 'UserPromptSubmit', 'SessionStart'].includes(event)) {
    return null;
  }
  if (event !== 'SessionStart') {
    mark('working');
  }
  // T3.4.5: the task card comes back when the session opens and on each new message (not on each tool).
  const card = event === 'PostToolUse' ? '' : loadCard(agent);
  const n = event === 'SessionStart' ? [] : inboxDrain(agent); // on SessionStart the inbox already goes out through fsd-inbox drain
  const parts = [card, n.length ? `[fsd-mensagens: ${n.length}]\n${n.map(noticeLine).join('\n')}` : ''].filter(Boolean);
  return parts.length ? { hookSpecificOutput: { hookEventName: event, additionalContext: parts.join('\n\n') } } : null;
}
/**
 * T3.7.6: with an active task, the turn only ends with the card's valid delivery (fsd-deliver writes to
 * entregas/<contract>/<card>-*.json) made after the task started. Without it: blocks with "continue: missing …", at most
 * MAX_BLOCKS times per task (its own counter: stop_hook_active stays true after any block); on the last one, lets it stop
 * and notifies Kevin.
 *
 * @type {number}
 */
export const MAX_BLOCKS = 3;
const BIN = fileURLToPath(new URL('.', import.meta.url));
/**
 * The team guards (context, request to the author) in order, with the same input; the first block wins. Only in the new
 * session.
 *
 * @type {string[]}
 */
export const STOP_GUARDS = ['fsd-context-guard', 'fsd-stop-guard'];
export function stopChain(
  input,
  {
    run = (g) =>
      spawnSync(join(BIN, g), {
        input: JSON.stringify(input),
        encoding: 'utf8',
        env: { ...process.env, FSD_STOP_CHAIN: '1' },
        timeout: 8000,
      }),
  } = {},
) {
  if (process.env.FSD_RUNNER !== 'session') {
    return null;
  }
  for (const g of STOP_GUARDS) {
    let o = null;
    try {
      o = JSON.parse(
        String(run(g)?.stdout || '')
          .trim()
          .split('\n')
          .pop() || 'null',
      );
    } catch {}
    if (o?.decision === 'block') {
      return o;
    }
  }
  return null;
}
/**
 * Request for a new conversation (fsd-restart).
 *
 * @param {string} agent The role.
 * @returns {string} The <role state>/session-state/<role>.restart path.
 */
export const restartFile = (agent) => join(roleStateDir(agent), 'session-state', `${agent}.restart`);
/**
 * Validation R26: the end-of-day turn (the supervisor marks <role state>/session-state/<role>.eod) ends without the delivery.
 *
 * @param {string} agent The role.
 * @returns {string} The .eod path.
 */
export const eodFile = (agent) => join(roleStateDir(agent), 'session-state', `${agent}.eod`);
/**
 * Was the file written at instant `at` or later? (#347) Compares in whole milliseconds: a file stamp (utimes with
 * fractional seconds, or the file system) comes back with mtimeMs 0.001 ms below the written value in half the CI cases
 * (1797019119300 → 1797019119299.999), and the valid delivery looked older than the task.
 * @param {number} mtimeMs The file mtime, in ms (fractional).
 * @param {number} at The task start, in whole ms.
 * @returns {boolean} true if the file is not older than the start.
 */
export const notBefore = (mtimeMs, at) => Math.round(mtimeMs) >= at;
/**
 * The task has a valid delivery: a card file in the contract's deliveries folder, written at the task start or later (R44, #347).
 * @param {{contract:string, n:number, at:number}} task The contract, the card number and the task start (ms).
 * @param {string} [agent] The role (its folder in the native team); without it, the state folder of whoever runs.
 * @returns {boolean} true with a valid delivery.
 */
export function hasDelivery(task, agent) {
  const d = join(agent ? roleStateDir(agent) : stateDir(), 'entregas', task.contract);
  try {
    return readdirSync(d).some(
      (f) => f.startsWith(`${task.n}-`) && f.endsWith('.json') && notBefore(statSync(join(d, f)).mtimeMs, task.at),
    );
  } catch {
    return false;
  }
}
function stopGate(agent) {
  const t = loadTask(agent);
  if (!t) {
    return null;
  }
  if (hasDelivery(t, agent)) {
    clearCard(agent);
    return null;
  } // R26: valid delivery, the card does not come back
  // R26: waiting for a teammate (active lease) or at the end-of-day wrap-up, the turn ends without the delivery.
  if (existsSync(eodFile(agent))) {
    return null;
  }
  try {
    if (leases().some((l) => l.agent === agent)) {
      return null;
    }
  } catch {}
  if ((t.blocks || 0) >= MAX_BLOCKS) {
    // R26: notifies Kevin once per task, not on every following Stop.
    if (!t.notified) {
      if (agent !== 'kevin') {
        say(
          {
            to: 'kevin',
            text: `${agent} ended the turn without the valid delivery of ${t.kind} #${t.n} after ${MAX_BLOCKS} notices.`,
            ref: `#${t.n}`,
          },
          { from: agent },
        );
      }
      saveTask(agent, { ...t, notified: true });
    }
    return null;
  }
  saveTask(agent, { ...t, blocks: (t.blocks || 0) + 1 });
  return {
    decision: 'block',
    reason: `continue: missing the valid delivery of ${t.kind} #${t.n}. Write the JSON of the contract team/contracts/${t.contract}.schema.json with the Definition of Done and run fsd-deliver <file.json>${t.acceptance ? ` --acceptance ${t.acceptance}` : ''}. Without a valid delivery the card does not move.`,
  };
}
export const _test = { stateFile, existsSync };
