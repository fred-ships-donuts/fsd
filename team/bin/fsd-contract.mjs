// fsd-contract.mjs — delivery contracts in JSON (F3.7). No I/O on import (schemas are read on demand).
//   validate(schema, data, { phase, path })  JSON Schema errors (subset: type, required, properties,
//                                           additionalProperties, enum, const, minLength, maxLength, minimum, maximum,
//                                           pattern, items, minItems, maxItems, uniqueItems, oneOf + x-discriminator) and
//                                           from the rules x-script, x-required-if, x-forbidden-if, x-min-items-if, x-const-if,
//                                           x-one-of-required. phase: 'entry' (what the Baker sends) or 'recorded' (default).
//   checkDelivery(data, { acceptance, changed, phase })  the kind's schema + Definition of Done (x-dod, x-dod-if) +
//                                           acceptance traceability (x-trace) + required field per changed file (x-when-files)
//   loadSchema(kind) · KINDS
// x-dod: fixed list of what "done" means for the kind; the delivery carries dod: { <item>: true } for each one (T3.7.4).
// x-trace: the delivery cites every numbered acceptance item of the card, from 1 to N, none missing (T3.7.5). N comes
// from the card (acceptance = number of items); without the card, the items must go from 1 to the highest cited, no gap.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'contracts');
export const KINDS = () =>
  readdirSync(DIR)
    .filter((f) => f.endsWith('.schema.json'))
    .map((f) => f.replace('.schema.json', ''))
    .sort();
export const loadSchema = (kind) => JSON.parse(readFileSync(join(DIR, `${kind}.schema.json`), 'utf8'));

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const isType = (v, t) =>
  (Array.isArray(t) ? t : [t]).some((x) => x === typeOf(v) || (x === 'number' && typeof v === 'number'));
const has = (o, k) => o != null && typeof o === 'object' && Object.hasOwn(o, k);
// x-script: paths relative to the node ("id", "steps[].k"); the absolute path becomes a key with [n] → [].
const norm = (p) => p.replace(/\[\d+\]/g, '[]');
// The paths of `rel` ("steps[].k") present in `data`, already with each item's index.
function present(data, rel, path) {
  const m = /^([^.[\]]+)((?:\[\])*)(?:\.(.+))?$/.exec(rel);
  if (!m || !has(data, m[1])) {
    return [];
  }
  let found = [{ v: data[m[1]], p: `${path}.${m[1]}` }];
  for (let i = 0; i < m[2].length / 2; i++) {
    found = found.flatMap(({ v, p }) => (Array.isArray(v) ? v.map((x, j) => ({ v: x, p: `${p}[${j}]` })) : []));
  }
  return m[3] ? found.flatMap(({ v, p }) => present(v, m[3], p)) : found.map(({ p }) => p);
}
/**
 * Condition of an x-*-if rule, read on the object that carries the keyword. Key `f`: scalar → equal, list → the value
 * belongs; `f.length` → size of the list `f`. Several keys: all must hold. Absent field: does not hold.
 * @param {any} obj The object that carries the rule.
 * @param {Record<string, any>} [cond] The rule's `if`.
 * @returns {boolean} Whether the condition holds.
 */
export function holds(obj, cond = {}) {
  return Object.entries(cond).every(([key, want]) => {
    let got;
    if (key.endsWith('.length') && !has(obj, key)) {
      const f = key.slice(0, -'.length'.length);
      if (!has(obj, f) || !Array.isArray(obj[f])) {
        return false;
      }
      got = obj[f].length;
    } else if (has(obj, key)) {
      got = obj[key];
    } else {
      return false;
    }
    return Array.isArray(want) ? want.includes(got) : got === want;
  });
}
const when = (cond = {}) =>
  `when ${Object.entries(cond)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.map((x) => JSON.stringify(x)).join('|') : JSON.stringify(v)}`)
    .join(' and ')}`;
const branchValues = (b, d) => {
  const p = b?.properties?.[d];
  return p == null ? [] : 'const' in p ? [p.const] : Array.isArray(p.enum) ? p.enum : [];
};

/**
 * JSON Schema (subset) errors of the input `data`.
 * @param {any} schema The schema (JSON).
 * @param {any} data The value to check.
 * @param {string | { phase?: 'entry' | 'recorded', path?: string }} [opts] `phase`: `entry` (what the Baker sends:
 *   `x-script` fields are refused and do not count in `required`) or `recorded` (default: the whole schema). A string is
 *   the path.
 * @returns {string[]} One `path: rule` line per error.
 */
export function validate(schema, data, opts = {}) {
  const o = typeof opts === 'string' ? { path: opts } : opts;
  return walk(schema, data, o.path ?? '$', { phase: o.phase ?? 'recorded', script: new Set() });
}
function walk(schema, data, path, ctx) {
  const e = [];
  const entry = ctx.phase === 'entry';
  if (schema.type && !isType(data, schema.type)) {
    return [`${path}: expected ${[].concat(schema.type).join('|')}, got ${typeOf(data)}`];
  }
  if ('const' in schema && data !== schema.const) {
    e.push(`${path}: must be ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.includes(data)) {
    e.push(`${path}: one of ${schema.enum.join(', ')} (got ${JSON.stringify(data)})`);
  }
  if (typeof data === 'string') {
    if (schema.minLength != null && data.trim().length < schema.minLength) {
      e.push(`${path}: empty or too short (minimum ${schema.minLength})`);
    }
    if (schema.maxLength != null && data.length > schema.maxLength) {
      e.push(`${path}: too long (maximum ${schema.maxLength})`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(data)) {
      e.push(`${path}: invalid format (${schema.pattern})`);
    }
  }
  if (typeof data === 'number') {
    if (schema.minimum != null && data < schema.minimum) {
      e.push(`${path}: minimum ${schema.minimum}`);
    }
    if (schema.maximum != null && data > schema.maximum) {
      e.push(`${path}: maximum ${schema.maximum}`);
    }
  }
  const sub = { phase: ctx.phase, script: ctx.script };
  if (Array.isArray(data)) {
    if (schema.minItems != null && data.length < schema.minItems) {
      e.push(`${path}: at least ${schema.minItems} item(s)`);
    }
    if (schema.maxItems != null && data.length > schema.maxItems) {
      e.push(`${path}: at most ${schema.maxItems} item(s)`);
    }
    if (schema.uniqueItems && new Set(data.map((x) => JSON.stringify(x))).size !== data.length) {
      e.push(`${path}: repeated items`);
    }
    if (schema.items) {
      data.forEach((x, i) => e.push(...walk(schema.items, x, `${path}[${i}]`, sub)));
    }
  }
  if (typeOf(data) === 'object') {
    if (Array.isArray(schema['x-script']) && schema['x-script'].some((p) => typeof p !== 'string')) {
      e.push(`${path}: invalid schema: x-script only accepts paths (string)`); // like oneOf without a discriminator
    } else if (Array.isArray(schema['x-script']) && schema['x-script'].length) {
      sub.script = new Set([...ctx.script, ...schema['x-script'].map((p) => norm(`${path}.${p}`))]);
      if (entry) {
        schema['x-script'].forEach((p) =>
          present(data, p, path).forEach((at) => e.push(`${at}: filled in by the script, do not send it`)),
        );
      }
    }
    const byScript = (k) => entry && sub.script.has(norm(`${path}.${k}`));
    const need = (k, rule) => {
      if (!has(data, k) && !byScript(k)) {
        e.push(`${path}.${k}: ${rule}`);
      }
    };
    for (const k of schema.required || []) {
      need(k, 'required');
    }
    for (const r of schema['x-required-if'] || []) {
      if (holds(data, r.if)) {
        (r.fields || []).forEach((k) => need(k, `required ${when(r.if)}`));
      }
    }
    for (const r of schema['x-forbidden-if'] || []) {
      if (holds(data, r.if)) {
        (r.fields || []).filter((k) => has(data, k)).forEach((k) => e.push(`${path}.${k}: forbidden ${when(r.if)}`));
      }
    }
    for (const r of schema['x-min-items-if'] || []) {
      const n = has(data, r.field) && Array.isArray(data[r.field]) ? data[r.field].length : 0;
      if (holds(data, r.if) && n < r.min && !(n === 0 && byScript(r.field))) {
        e.push(`${path}.${r.field}: at least ${r.min} item(s) ${when(r.if)}`);
      }
    }
    for (const r of schema['x-const-if'] || []) {
      if (holds(data, r.if) && has(data, r.field) && data[r.field] !== r.const) {
        e.push(`${path}.${r.field}: must be ${JSON.stringify(r.const)} ${when(r.if)}`);
      }
    }
    for (const r of schema['x-one-of-required'] || []) {
      const n = (r.fields || []).filter((k) => has(data, k)).length;
      if ((!r.if || holds(data, r.if)) && n !== 1) {
        e.push(`${path}: exactly one of ${r.fields.join(', ')} (got ${n})${r.if ? ` ${when(r.if)}` : ''}`);
      }
    }
    // oneOf: a closed branch (additionalProperties: false) is the full list of what is valid, and only it refuses an
    // unknown field; with an open branch, the closed node also knows the branch's fields. With no branch chosen, only
    // the discriminator error counts (the branch fields do not become "unknown").
    const branch = schema.oneOf ? pick(schema, data).branch : undefined;
    const closedHere =
      schema.additionalProperties === false && !(schema.oneOf && (!branch || branch.additionalProperties === false));
    const known = (k) => has(schema.properties, k) || (branch && has(branch.properties, k));
    const names = () => [
      ...new Set([...Object.keys(schema.properties || {}), ...Object.keys(branch?.properties || {})]),
    ];
    for (const [k, v] of Object.entries(data)) {
      if (byScript(k)) {
        continue; // already refused on the node that declares the x-script
      } else if (has(schema.properties, k)) {
        e.push(...walk(schema.properties[k], v, `${path}.${k}`, sub));
      } else if (closedHere && !known(k)) {
        const allowed = ctx.allowed || branch ? ` (allowed: ${names().join(', ')})` : '';
        e.push(`${path}.${k}: unknown field${allowed}`);
      }
    }
  }
  if (schema.oneOf) {
    e.push(...oneOf(schema, data, path, sub)); // the node's x-script also applies in the branch
  }
  return [...new Set(e)]; // a field declared on the node and on the branch does not repeat the same error
}
// oneOf only with x-discriminator: the field's value picks the branch (const or enum in properties.<field>) and only
// that branch applies.
function pick(schema, data) {
  const d = schema['x-discriminator'];
  if (typeof d !== 'string' || !d) {
    return { error: 'schema' };
  }
  const v = typeOf(data) === 'object' && has(data, d) ? data[d] : undefined;
  return { d, v, branch: v === undefined ? undefined : schema.oneOf.find((b) => branchValues(b, d).includes(v)) };
}
function oneOf(schema, data, path, ctx) {
  const { error, d, v, branch } = pick(schema, data);
  if (error) {
    return [`${path}: invalid schema: oneOf requires x-discriminator`];
  }
  if (typeOf(data) !== 'object') {
    return schema.type ? [] : [`${path}: expected object, got ${typeOf(data)}`];
  }
  if (!branch) {
    const all = schema.oneOf.flatMap((b) => branchValues(b, d));
    return [`${path}.${d}: one of ${all.join(', ')} (got ${v === undefined ? 'nothing' : JSON.stringify(v)})`];
  }
  return walk(branch, data, path, { ...ctx, allowed: true });
}
/**
 * Definition of Done: every item of `x-dod`, and of each `x-dod-if` whose condition holds on the delivery, must be
 * `true` in `dod`.
 * @param {any} schema The kind's contract.
 * @param {any} data The delivery.
 * @param {string} kind The kind, for the message.
 * @returns {string[]} One error per missing item.
 */
export function dodErrors(schema, data, kind) {
  const rules = [{ items: schema['x-dod'] || [] }, ...(schema['x-dod-if'] || [])];
  return rules
    .filter((r) => !r.if || holds(data, r.if))
    .flatMap((r) =>
      (r.items || [])
        .filter((item) => data?.dod?.[item] !== true)
        .map((item) => `$.dod.${item}: missing from the Definition of Done of ${kind}${r.if ? ` ${when(r.if)}` : ''}`),
    );
}
// x-when-files: { field: [prefixes] } makes the field required when the delivery changes a file under one of the
// prefixes. The files are those in $.files plus the ones the command knows changed (changed, e.g. the branch diff in
// fsd-pr).
/**
 * Checks a delivery against its kind's contract: schema, Definition of Done, acceptance traceability and fields
 * required per changed file.
 * @param {any} data The delivery read from JSON; `data.kind` picks the contract.
 * @param {{ acceptance?: number, changed?: string[], phase?: 'entry' | 'recorded' }} [opts] `acceptance`: number of
 *   acceptance items on the card; `changed`: files the command knows changed, added to `data.files`; `phase`: as in
 *   `validate`.
 * @returns {{ kind: any, errors: string[] }} The kind and the list of errors (empty when the delivery is valid).
 */
export function checkDelivery(data, { acceptance, changed = [], phase } = {}) {
  const kind = data?.kind;
  let schema;
  try {
    schema = loadSchema(kind);
  } catch {
    return { kind, errors: [`$.kind: unknown kind ${JSON.stringify(kind)} (use: ${KINDS().join(', ')})`] };
  }
  const errors = [...validate(schema, data, { phase }), ...dodErrors(schema, data, kind)];
  const files = [...(Array.isArray(data?.files) ? data.files : []), ...changed]
    .filter((f) => typeof f === 'string')
    .map((f) => f.replace(/^\.\//, ''));
  for (const [field, prefixes] of Object.entries(schema['x-when-files'] || {})) {
    const hit = files.find((f) => prefixes.some((p) => f.startsWith(p)));
    if (hit && !data?.[field]) {
      errors.push(`$.${field}: required because the delivery changes ${hit} (${prefixes.join(', ')})`);
    }
  }
  if (schema['x-trace'] && Array.isArray(data?.acceptance)) {
    const cited = new Set(data.acceptance.map((a) => a?.item).filter(Number.isInteger));
    const n = Number.isInteger(acceptance) ? acceptance : Math.max(0, ...cited);
    for (let i = 1; i <= n; i++) {
      if (!cited.has(i)) {
        errors.push(`$.acceptance: missing acceptance item ${i}`);
      }
    }
    for (const i of cited) {
      if (i > n) {
        errors.push(`$.acceptance: item ${i} is not in the acceptance (the card has ${n})`);
      }
    }
  }
  return { kind, errors };
}

// T3.7.3: the team commands require the contract JSON in the new session (FSD_RUNNER=session).
// requireDelivery reads the file, validates it (schema + DoD + acceptance) and checks it against what the command knows
// (expect: pr, head, verdict). saveDelivery saves it the way fsd-deliver does
// ($FSD_STATE/entregas/<kind>/<card>-<time>.json, 0600, atomic).
import { writeFileSync as _w, mkdirSync as _m, renameSync as _r, readFileSync as _rd } from 'node:fs';
export const sessionRunner = () => process.env.FSD_RUNNER === 'session';
/**
 * Reads and checks the delivery a team command received in `--delivery`, and compares it with what the command knows.
 * @param {{ kind: string, file?: string, acceptance?: number, changed?: string[], expect?: Record<string, any>,
 *   fill?: Record<string, any> }} opts `kind`: required contract; `file`: the JSON; `acceptance` and `changed`: as in
 *   `checkDelivery`; `expect`: fields that must match (`head` accepts a prefix); `fill`: what the command fills in later.
 * @returns {{ ok: boolean, errors: string[], data?: any }} `ok` with no errors; `data` is the delivery read (with `fill`).
 */
export function requireDelivery({ kind, file, acceptance, changed, expect = {}, fill = {} }) {
  if (!file) {
    return {
      ok: false,
      errors: [
        `missing --delivery <file.json> (contract team/contracts/${kind}.schema.json; template: fsd-deliver template ${kind})`,
      ],
    };
  }
  let data;
  try {
    data = JSON.parse(_rd(file, 'utf8'));
  } catch (e) {
    return { ok: false, errors: [`${file}: is not valid JSON (${String(e.message).split('\n')[0]})`] };
  }
  for (const [k, v] of Object.entries(fill)) {
    if (data[k] == null) {
      data[k] = v;
    }
  } // what the command fills in later (e.g. the new PR number)
  const errors = [];
  if (data.kind !== kind) {
    errors.push(`$.kind: this command delivers ${kind} (got ${JSON.stringify(data.kind)})`);
  } else {
    errors.push(...checkDelivery(data, { acceptance, changed }).errors);
  }
  for (const [k, v] of Object.entries(expect)) {
    if (v == null) {
      continue;
    }
    const ok = k === 'head' ? typeof data.head === 'string' && String(v).startsWith(data.head) : data[k] === v;
    if (!ok) {
      errors.push(
        `$.${k}: must be ${JSON.stringify(k === 'head' ? String(v).slice(0, 12) : v)} (what this command is delivering), got ${JSON.stringify(data[k])}`,
      );
    }
  }
  return { ok: !errors.length, errors, data };
}
/**
 * Saves a valid delivery under the state folder, atomically (temp file and rename).
 * @param {any} data The delivery; `data.kind` picks the subfolder and `data.card` (or `data.ref`) names the file.
 * @param {string} [stateDir] The state folder (default: $FSD_STATE or ~/.config/fsd-agents).
 * @returns {string} The path of the saved file.
 */
export function saveDelivery(data, stateDir = process.env.FSD_STATE || `${process.env.HOME}/.config/fsd-agents`) {
  const dir = join(stateDir, 'entregas', data.kind);
  _m(dir, { recursive: true });
  const out = join(
      dir,
      `${data.card ?? data.ref?.slice(1) ?? 'x'}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
    ),
    tmp = `${out}.${process.pid}.tmp`;
  // Validation R1: in the native team (FSD_STATE_ROOT) the group can read it too (ACL of the role folder), so the
  // supervisor can check the delivery.
  _w(tmp, JSON.stringify(data, null, 1) + '\n', { mode: process.env.FSD_STATE_ROOT ? 0o660 : 0o600 });
  _r(tmp, out);
  return out;
}
