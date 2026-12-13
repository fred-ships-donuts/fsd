// fsd-status.mjs — o status de cada Baker em três camadas (#346). Sem E/S ao importar.
//   base      RESTING · CHILLED · BAKING                          (o hook do Stop grava só esta camada)
//   declared  PROOFING com reason query | contest | proof | step-review
//   lock      OVERPROOFED · FLAT · COLLAPSED · FROZEN
// Mostrado = o lock, se houver; senão BAKING se um turno roda; senão o declarado, se houver; senão a base.
// setStatus é o único que grava: um arquivo por papel (statusFile), relido sob trava antes de gravar (são vários
// escritores: hook, supervisor, fsd-stop) e trocado por rename. Lixo no arquivo vale como base RESTING com aviso: um status
// ilegível não pode parar o supervisor (S23).
//   import { setStatus, readStatus, shown } from './fsd-status.mjs'
import { readFileSync, writeFileSync, renameSync, mkdirSync, chmodSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { roleStateDir, stateDir, stateRoot, shareMode, clock } from './fsd-lib.mjs';
import { takePidFile, freePidFile } from './fsd-pid.mjs';

/** As três camadas, da mais fraca à mais forte. */
export const LAYERS = /** @type {const} */ (['base', 'declared', 'lock']);
/** Os status da base (o hook do Stop grava só esta camada). */
export const BASE = /** @type {const} */ (['RESTING', 'CHILLED', 'BAKING']);
/** Os status de lock: valem sobre tudo. */
export const LOCKS = /** @type {const} */ (['OVERPROOFED', 'FLAT', 'COLLAPSED', 'FROZEN']);
/** Os motivos do PROOFING declarado. */
export const PROOFING_REASONS = /** @type {const} */ (['query', 'contest', 'proof', 'step-review']);
/** Os oito status. */
export const STATUSES = /** @type {const} */ ([...BASE, 'PROOFING', ...LOCKS]);
/** Sai do lock ou limpa o declarado (status Ticket `to: none`); a base nunca fica vazia. */
export const NONE = 'none';

/** @typedef {{ value: string, reason?: string, at: string, by: string }} Layer */
/** @typedef {{ base: Layer, declared: Layer | null, lock: Layer | null }} Status */

/**
 * O arquivo de status do papel; só o fsd-status o grava. Sem FSD_STATE_ROOT (um uid só) todos os papéis dividem o stateDir, então
 * cada um tem o seu status/<papel>.json.
 * @param {string} role o papel
 * @returns {string} <roleStateDir>/status.json, ou <stateDir>/status/<papel>.json sem a raiz
 */
export const statusFile = (/** @type {string} */ role) =>
  stateRoot() ? join(roleStateDir(role), 'status.json') : join(stateDir(), 'status', `${role}.json`);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const resting = () => ({ value: 'RESTING', at: new Date(0).toISOString(), by: 'fsd-status' });

/**
 * O valor vale para a camada?
 * @param {string} layer base, declared ou lock
 * @param {any} value o status
 * @param {any} [reason] o motivo do PROOFING
 * @returns {boolean} true quando a camada aceita o valor (e o motivo)
 */
export function validFor(layer, value, reason) {
  if (layer === 'base') {
    return BASE.includes(value);
  }
  if (layer === 'declared') {
    return value === 'PROOFING' && PROOFING_REASONS.includes(reason);
  }
  return layer === 'lock' && LOCKS.includes(value);
}
const goodLayer = (layer, v) =>
  v &&
  typeof v === 'object' &&
  validFor(layer, v.value, v.reason) &&
  typeof v.at === 'string' &&
  typeof v.by === 'string';

/**
 * Lê o status gravado de um papel. Camada ilegível vale como ausente (a base, como RESTING); o arquivo ilegível, como só a
 * base RESTING, com aviso no stderr.
 * @param {string} role o papel
 * @param {(msg: string) => void} [warn] para onde vai o aviso
 * @returns {Status} as três camadas
 */
export function readStatus(role, warn = (m) => process.stderr.write(`fsd-status: ${m}\n`)) {
  let raw;
  try {
    raw = readFileSync(statusFile(role), 'utf8');
  } catch (e) {
    if (/** @type {any} */ (e).code !== 'ENOENT') {
      warn(`${role}: status ilegível (${/** @type {any} */ (e).code}); vale RESTING`);
    }
    return { base: resting(), declared: null, lock: null };
  }
  let j;
  try {
    j = JSON.parse(raw);
  } catch {
    j = null;
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) {
    warn(`${role}: status.json não é um objeto JSON; vale RESTING`);
    return { base: resting(), declared: null, lock: null };
  }
  const bad = LAYERS.filter((l) => j[l] != null && !goodLayer(l, j[l]));
  if (bad.length) {
    warn(`${role}: camada inválida em status.json (${bad.join(', ')}); vale como ausente`);
  }
  return {
    base: goodLayer('base', j.base) ? j.base : resting(),
    declared: goodLayer('declared', j.declared) ? j.declared : null,
    lock: goodLayer('lock', j.lock) ? j.lock : null,
  };
}

/**
 * O status mostrado: o lock; senão BAKING se um turno roda; senão o declarado; senão a base.
 * @param {Status} st as três camadas (readStatus)
 * @param {boolean} turnRunning um turno do papel está rodando agora
 * @returns {{ status: string, reason?: string, layer: 'base'|'declared'|'lock' }} o que aparece para o Expo e no painel
 */
export function shownOf(st, turnRunning) {
  if (st.lock) {
    return { status: st.lock.value, layer: 'lock' };
  }
  if (turnRunning) {
    return { status: 'BAKING', layer: 'base' };
  }
  if (st.declared) {
    return { status: st.declared.value, reason: st.declared.reason, layer: 'declared' };
  }
  return { status: st.base.value, layer: 'base' };
}

/**
 * O status mostrado de um papel, lido do disco.
 * @param {string} role o papel
 * @param {{ turnRunning?: boolean }} [o] um turno roda agora (quem chama sabe: o supervisor pelo estado do hook)
 * @returns {{ status: string, reason?: string, layer: 'base'|'declared'|'lock' }} ver shownOf
 */
export const shown = (role, { turnRunning = false } = {}) => shownOf(readStatus(role), turnRunning);

function withStatusLock(role, fn, waitMs = 5000) {
  const lock = `${statusFile(role)}.lock`;
  const end = Date.now() + waitMs;
  for (;;) {
    const r = takePidFile(lock);
    if (r.ok) {
      break;
    }
    if (Date.now() >= end) {
      throw Object.assign(new Error(`status de ${role} travado${r.pid ? ` pelo pid ${r.pid}` : ''} (${lock})`), {
        code: 'ELOCKED',
      });
    }
    sleep(5 + Math.floor(Math.random() * 20));
  }
  try {
    return fn();
  } finally {
    freePidFile(lock);
  }
}

/**
 * O único que grava um status. Relê o arquivo sob a trava, troca só a camada pedida e grava por rename.
 * `none` sai do lock ou limpa o declarado; a base não aceita `none`.
 * @param {string} role o papel
 * @param {'base'|'declared'|'lock'} layer a camada
 * @param {string} value o status, ou `none`
 * @param {{ by: string, reason?: string, waitMs?: number }} o `by`: quem grava (fsd-session, fsd-dispatch, fsd-stop…);
 *   `reason`: o motivo do PROOFING; `waitMs`: espera pela trava
 * @returns {{ before: Status, after: Status }} as camadas antes e depois
 * @throws {Error} camada ou valor fora da lista, sem `by`, ou a trava que não vem a tempo (`ELOCKED`)
 */
export function setStatus(role, layer, value, { by, reason, waitMs } = /** @type {any} */ ({})) {
  if (!LAYERS.includes(layer)) {
    throw new Error(`camada desconhecida: ${layer} (base, declared ou lock)`);
  }
  if (!by || typeof by !== 'string') {
    throw new Error('setStatus sem by: diga quem grava');
  }
  const clear = value === NONE;
  if (clear ? layer === 'base' : !validFor(layer, value, reason)) {
    throw new Error(
      layer === 'declared'
        ? `declared aceita PROOFING com reason ${PROOFING_REASONS.join(' | ')}, ou none (veio ${value}${reason ? ` ${reason}` : ''})`
        : `${layer} aceita ${(layer === 'base' ? BASE : [...LOCKS, NONE]).join(' | ')} (veio ${value})`,
    );
  }
  const file = statusFile(role);
  mkdirSync(dirname(file), { recursive: true });
  return withStatusLock(
    role,
    () => {
      const before = readStatus(role);
      const entry = { value, ...(layer === 'declared' ? { reason } : {}), at: new Date(clock()).toISOString(), by };
      const after = { ...before, [layer]: clear ? null : entry };
      const tmp = `${file}.${process.pid}.tmp`;
      const mode = shareMode(0o600);
      try {
        writeFileSync(tmp, JSON.stringify(after) + '\n', { mode });
        chmodSync(tmp, mode);
        renameSync(tmp, file);
      } catch (e) {
        rmSync(tmp, { force: true });
        throw e;
      }
      return { before, after };
    },
    waitMs,
  );
}
