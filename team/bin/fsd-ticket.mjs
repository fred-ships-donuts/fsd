// fsd-ticket.mjs — o Ticket: o registro único do que o time faz (Batch 2b, #354). Sem E/S ao importar.
//   model(kind, { dir })                    o modelo da entrada: campos do Baker vazios por tipo, campos do script fora,
//                                           e as regras em linhas "# campo: regra"
//   record(kind, entry, { dir, state, user, now, ref })  valida a entrada (fase entry), preenche kind, v, id, by, at
//                                           (e ref), valida o Ticket (fase recorded) e o acrescenta ao journal
//   render(id, { dir, state })              o Markdown do Ticket gravado: "<Label> (<by>, <data>) <id>" e uma tabela
//   nextId(tickets, prefix, issue)          <prefix>-<issue>-<seq>, seq = maior do journal + 1
// Schema do tipo: x-prefix ("TR", obrigatório para gravar), x-v (versão, padrão 1), x-label (cabeçalho), x-ref
// ("required": exige --ref '#N'). Journal: $FSD_STATE/tickets/journal.jsonl, um Ticket por linha, por papel (cada papel
// só escreve a própria pasta de estado). A sequência é lida e gravada sob tickets/.lock, então o journal é a única fonte.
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

/** Campos que só o comando preenche; a entrada que os traz é recusada, mesmo se o schema esquecer de listá-los. */
export const SCRIPT = ['kind', 'v', 'id', 'by', 'at'];
const REF = /^#([0-9]+)$/;
const defaultState = () => process.env.FSD_STATE || `${process.env.HOME}/.config/fsd-agents`;
/**
 * O caminho do journal de Tickets do papel.
 * @param {string} [state] A pasta de estado.
 * @returns {string} `<state>/tickets/journal.jsonl`.
 */
export function journalPath(state = defaultState()) {
  return join(state, 'tickets', 'journal.jsonl');
}

/**
 * O schema do tipo, ou null quando não existe.
 * @param {string} kind O tipo do Ticket.
 * @param {string} [dir] A pasta dos schemas.
 * @returns {any} O schema lido.
 * @throws {Error} Quando o schema existe mas não é JSON ou não pode ser lido.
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
  const r = [[].concat(s.type ?? 'any').join('|'), req ? 'obrigatório' : 'opcional'];
  if (s.enum) {
    r.push(`um de ${s.enum.join(', ')}`);
  }
  if ('const' in s) {
    r.push(`= ${JSON.stringify(s.const)}`);
  }
  for (const [k, w] of [
    ['minLength', 'mínimo'],
    ['maxLength', 'máximo'],
    ['minimum', 'mínimo'],
    ['maximum', 'máximo'],
    ['minItems', 'pelo menos'],
    ['maxItems', 'no máximo'],
  ]) {
    if (s[k] != null) {
      r.push(`${w} ${s[k]}${k.endsWith('Items') ? ' item(ns)' : ''}`);
    }
  }
  if (s.pattern) {
    r.push(`formato ${s.pattern}`);
  }
  return r.join(', ');
};
const CONDS = ['x-required-if', 'x-forbidden-if', 'x-min-items-if', 'x-const-if', 'x-one-of-required'];

/**
 * O modelo da entrada de um tipo.
 * @param {string} kind O tipo do Ticket.
 * @param {{ dir?: string }} [opts] `dir`: a pasta dos schemas.
 * @returns {{ ok: boolean, entry?: any, rules?: string[], errors?: string[] }} `entry` vai para stdout (JSON);
 *   `rules`, uma linha `# campo: regra` cada, para stderr.
 */
export function model(kind, { dir = DIR } = {}) {
  const schema = loadKind(kind, dir);
  if (!schema) {
    return { ok: false, errors: [`tipo desconhecido ${JSON.stringify(kind)}`] };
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
 * O próximo id de um prefixo e issue: o maior seq já gravado + 1.
 * @param {any[]} tickets Os Tickets do journal.
 * @param {string} prefix O x-prefix do tipo.
 * @param {number} issue O número do issue (0 sem issue).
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
 * Os Tickets do journal; linha cortada ou que não é JSON fica de fora.
 * @param {string} [state] A pasta de estado.
 * @returns {any[]} Um Ticket por linha válida.
 * @throws {Error} Quando o journal existe mas não pode ser lido.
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
 * Roda `fn` com tickets/.lock; dono morto é assumido; desiste depois de `waitMs` sem nunca gravar sem a trava.
 * @param {string} dir A pasta tickets/.
 * @param {() => any} fn O que roda com a trava.
 * @param {number} [waitMs] Quanto esperar pela trava.
 * @returns {any} O retorno de `fn`.
 * @throws {Error} `ELOCKED` quando a trava não vem a tempo; o que `fn` lançar.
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
        new Error(`journal travado${r.pid ? ` pelo pid ${r.pid}` : ''} há mais de ${waitMs} ms (${lock})`),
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
      pre = b[0] === 0x0a ? '' : '\n'; // linha cortada antes: o Ticket novo começa numa linha própria
    }
    writeSync(fd, `${pre}${line}\n`);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  chmodSync(file, mode);
}

/**
 * Grava um Ticket: valida a entrada, preenche os campos do script, valida o gravado e o acrescenta ao journal.
 * @param {string} kind O tipo do Ticket.
 * @param {any} entry A entrada do Baker.
 * @param {{ dir?: string, state?: string, user?: string, now?: () => Date, ref?: string, waitMs?: number }} [opts]
 *   `dir`: schemas; `state`: pasta de estado; `user`: o dono (padrão: o dono Unix do processo); `now`: o relógio;
 *   `ref`: `#N`, o issue; `waitMs`: espera pela trava.
 * @returns {{ ok: boolean, ticket?: any, errors?: string[] }} O Ticket gravado, ou os erros (nada gravado).
 */
export function record(kind, entry, opts = {}) {
  const { dir = DIR, state = defaultState(), now = () => new Date(), ref, waitMs } = opts;
  const schema = loadKind(kind, dir);
  if (!schema) {
    return { ok: false, errors: [`$.kind: tipo desconhecido ${JSON.stringify(kind)}`] };
  }
  const prefix = schema['x-prefix'];
  if (typeof prefix !== 'string' || !/^[A-Z][A-Z0-9]*$/.test(prefix)) {
    return { ok: false, errors: [`${kind}: o schema não tem x-prefix; este tipo não é um Ticket`] };
  }
  if (ref != null && !REF.test(ref)) {
    return { ok: false, errors: [`--ref: use #N (veio ${JSON.stringify(ref)})`] };
  }
  if (schema['x-ref'] === 'required' && ref == null) {
    return { ok: false, errors: [`--ref: ${kind} exige o issue (--ref '#N')`] };
  }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return { ok: false, errors: ['$: esperava object'] };
  }
  const errors = validate(schema, entry, { phase: 'entry' });
  for (const k of SCRIPT) {
    const msg = `$.${k}: preenchido pelo script, não envie`;
    if (Object.hasOwn(entry, k) && !errors.includes(msg)) {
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
 * Texto não confiável numa célula de tabela: sem quebrar a tabela, sem HTML e sem menção (@ não avisa ninguém).
 * @param {any} v O valor.
 * @returns {string} O texto escapado.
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
 * O Markdown de um Ticket gravado.
 * @param {string} id O id do Ticket.
 * @param {{ dir?: string, state?: string }} [opts] `dir`: schemas (para o x-label); `state`: a pasta de estado.
 * @returns {{ ok: boolean, markdown?: string, errors?: string[] }} O Markdown, ou o erro (id desconhecido).
 */
export function render(id, { dir = DIR, state = defaultState() } = {}) {
  const t = readJournal(state).findLast((x) => x.id === id);
  if (!t) {
    return { ok: false, errors: [`${id}: Ticket desconhecido em ${journalPath(state)}`] };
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
 * Prefixos repetidos entre os schemas: o journal é por papel, então um prefixo tem um tipo (e um escritor) só.
 * @param {string} [dir] A pasta dos schemas.
 * @returns {string[]} Uma linha por prefixo repetido.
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
