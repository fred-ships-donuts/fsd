// fsd-contract.mjs — contratos de entrega em JSON (F3.7). Sem E/S ao importar (os schemas são lidos sob demanda).
//   validate(schema, data, { phase, path })  erros de JSON Schema (subconjunto: type, required, properties,
//                                           additionalProperties, enum, const, minLength, maxLength, minimum, maximum,
//                                           pattern, items, minItems, maxItems, uniqueItems, oneOf + x-discriminator) e das
//                                           regras x-script, x-required-if, x-forbidden-if, x-min-items-if, x-const-if,
//                                           x-one-of-required. phase: 'entry' (o que o Baker envia) ou 'recorded' (padrão).
//   checkDelivery(data, { acceptance, changed, phase })  schema do tipo + Definition of Done (x-dod, x-dod-if) +
//                                           rastreabilidade do aceite (x-trace) + campo obrigatório por arquivo mudado (x-when-files)
//   loadSchema(kind) · KINDS
// x-dod: lista fixa do que é "pronto" para o tipo; a entrega traz dod: { <item>: true } para cada um (T3.7.4).
// x-trace: a entrega cita cada item numerado do aceite do card, de 1 a N, sem faltar nenhum (T3.7.5). N vem do card
// (acceptance = número de itens); sem o card, os itens têm de ir de 1 até o maior citado, sem buraco.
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
// x-script: caminhos relativos ao nó ("id", "steps[].k"); o caminho absoluto vira chave com [n] → [].
const norm = (p) => p.replace(/\[\d+\]/g, '[]');
// Os caminhos de `rel` ("steps[].k") presentes em `data`, já com o índice de cada item.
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
 * Condição de uma regra x-*-if, lida no objeto que carrega a palavra-chave. Chave `f`: escalar → igual, lista → o valor
 * pertence; `f.length` → tamanho da lista `f`. Várias chaves: todas valem. Campo ausente: não vale.
 * @param {any} obj O objeto que carrega a regra.
 * @param {Record<string, any>} [cond] O `if` da regra.
 * @returns {boolean} Se a condição vale.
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
  `quando ${Object.entries(cond)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.map((x) => JSON.stringify(x)).join('|') : JSON.stringify(v)}`)
    .join(' e ')}`;
const branchValues = (b, d) => {
  const p = b?.properties?.[d];
  return p == null ? [] : 'const' in p ? [p.const] : Array.isArray(p.enum) ? p.enum : [];
};

/**
 * Erros de JSON Schema (subconjunto) da entrada `data`.
 * @param {any} schema O schema (JSON).
 * @param {any} data O valor a conferir.
 * @param {string | { phase?: 'entry' | 'recorded', path?: string }} [opts] `phase`: `entry` (o que o Baker envia: campos
 *   de `x-script` são recusados e não contam no `required`) ou `recorded` (padrão: o schema inteiro). Uma string é o caminho.
 * @returns {string[]} Uma linha `caminho: regra` por erro.
 */
export function validate(schema, data, opts = {}) {
  const o = typeof opts === 'string' ? { path: opts } : opts;
  return walk(schema, data, o.path ?? '$', { phase: o.phase ?? 'recorded', script: new Set() });
}
function walk(schema, data, path, ctx) {
  const e = [];
  const entry = ctx.phase === 'entry';
  if (schema.type && !isType(data, schema.type)) {
    return [`${path}: esperava ${[].concat(schema.type).join('|')}, veio ${typeOf(data)}`];
  }
  if ('const' in schema && data !== schema.const) {
    e.push(`${path}: tem de ser ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.includes(data)) {
    e.push(`${path}: um de ${schema.enum.join(', ')} (veio ${JSON.stringify(data)})`);
  }
  if (typeof data === 'string') {
    if (schema.minLength != null && data.trim().length < schema.minLength) {
      e.push(`${path}: vazio ou curto demais (mínimo ${schema.minLength})`);
    }
    if (schema.maxLength != null && data.length > schema.maxLength) {
      e.push(`${path}: longo demais (máximo ${schema.maxLength})`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(data)) {
      e.push(`${path}: formato inválido (${schema.pattern})`);
    }
  }
  if (typeof data === 'number') {
    if (schema.minimum != null && data < schema.minimum) {
      e.push(`${path}: mínimo ${schema.minimum}`);
    }
    if (schema.maximum != null && data > schema.maximum) {
      e.push(`${path}: máximo ${schema.maximum}`);
    }
  }
  const sub = { phase: ctx.phase, script: ctx.script };
  if (Array.isArray(data)) {
    if (schema.minItems != null && data.length < schema.minItems) {
      e.push(`${path}: pelo menos ${schema.minItems} item(ns)`);
    }
    if (schema.maxItems != null && data.length > schema.maxItems) {
      e.push(`${path}: no máximo ${schema.maxItems} item(ns)`);
    }
    if (schema.uniqueItems && new Set(data.map((x) => JSON.stringify(x))).size !== data.length) {
      e.push(`${path}: itens repetidos`);
    }
    if (schema.items) {
      data.forEach((x, i) => e.push(...walk(schema.items, x, `${path}[${i}]`, sub)));
    }
  }
  if (typeOf(data) === 'object') {
    if (Array.isArray(schema['x-script']) && schema['x-script'].some((p) => typeof p !== 'string')) {
      e.push(`${path}: schema inválido: x-script só aceita caminhos (string)`); // como o oneOf sem discriminador
    } else if (Array.isArray(schema['x-script']) && schema['x-script'].length) {
      sub.script = new Set([...ctx.script, ...schema['x-script'].map((p) => norm(`${path}.${p}`))]);
      if (entry) {
        schema['x-script'].forEach((p) =>
          present(data, p, path).forEach((at) => e.push(`${at}: preenchido pelo script, não envie`)),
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
      need(k, 'obrigatório');
    }
    for (const r of schema['x-required-if'] || []) {
      if (holds(data, r.if)) {
        (r.fields || []).forEach((k) => need(k, `obrigatório ${when(r.if)}`));
      }
    }
    for (const r of schema['x-forbidden-if'] || []) {
      if (holds(data, r.if)) {
        (r.fields || []).filter((k) => has(data, k)).forEach((k) => e.push(`${path}.${k}: proibido ${when(r.if)}`));
      }
    }
    for (const r of schema['x-min-items-if'] || []) {
      const n = has(data, r.field) && Array.isArray(data[r.field]) ? data[r.field].length : 0;
      if (holds(data, r.if) && n < r.min && !(n === 0 && byScript(r.field))) {
        e.push(`${path}.${r.field}: pelo menos ${r.min} item(ns) ${when(r.if)}`);
      }
    }
    for (const r of schema['x-const-if'] || []) {
      if (holds(data, r.if) && has(data, r.field) && data[r.field] !== r.const) {
        e.push(`${path}.${r.field}: tem de ser ${JSON.stringify(r.const)} ${when(r.if)}`);
      }
    }
    for (const r of schema['x-one-of-required'] || []) {
      const n = (r.fields || []).filter((k) => has(data, k)).length;
      if ((!r.if || holds(data, r.if)) && n !== 1) {
        e.push(`${path}: exatamente um de ${r.fields.join(', ')} (veio ${n})${r.if ? ` ${when(r.if)}` : ''}`);
      }
    }
    // oneOf: um ramo fechado (additionalProperties: false) é a lista completa do que vale, e só ele recusa campo
    // desconhecido; com o ramo aberto, o nó fechado conhece também os campos do ramo. Sem ramo escolhido, vale só o erro do
    // discriminador (os campos dos ramos não viram "desconhecido").
    const branch = schema.oneOf ? pick(schema, data).branch : undefined;
    const closedHere =
      schema.additionalProperties === false && !(schema.oneOf && (!branch || branch.additionalProperties === false));
    const known = (k) => has(schema.properties, k) || (branch && has(branch.properties, k));
    const names = () => [
      ...new Set([...Object.keys(schema.properties || {}), ...Object.keys(branch?.properties || {})]),
    ];
    for (const [k, v] of Object.entries(data)) {
      if (byScript(k)) {
        continue; // já recusado no nó que declara o x-script
      } else if (has(schema.properties, k)) {
        e.push(...walk(schema.properties[k], v, `${path}.${k}`, sub));
      } else if (closedHere && !known(k)) {
        const allowed = ctx.allowed || branch ? ` (permitidos: ${names().join(', ')})` : '';
        e.push(`${path}.${k}: campo desconhecido${allowed}`);
      }
    }
  }
  if (schema.oneOf) {
    e.push(...oneOf(schema, data, path, sub)); // x-script do nó vale também no ramo
  }
  return [...new Set(e)]; // um campo declarado no nó e no ramo não repete o mesmo erro
}
// oneOf só com x-discriminator: o valor do campo escolhe o ramo (const ou enum em properties.<campo>) e só ele vale.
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
    return [`${path}: schema inválido: oneOf exige x-discriminator`];
  }
  if (typeOf(data) !== 'object') {
    return schema.type ? [] : [`${path}: esperava object, veio ${typeOf(data)}`];
  }
  if (!branch) {
    const all = schema.oneOf.flatMap((b) => branchValues(b, d));
    return [`${path}.${d}: um de ${all.join(', ')} (veio ${v === undefined ? 'nada' : JSON.stringify(v)})`];
  }
  return walk(branch, data, path, { ...ctx, allowed: true });
}
/**
 * Definition of Done: cada item de `x-dod`, e de `x-dod-if` cuja condição vale na entrega, tem de vir `true` em `dod`.
 * @param {any} schema O contrato do tipo.
 * @param {any} data A entrega.
 * @param {string} kind O tipo, para a mensagem.
 * @returns {string[]} Um erro por item que falta.
 */
export function dodErrors(schema, data, kind) {
  const rules = [{ items: schema['x-dod'] || [] }, ...(schema['x-dod-if'] || [])];
  return rules
    .filter((r) => !r.if || holds(data, r.if))
    .flatMap((r) =>
      (r.items || [])
        .filter((item) => data?.dod?.[item] !== true)
        .map((item) => `$.dod.${item}: falta na Definition of Done de ${kind}${r.if ? ` ${when(r.if)}` : ''}`),
    );
}
// x-when-files: { campo: [prefixos] } torna o campo obrigatório quando a entrega muda um arquivo sob um dos prefixos.
// Os arquivos são os de $.files mais os que o comando sabe que mudaram (changed, ex.: o diff do branch no fsd-pr).
/**
 * Confere uma entrega contra o contrato do tipo dela: schema, Definition of Done, rastreabilidade do aceite e campos
 * obrigatórios por arquivo mudado.
 * @param {any} data A entrega lida do JSON; `data.kind` escolhe o contrato.
 * @param {{ acceptance?: number, changed?: string[], phase?: 'entry' | 'recorded' }} [opts] `acceptance`: número de
 *   itens do aceite do card; `changed`: arquivos que o comando sabe que mudaram, somados a `data.files`; `phase`: como
 *   em `validate`.
 * @returns {{ kind: any, errors: string[] }} O tipo e a lista de erros (vazia quando a entrega vale).
 */
export function checkDelivery(data, { acceptance, changed = [], phase } = {}) {
  const kind = data?.kind;
  let schema;
  try {
    schema = loadSchema(kind);
  } catch {
    return { kind, errors: [`$.kind: tipo desconhecido ${JSON.stringify(kind)} (use: ${KINDS().join(', ')})`] };
  }
  const errors = [...validate(schema, data, { phase }), ...dodErrors(schema, data, kind)];
  const files = [...(Array.isArray(data?.files) ? data.files : []), ...changed]
    .filter((f) => typeof f === 'string')
    .map((f) => f.replace(/^\.\//, ''));
  for (const [field, prefixes] of Object.entries(schema['x-when-files'] || {})) {
    const hit = files.find((f) => prefixes.some((p) => f.startsWith(p)));
    if (hit && !data?.[field]) {
      errors.push(`$.${field}: obrigatório porque a entrega muda ${hit} (${prefixes.join(', ')})`);
    }
  }
  if (schema['x-trace'] && Array.isArray(data?.acceptance)) {
    const cited = new Set(data.acceptance.map((a) => a?.item).filter(Number.isInteger));
    const n = Number.isInteger(acceptance) ? acceptance : Math.max(0, ...cited);
    for (let i = 1; i <= n; i++) {
      if (!cited.has(i)) {
        errors.push(`$.acceptance: falta o item ${i} do aceite`);
      }
    }
    for (const i of cited) {
      if (i > n) {
        errors.push(`$.acceptance: item ${i} não existe no aceite (o card tem ${n})`);
      }
    }
  }
  return { kind, errors };
}

// T3.7.3: os comandos do time exigem o JSON do contrato na sessão nova (FSD_RUNNER=session).
// requireDelivery lê o arquivo, valida (schema + DoD + aceite) e confere com o que o comando sabe (expect: pr, head, verdict).
// saveDelivery grava como o fsd-deliver ($FSD_STATE/entregas/<kind>/<card>-<hora>.json, 0600, atômico).
import { writeFileSync as _w, mkdirSync as _m, renameSync as _r, readFileSync as _rd } from 'node:fs';
export const sessionRunner = () => process.env.FSD_RUNNER === 'session';
/**
 * Lê e confere a entrega que um comando do time recebeu em `--delivery`, e compara com o que o comando sabe.
 * @param {{ kind: string, file?: string, acceptance?: number, changed?: string[], expect?: Record<string, any>,
 *   fill?: Record<string, any> }} opts `kind`: contrato exigido; `file`: o JSON; `acceptance` e `changed`: como em
 *   `checkDelivery`; `expect`: campos que têm de bater (`head` aceita prefixo); `fill`: o que o comando preenche depois.
 * @returns {{ ok: boolean, errors: string[], data?: any }} `ok` sem erros; `data` é a entrega lida (com `fill`).
 */
export function requireDelivery({ kind, file, acceptance, changed, expect = {}, fill = {} }) {
  if (!file) {
    return {
      ok: false,
      errors: [
        `falta --delivery <arquivo.json> (contrato team/contracts/${kind}.schema.json; modelo: fsd-deliver modelo ${kind})`,
      ],
    };
  }
  let data;
  try {
    data = JSON.parse(_rd(file, 'utf8'));
  } catch (e) {
    return { ok: false, errors: [`${file}: não é JSON válido (${String(e.message).split('\n')[0]})`] };
  }
  for (const [k, v] of Object.entries(fill)) {
    if (data[k] == null) {
      data[k] = v;
    }
  } // o que o comando preenche depois (ex.: o número do PR novo)
  const errors = [];
  if (data.kind !== kind) {
    errors.push(`$.kind: este comando entrega ${kind} (veio ${JSON.stringify(data.kind)})`);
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
        `$.${k}: tem de ser ${JSON.stringify(k === 'head' ? String(v).slice(0, 12) : v)} (o que este comando está entregando), veio ${JSON.stringify(data[k])}`,
      );
    }
  }
  return { ok: !errors.length, errors, data };
}
export function saveDelivery(data, stateDir = process.env.FSD_STATE || `${process.env.HOME}/.config/fsd-agents`) {
  const dir = join(stateDir, 'entregas', data.kind);
  _m(dir, { recursive: true });
  const out = join(
      dir,
      `${data.card ?? data.ref?.slice(1) ?? 'x'}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
    ),
    tmp = `${out}.${process.pid}.tmp`;
  // Validação R1: no time nativo (FSD_STATE_ROOT) o grupo lê também (ACL da pasta do papel), para o supervisor conferir a entrega.
  _w(tmp, JSON.stringify(data, null, 1) + '\n', { mode: process.env.FSD_STATE_ROOT ? 0o660 : 0o600 });
  _r(tmp, out);
  return out;
}
