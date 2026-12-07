#!/usr/bin/env node
// fsd-usage — uso da conta do time (5h e semanal) sem gastar token do modelo (#193). O uso vem da statusline das sessões; o supervisor aplica
// o PAUSE a cada rodada (apply).
//   fsd-usage.mjs refresh   aplica agora o PAUSE por uso com o cache do time e o mostra
//   fsd-usage.mjs status    mostra o cache do time
//   fsd-usage.mjs statusline     statusLine da sessão nativa: grava os rate_limits do JSON no cache do papel (budgetOk do supervisor)
//   fsd-usage.mjs stop-failure   hook StopFailure (matcher rate_limit): a conta bateu no limite → PAUSE por uso na hora (freio
//                                reativo). Sai por usage.reactiveHoldMin.
// Cache: usage.json na pasta de cada papel. Testes: FSD_USAGE_NOW=<ms> (relógio).
// PAUSE.usage marca a pausa por uso; o PAUSE só é apagado quando foi este script que o criou (own: true). Um PAUSE feito à mão
// antes do limite continua depois que a janela volta.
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
// Devolve 'paused' (ligou agora), 'resumed' (desligou agora) ou null.
export function apply(cache, cfg) {
  const hit = over(cache, cfg.stopPct),
    pause = P('PAUSE'),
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
  if (!existsSync(mark)) {
    return null;
  }
  // Marca ilegível: não dá para dizer se o PAUSE é nosso. Sai só a marca; o PAUSE fica para o autor.
  const m = read(mark);
  if (!m || typeof m !== 'object') {
    rmSync(mark, { force: true });
    return null;
  }
  let back;
  if (m.window === 'reactive') {
    back = now() - m.at > (Number(cfg.reactiveHoldMin) || 60) * 60000;
  } else {
    // Volta pela hora marcada (no nativo ninguém lê o uso com o time pausado), por uma leitura da janela seguinte, ou, sem hora nenhuma,
    // depois do tamanho da janela.
    const w = cache?.[m.window],
      was = resetMs(m.resets_at),
      next = resetMs(w?.resets_at);
    back =
      (was !== null && now() >= was) ||
      (next !== null && (was === null || next > was) && Number(w.utilization) < cfg.stopPct) ||
      (was === null && now() - Number(m.at || 0) > (WINDOW_MS[m.window] || WINDOW_MS.five_hour));
  }
  if (!back) {
    return null;
  }
  if (m.own) {
    rmSync(pause, { force: true });
  }
  rmSync(mark, { force: true });
  return 'resumed';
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
      `${why}: ${own ? 'PAUSE created' : 'PAUSE was already on (kept as is)'}, agents wrap up and stop. ${own ? 'It is removed when the window resets.' : 'The manual PAUSE stays after the window resets.'}`,
    ],
    { allowFail: true },
  );
}
// Freio reativo (hook StopFailure com matcher rate_limit): a conta já bateu no limite. Sem resets_at, a pausa sai depois de
// usage.reactiveHoldMin minutos; se a conta ainda estiver no limite, a próxima sessão bate de novo e pausa outra vez.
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
  if (cmd === 'refresh' || cmd === 'status') {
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
  else if (cmd === 'statusline') {
    let x = '';
    try {
      x = readFileSync(0, 'utf8');
    } catch {}
    console.log(statusline(x));
    process.exit(0);
  } // nunca falha
  else {
    console.error('uso: fsd-usage.mjs refresh|status|stop-failure|statusline');
    process.exit(2);
  }
}
