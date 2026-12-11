#!/usr/bin/env node
// fsd-usage — uso da conta do time (5h e semanal) sem gastar token do modelo (#193). O uso vem da statusline das sessões; o supervisor aplica
// o PAUSE a cada rodada (apply).
//   fsd-usage.mjs refresh   aplica agora o PAUSE por uso com o cache do time e o mostra
//   fsd-usage.mjs status    mostra o cache do time
//   fsd-usage.mjs statusline     statusLine da sessão nativa: grava os rate_limits do JSON no cache do papel (budgetOk do supervisor)
//   fsd-usage.mjs stop-failure   hook StopFailure (matcher rate_limit): a conta bateu no limite → PAUSE por uso na hora (freio
//                                reativo).
//   fsd-usage.mjs resume [--force]   o autor retoma o time (fsd-resume): apaga o PAUSE e o PAUSE.usage. Com o uso ainda acima do
//                                limite, recusa sem --force; com --force, a janela fica liberada até virar (PAUSE.usage-ack).
// Cache: usage.json na pasta de cada papel. Testes: FSD_USAGE_NOW=<ms> (relógio).
// PAUSE.usage marca a pausa por uso. Decisão do autor (2026-12-10): a pausa por uso NÃO sai sozinha. A janela virar, o uso baixar ou
// o tempo passar não retomam o time; só o autor retoma, com fsd-resume (resume abaixo).
import { readFileSync, writeFileSync, existsSync, rmSync, renameSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stateDir, stateRoot, roleStateDir, pausePath, AGENTS, CFG, clock, ghw, shareMode } from './fsd-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const now = () => Number(process.env.FSD_USAGE_NOW) || clock();
// Validação R12: o PAUSE e o PAUSE.usage são os do time (no nativo, na raiz do estado); o resto fica no estado de quem roda.
const P = (n) => (n === 'PAUSE' || n === 'PAUSE.usage' ? pausePath(n) : join(stateDir(), n));
const read = (f) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};
export function usageConfig() {
  const u = read(join(HERE, '..', 'agents.json'))?.claude_common?.usage;
  if (!(u?.stopPct > 0)) {
    throw new Error('agents.json → claude_common.usage sem stopPct');
  }
  return u;
}
export const readCache = () => read(P('usage.json'));
// Maior uso entre as janelas de 5h e semanal: {pct, window} ou null sem cache.
export function over(cache, stopPct) {
  let worst = null;
  for (const w of ['five_hour', 'seven_day']) {
    const p = Number(cache?.[w]?.utilization);
    if (p >= stopPct && (!worst || p > worst.pct)) {
      worst = { pct: p, window: w };
    }
  }
  return worst;
}
// Hora em que a janela reinicia: segundos (statusline), milissegundos ou ISO (endpoint). Sem ela, ou ilegível: null.
export function resetMs(v) {
  if (v == null || v === '') {
    return null;
  }
  const n = Number(v);
  if (Number.isFinite(n)) {
    return n <= 0 ? null : n < 1e11 ? n * 1000 : n;
  }
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}
export const WINDOW_MS = { five_hour: 5 * 3600000, seven_day: 7 * 24 * 3600000 };
// Liberação do autor (resume --force): { window, resets_at, at }. Vale até a janela liberada virar; depois é apagada.
function ack(cache) {
  const f = P('PAUSE.usage-ack'),
    a = read(f);
  if (!a) {
    return null;
  }
  const until = resetMs(a.resets_at) ?? Number(a.at || 0) + WINDOW_MS.seven_day;
  if (now() >= until) {
    rmSync(f, { force: true });
    return null;
  }
  return a;
}
// O que segura o time: as janelas acima do limite que o autor não liberou (resume --force). Mesmo formato de over().
/**
 * Janelas acima do limite que o autor não liberou com `resume --force`.
 * @param {object|null} cache uso do time (teamCache)
 * @param {number} stopPct limite em %
 * @returns {{pct:number,window:string}|null} a pior janela que segura o time, ou null
 */
export function blocking(cache, stopPct) {
  const free = ack(cache)?.windows || [];
  const rest = { ...cache };
  for (const w of free) {
    rest[w] = undefined;
  }
  return over(rest, stopPct);
}
// Devolve 'paused' (ligou agora) ou null. Nunca desliga: a retomada é só do autor (resume).
/**
 * Liga o PAUSE por uso; nunca o desliga (só o autor, com resume).
 * @param {object|null} cache uso do time (teamCache)
 * @param {{stopPct:number}} cfg claude_common.usage
 * @returns {'paused'|null} 'paused' quando ligou agora
 */
export function apply(cache, cfg) {
  const hit = blocking(cache, cfg.stopPct),
    mark = P('PAUSE.usage');
  if (hit) {
    if (existsSync(mark)) {
      return null;
    }
    pauseFor(
      { window: hit.window, resets_at: cache[hit.window].resets_at || null, pct: hit.pct },
      `Team account usage at ${hit.pct}% on the ${hit.window === 'five_hour' ? '5h' : 'weekly'} window (limit ${cfg.stopPct}%)`,
    );
    return 'paused';
  }
  return null;
}
// O autor retoma o time (fsd-resume). Apaga o PAUSE e o PAUSE.usage, inclusive um PAUSE feito à mão: retomar é a decisão dele.
// Com o uso ainda acima do limite: recusa sem force; com force, libera aquela janela até ela virar (senão a próxima rodada pausaria de novo).
// Devolve { ok, why }.
/**
 * O autor retoma o time (fsd-resume): apaga o PAUSE e o PAUSE.usage.
 * @param {object|null} cache uso do time (teamCache)
 * @param {{stopPct:number}} cfg claude_common.usage
 * @param {{force?:boolean}} [opts] force retoma com o uso ainda acima do limite
 * @returns {{ok:boolean,why:string}} resultado e mensagem
 */
export function resume(cache, cfg, { force = false } = {}) {
  const hit = blocking(cache, cfg.stopPct);
  if (hit && !force) {
    return {
      ok: false,
      why: `o uso da conta ainda está em ${Math.round(hit.pct)}% na janela ${hit.window === 'five_hour' ? 'de 5h' : 'semanal'} (limite ${cfg.stopPct}%): o time pausaria de novo. Use --force para retomar assim mesmo.`,
    };
  }
  if (hit) {
    // Libera todas as janelas que estão acima do limite agora; o ack vale até a mais tardia delas virar.
    const windows = ['five_hour', 'seven_day'].filter((w) => Number(cache?.[w]?.utilization) >= cfg.stopPct);
    const until = Math.max(...windows.map((w) => resetMs(cache[w].resets_at) ?? now() + WINDOW_MS[w]));
    writeFileSync(P('PAUSE.usage-ack'), JSON.stringify({ windows, resets_at: until, at: now() }));
  }
  const was = existsSync(P('PAUSE')) || existsSync(P('PAUSE.usage'));
  rmSync(P('PAUSE'), { force: true });
  rmSync(P('PAUSE.usage'), { force: true });
  ghw(
    [
      'issue',
      'comment',
      String(CFG.alert?.issue || 147),
      '--body',
      `Team resumed by the author (fsd-resume${hit ? ' --force, usage still over the limit' : ''}).`,
    ],
    {
      allowFail: true,
    },
  );
  return { ok: true, why: was ? 'time retomado: PAUSE apagado' : 'o time não estava em PAUSE' };
}
// Pausa por uso: cria o PAUSE só se não havia um (own diz se foi este script), grava o PAUSE.usage e comenta na #147.
function pauseFor(info, why) {
  const pause = P('PAUSE'),
    mark = P('PAUSE.usage');
  const own = !existsSync(pause);
  if (own) {
    writeFileSync(pause, `usage ${info.window} ${info.pct ?? ''}%\n`);
  }
  writeFileSync(mark, JSON.stringify({ ...info, own, at: now() }));
  ghw(
    [
      'issue',
      'comment',
      String(CFG.alert?.issue || 147),
      '--body',
      `${why}: ${own ? 'PAUSE created' : 'PAUSE was already on (kept as is)'}, agents wrap up and stop. The team stays paused until the author resumes it (fsd-resume), even after the window resets.`,
    ],
    { allowFail: true },
  );
}
// Freio reativo (hook StopFailure com matcher rate_limit): a conta já bateu no limite. Como toda pausa por uso, só o autor retoma.
/**
 * Freio reativo (StopFailure rate_limit): pausa o time na hora.
 * @param {{stopPct:number}} [cfg] claude_common.usage
 * @returns {boolean} true quando pausou ou pediu a pausa
 */
export function stopFailure(cfg = usageConfig()) {
  // Validação R12: no time nativo a sessão do papel não grava a raiz; pede a pausa na própria pasta e o supervisor a aplica.
  const role = process.env.FSD_AGENT;
  if (stateRoot() && process.env.FSD_RUNNER === 'session' && AGENTS.includes(role)) {
    writeFileSync(join(roleStateDir(role), 'PAUSE.request'), `${new Date(now()).toISOString()}\n`);
    return true;
  }
  if (existsSync(P('PAUSE.usage'))) {
    return false;
  }
  pauseFor(
    { window: 'reactive', resets_at: null, pct: null },
    'The team account hit its usage limit (StopFailure rate_limit)',
  );
  return true;
}
// budgetOk: o endpoint de uso recusa o token do time (#214), mas a statusline de cada sessão recebe os rate_limits da conta
// (T0.2.1). A statusline do papel grava o uso na pasta dele, no formato do cache (utilization = used_percentage), e o supervisor
// lê o mais recente entre os papéis. Janela já reiniciada (resets_at no passado) não conta.
export function fromStatusline(j, t = now()) {
  const rl = j?.rate_limits;
  if (!rl) {
    return null;
  }
  const w = (x) =>
    x && Number.isFinite(Number(x.used_percentage))
      ? { utilization: Number(x.used_percentage), resets_at: x.resets_at ?? null }
      : undefined;
  const c = { fetchedAt: t, source: 'statusline', five_hour: w(rl.five_hour), seven_day: w(rl.seven_day) };
  return c.five_hour || c.seven_day ? c : null;
}
export function teamCache(roles = AGENTS, t = now()) {
  const all = [readCache(), ...(stateRoot() ? roles.map((r) => read(join(roleStateDir(r), 'usage.json'))) : [])];
  // Janela já reiniciada não conta. Sem hora, vale pelo tamanho dela a partir da leitura: uma leitura velha não segura o time para sempre.
  const live = (x, w, at) => (x && (resetMs(x.resets_at) ?? Number(at) + WINDOW_MS[w]) > t ? x : undefined);
  let best = null;
  for (const c of all) {
    if (!c?.fetchedAt) {
      continue;
    }
    const k = {
      fetchedAt: c.fetchedAt,
      five_hour: live(c.five_hour, 'five_hour', c.fetchedAt),
      seven_day: live(c.seven_day, 'seven_day', c.fetchedAt),
    };
    if ((k.five_hour || k.seven_day) && (!best || k.fetchedAt > best.fetchedAt)) {
      best = k;
    }
  }
  return best;
}
export function statusline(input, t = now()) {
  let j = null;
  try {
    j = JSON.parse(input);
  } catch {}
  const c = fromStatusline(j, t);
  if (c) {
    const f = P('usage.json');
    try {
      writeFileSync(`${f}.tmp`, JSON.stringify(c), { mode: shareMode(0o600) });
      renameSync(`${f}.tmp`, f);
    } catch {}
  }
  // Custo acumulado da sessão (T6.3.4): o supervisor tira daí o custo de cada turno (fsd-consumo).
  const usd = Number(j?.cost?.total_cost_usd ?? NaN);
  if (j?.session_id && Number.isFinite(usd)) {
    const f = P('cost.json');
    try {
      writeFileSync(
        `${f}.tmp`,
        JSON.stringify({
          t,
          session: j.session_id,
          model: j.model?.id ?? null,
          usd,
          ms: Number(j.cost.total_api_duration_ms ?? NaN),
        }),
        { mode: shareMode(0o600) },
      );
      renameSync(`${f}.tmp`, f);
    } catch {}
  }
  const pct = (x) => (x ? `${Math.round(x.utilization)}%` : '-');
  return `fsd ${process.env.FSD_AGENT || ''} · 5h ${pct(c?.five_hour)} · semana ${pct(c?.seven_day)}`;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  if (cmd === 'refresh' || cmd === 'status' || cmd === 'resume') {
    (await import('./fsd-host.mjs')).relay('fsd-usage.mjs');
  }
  if (cmd === 'refresh') {
    try {
      apply(teamCache(), usageConfig());
      console.log(JSON.stringify(teamCache()));
    } catch (e) {
      console.error(`fsd-usage: ${e.message}`);
      process.exit(2);
    }
  } else if (cmd === 'status') {
    console.log(JSON.stringify(teamCache()));
  } else if (cmd === 'stop-failure') {
    try {
      stopFailure();
    } catch {}
    process.exit(0);
  } // hook: nunca falha o turno
  else if (cmd === 'resume') {
    try {
      const r = resume(teamCache(), usageConfig(), { force: process.argv.includes('--force') });
      (r.ok ? console.log : console.error)(`fsd-resume: ${r.why}`);
      process.exit(r.ok ? 0 : 1);
    } catch (e) {
      console.error(`fsd-resume: ${e.message}`);
      process.exit(2);
    }
  } else if (cmd === 'statusline') {
    let x = '';
    try {
      x = readFileSync(0, 'utf8');
    } catch {}
    console.log(statusline(x));
    process.exit(0);
  } // nunca falha
  else {
    console.error('uso: fsd-usage.mjs refresh|status|resume [--force]|stop-failure|statusline');
    process.exit(2);
  }
}
