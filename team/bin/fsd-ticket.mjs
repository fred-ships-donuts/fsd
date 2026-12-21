// fsd-ticket.mjs — the Ticket: the single record of what the team does (Donut 2b, #354). No I/O on import.
//   model(kind, { dir })                    the entry template: Baker fields empty by type, script fields left out,
//                                           and the rules as "# field: rule" lines
//   record(kind, entry, { dir, state, user, now, ref })  validates the entry (entry phase), fills kind, v, id, by, at
//                                           (and ref), validates the Ticket (recorded phase) and appends it to the journal
//   render(id, { dir, state })              the Markdown of the recorded Ticket: "<Label> (<by>, <date>) <id>" and one table
//   nextId(tickets, prefix, issue)          <prefix>-<issue>-<seq>, seq = highest in the journal + 1
// Kind schema: x-prefix ("TR", required to record), x-v (version, default 1), x-label (header), x-ref
// ("required": requires --ref '#N'). Journal: $FSD_STATE/tickets/journal.jsonl, one Ticket per line, per role (each role
// writes only its own state folder). The sequence is read and written under tickets/.lock, so the journal is the only source.
import {
  readFileSync,
  readdirSync,
  mkdirSync,
  openSync,
  writeSync,
  fsyncSync,
  closeSync,
  fstatSync,
  readSync,
  chmodSync,
} from 'node:fs';
import { join } from 'node:path';
import { userInfo } from 'node:os';
import { validate, DIR } from './fsd-contract.mjs';
import { takePidFile, freePidFile } from './fsd-pid.mjs';

/** Fields only the command fills; an entry that carries them is refused, even if the schema forgets to list them. */
export const SCRIPT = ['kind', 'v', 'id', 'by', 'at'];
const REF = /^#([0-9]+)$/;
const defaultState = () => process.env.FSD_STATE || `${process.env.HOME}/.config/fsd-agents`;
/**
 * The path of the role's Ticket journal.
 * @param {string} [state] The state folder.
 * @returns {string} `<state>/tickets/journal.jsonl`.
 */
export function journalPath(state = defaultState()) {
  return join(state, 'tickets', 'journal.jsonl');
}

/**
 * The kind's schema, or null when it does not exist.
 * @param {string} kind The Ticket kind.
 * @param {string} [dir] The schemas folder.
 * @returns {any} The schema read.
 * @throws {Error} When the schema exists but is not JSON or cannot be read.
 */
export function loadKind(kind, dir = DIR) {
  if (typeof kind !== 'string' || !/^[a-z][a-z0-9-]*$/.test(kind)) {
    return null;
  }
  try {
    return JSON.parse(readFileSync(join(dir, `${kind}.schema.json`), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') {
      return null;
    }
    throw e;
  }
}

const empty = (s) => {
  const t = [].concat(s?.type ?? 'string')[0];
  if (t === 'object') {
    return Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, empty(v)]));
  }
  return { array: [], integer: 0, number: 0, boolean: false, null: null }[t] ?? '';
};
const rule = (s, req) => {
  const r = [[].concat(s.type ?? 'any').join('|'), req ? 'required' : 'optional'];
  if (s.enum) {
    r.push(`one of ${s.enum.join(', ')}`);
  }
  if ('const' in s) {
    r.push(`= ${JSON.stringify(s.const)}`);
  }
  for (const [k, w] of [
    ['minLength', 'min'],
    ['maxLength', 'max'],
    ['minimum', 'min'],
    ['maximum', 'max'],
    ['minItems', 'at least'],
    ['maxItems', 'at most'],
  ]) {
    if (s[k] != null) {
      r.push(`${w} ${s[k]}${k.endsWith('Items') ? ' item(s)' : ''}`);
    }
  }
  if (s.pattern) {
    r.push(`format ${s.pattern}`);
  }
  return r.join(', ');
};
const CONDS = ['x-required-if', 'x-forbidden-if', 'x-min-items-if', 'x-const-if', 'x-one-of-required'];

/**
 * The entry template of a kind.
 * @param {string} kind The Ticket kind.
 * @param {{ dir?: string }} [opts] `dir`: the schemas folder.
 * @returns {{ ok: boolean, entry?: any, rules?: string[], errors?: string[] }} `entry` goes to stdout (JSON);
 *   `rules`, one `# field: rule` line each, to stderr.
 */
export function model(kind, { dir = DIR } = {}) {
  const schema = loadKind(kind, dir);
  if (!schema) {
    return { ok: false, errors: [`unknown kind ${JSON.stringify(kind)}`] };
  }
  const script = new Set([...SCRIPT, ...(schema['x-script'] || [])]);
  const entry = {},
    rules = [];
  const walk = (s, prefix, out) => {
    for (const [k, v] of Object.entries(s.properties || {})) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (script.has(p)) {
        continue;
      }
      rules.push(`# ${p}: ${rule(v, (s.required || []).includes(k))}`);
      if (v.type === 'object' && v.properties) {
        out[k] = {};
        walk(v, p, out[k]);
      } else {
        out[k] = empty(v);
      }
    }
  };
  walk(schema, '', entry);
  for (const c of CONDS) {
    for (const r of schema[c] || []) {
      rules.push(`# ${c}: ${JSON.stringify(r)}`);
    }
  }
  return { ok: true, entry, rules };
}

/**
 * The next id of a prefix and issue: the highest seq already recorded + 1.
 * @param {any[]} tickets The journal Tickets.
 * @param {string} prefix The kind's x-prefix.
 * @param {number} issue The issue number (0 without an issue).
 * @returns {string} `<prefix>-<issue>-<seq>`.
 */
export function nextId(tickets, prefix, issue) {
  const head = `${prefix}-${issue}-`;
  let max = 0;
  for (const t of tickets) {
    const id = t?.id;
    if (typeof id === 'string' && id.startsWith(head) && /^\d+$/.test(id.slice(head.length))) {
      max = Math.max(max, Number(id.slice(head.length)));
    }
  }
  return `${head}${max + 1}`;
}

/**
 * The journal Tickets; a cut line or one that is not JSON is left out.
 * @param {string} [state] The state folder.
 * @returns {any[]} One Ticket per valid line.
 * @throws {Error} When the journal exists but cannot be read.
 */
export function readJournal(state = defaultState()) {
  let text;
  try {
    text = readFileSync(journalPath(state), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') {
      return [];
    }
    throw e;
  }
  return text.split('\n').flatMap((l) => {
    if (!l.trim()) {
      return [];
    }
    try {
      const j = JSON.parse(l);
      return j && typeof j === 'object' && !Array.isArray(j) ? [j] : [];
    } catch {
      return [];
    }
  });
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/**
 * Runs `fn` holding tickets/.lock; a dead owner is taken over; gives up after `waitMs`, never writing without the lock.
 * @param {string} dir The tickets/ folder.
 * @param {() => any} fn What runs with the lock.
 * @param {number} [waitMs] How long to wait for the lock.
 * @returns {any} What `fn` returns.
 * @throws {Error} `ELOCKED` when the lock does not come in time; whatever `fn` throws.
 */
export function withLock(dir, fn, waitMs = 5000) {
  const lock = join(dir, '.lock');
  const end = Date.now() + waitMs;
  for (;;) {
    const r = takePidFile(lock);
    if (r.ok) {
      break;
    }
    if (Date.now() >= end) {
      throw Object.assign(
        new Error(`journal locked${r.pid ? ` by pid ${r.pid}` : ''} for more than ${waitMs} ms (${lock})`),
        { code: 'ELOCKED' },
      );
    }
    sleep(5 + Math.floor(Math.random() * 20));
  }
  try {
    return fn();
  } finally {
    freePidFile(lock);
  }
}

function append(file, line, mode) {
  const fd = openSync(file, 'a+', mode);
  try {
    const { size } = fstatSync(fd);
    let pre = '';
    if (size > 0) {
      const b = Buffer.alloc(1);
      readSync(fd, b, 0, 1, size - 1);
      pre = b[0] === 0x0a ? '' : '\n'; // a cut line before: the new Ticket starts on its own line
    }
    writeSync(fd, `${pre}${line}\n`);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  chmodSync(file, mode);
}

/**
 * Records a Ticket: validates the entry, fills the script fields, validates the result and appends it to the journal.
 * @param {string} kind The Ticket kind.
 * @param {any} entry The Baker's entry.
 * @param {{ dir?: string, state?: string, user?: string, now?: () => Date, ref?: string, waitMs?: number }} [opts]
 *   `dir`: schemas; `state`: state folder; `user`: the owner (default: the process Unix owner); `now`: the clock;
 *   `ref`: `#N`, the issue; `waitMs`: wait for the lock.
 * @returns {{ ok: boolean, ticket?: any, errors?: string[] }} The recorded Ticket, or the errors (nothing written).
 */
export function record(kind, entry, opts = {}) {
  const { dir = DIR, state = defaultState(), now = () => new Date(), ref, waitMs } = opts;
  const schema = loadKind(kind, dir);
  if (!schema) {
    return { ok: false, errors: [`$.kind: unknown kind ${JSON.stringify(kind)}`] };
  }
  const prefix = schema['x-prefix'];
  if (typeof prefix !== 'string' || !/^[A-Z][A-Z0-9]*$/.test(prefix)) {
    return { ok: false, errors: [`${kind}: the schema has no x-prefix; this kind is not a Ticket`] };
  }
  if (ref != null && !REF.test(ref)) {
    return { ok: false, errors: [`--ref: use #N (got ${JSON.stringify(ref)})`] };
  }
  if (schema['x-ref'] === 'required' && ref == null) {
    return { ok: false, errors: [`--ref: ${kind} requires the issue (--ref '#N')`] };
  }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return { ok: false, errors: ['$: expected object'] };
  }
  const errors = validate(schema, entry, { phase: 'entry' });
  for (const k of SCRIPT) {
    const msg = `$.${k}: filled in by the script, do not send`;
    // #406: fsd-contract reports the same refusal in its own words; one line per field, whatever the wording.
    if (Object.hasOwn(entry, k) && !errors.some((e) => e.startsWith(`$.${k}: `) && /script/.test(e))) {
      errors.push(msg);
    }
  }
  if (errors.length) {
    return { ok: false, errors };
  }
  const issue = ref == null ? 0 : Number(REF.exec(ref)[1]);
  const user = opts.user ?? userInfo().username;
  const tickets = join(state, 'tickets');
  const shared = Boolean(process.env.FSD_STATE_ROOT);
  mkdirSync(tickets, { recursive: true, mode: shared ? 0o770 : 0o700 });
  return withLock(
    tickets,
    () => {
      const id = nextId(readJournal(state), prefix, issue);
      const ticket = {
        kind,
        v: Number.isInteger(schema['x-v']) ? schema['x-v'] : 1,
        id,
        by: user,
        at: now().toISOString(),
        ...(ref != null && schema['x-ref'] ? { ref } : {}),
        ...entry,
      };
      const bad = validate(schema, ticket, { phase: 'recorded' });
      if (bad.length) {
        return { ok: false, errors: bad };
      }
      append(journalPath(state), JSON.stringify(ticket), shared ? 0o660 : 0o600);
      return { ok: true, ticket };
    },
    waitMs,
  );
}

/**
 * Untrusted text in a table cell: without breaking the table, without HTML and without mentions (@ notifies nobody).
 * @param {any} v The value.
 * @returns {string} The escaped text.
 */
export function cell(v) {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>')
    .replace(/@/g, '@&#8203;');
}
const show = (v) => {
  if (v === null || typeof v !== 'object') {
    return cell(v);
  }
  if (Array.isArray(v) && v.every((x) => x === null || typeof x !== 'object')) {
    return v.map(cell).join('<br>');
  }
  return cell(JSON.stringify(v));
};

/**
 * The Markdown of a recorded Ticket.
 * @param {string} id The Ticket id.
 * @param {{ dir?: string, state?: string }} [opts] `dir`: schemas (for x-label); `state`: the state folder.
 * @returns {{ ok: boolean, markdown?: string, errors?: string[] }} The Markdown, or the error (unknown id).
 */
export function render(id, { dir = DIR, state = defaultState() } = {}) {
  const t = readJournal(state).findLast((x) => x.id === id);
  if (!t) {
    return { ok: false, errors: [`${id}: unknown Ticket in ${journalPath(state)}`] };
  }
  const schema = loadKind(t.kind, dir);
  const kind = String(t.kind ?? '');
  const label =
    typeof schema?.['x-label'] === 'string' ? schema['x-label'] : kind.charAt(0).toUpperCase() + kind.slice(1);
  const rows = Object.entries(t)
    .filter(([k]) => !SCRIPT.includes(k))
    .map(([k, v]) => `| ${cell(k)} | ${show(v)} |`);
  const head = `${cell(label)} (${cell(t.by)}, ${cell(String(t.at ?? '').slice(0, 10))}) ${cell(t.id)}`;
  return { ok: true, markdown: [head, '', '| Field | Value |', '|---|---|', ...rows, ''].join('\n') };
}

/**
 * Prefixes repeated across the schemas: the journal is per role, so a prefix has only one kind (and one writer).
 * @param {string} [dir] The schemas folder.
 * @returns {string[]} One line per repeated prefix.
 */
export function prefixClashes(dir = DIR) {
  const by = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.schema.json'))) {
    const p = JSON.parse(readFileSync(join(dir, f), 'utf8'))['x-prefix'];
    if (p) {
      (by[p] ||= []).push(f.replace('.schema.json', ''));
    }
  }
  return Object.entries(by)
    .filter(([, ks]) => ks.length > 1)
    .map(([p, ks]) => `${p}: ${ks.join(', ')}`);
}
