// fsd-vigil.mjs — turno travado e time parado (SPEC 1.2 e 1.4 da migração nativa). Pura: hora, estado do hook e ferramentas entram por
// parâmetro. Quem lê os arquivos é o fsd-dispatch; quem para a sessão é a ação unstick.
//   turnStuck({ hook, tools, signalAt, firstSeen, now, cfg })   null (vivo) | { why, quietMin }
//   teamStall({ cards, sessions, actions, frozen, cooling, mem, now, cfg })   { mem, line } (line = o aviso, ou '')
//   cardStalls({ cards, now, cardMin })         [{ key, sig, line }] no formato do seenNew
import { COLUMNS } from './fsd-stages.mjs';

const MIN = 60000,
  SKEW = 5 * MIN;
const ms = (x) => {
  const v = typeof x === 'number' ? x : Date.parse(x ?? '');
  return Number.isFinite(v) ? v : null;
};
const min = (x) => Math.floor(x / MIN);

// cfg = timing.turn { silentMin, toolGraceMin, toolDefaultMin }. Sinal = o mais novo entre hook, ferramentas e statusline. Hora no futuro
// (relógio trocado) não conta: senão o papel nunca mais seria visto como parado. Sem sinal nenhum vale a primeira vez em que foi visto.
export function turnStuck({ hook, tools = [], signalAt = null, firstSeen = null, now, cfg }) {
  const list = (Array.isArray(tools) ? tools : []).filter(
    (t) => t && ms(t.started) !== null && ms(t.started) <= now + SKEW,
  );
  const ok = (t) => t !== null && t <= now + SKEW;
  // firstSeen só vale sem a hora do hook: ela é de agora na primeira rodada e esconderia um turno que já nasceu parado.
  const signal = Math.max(
    ...[ok(ms(hook?.at)) ? ms(hook?.at) : ms(firstSeen), ms(signalAt), ...list.map((t) => ms(t.started))].filter(ok),
    -Infinity,
  );
  if (!Number.isFinite(signal)) {
    return null;
  }
  const bash = list.filter((t) => t.tool === 'Bash'),
    other = list.filter((t) => t.tool !== 'Bash');
  if (bash.some((t) => now < ms(t.started) + (Number(t.timeoutMs) || 0) + Number(cfg.toolGraceMin) * MIN)) {
    return null;
  }
  const allowed = Number(other.length ? cfg.toolDefaultMin : cfg.silentMin) * MIN,
    quiet = Math.max(0, now - signal);
  if (quiet <= allowed) {
    return null;
  }
  const names = [...new Set(list.map((t) => String(t.tool || '?')))].join(', ');
  return { why: names ? `ferramenta ${names} sem fim` : 'sem sinal', quietMin: min(quiet) };
}

const OPEN = Object.keys(COLUMNS).filter((k) => k !== 'backlog' && k !== 'done');
// Há trabalho aberto, ninguém trabalha e o supervisor não tem o que fazer: depois de stallMin, um aviso com o card do topo. O mesmo quadro
// (cards, colunas e heads) só volta a avisar depois de repeatMin: o Kevin já sabe, e cada aviso custa um turno dele.
export function teamStall({
  cards = [],
  sessions = {},
  actions = [],
  frozen = false,
  cooling = {},
  stopped = [],
  mem = {},
  now,
  cfg,
}) {
  // Card só de papel parado pelo autor espera o autor, não é o time que parou.
  const open = cards.filter(
    (c) => OPEN.includes(c.column) && !c.blocked && !COLUMNS[c.column].who.every((r) => stopped.includes(r)),
  );
  const busy =
    Object.values(sessions).some((s) => s.state === 'working') ||
    actions.some((a) => a.type !== 'hold' && a.type !== 'inbox') ||
    Object.keys(cooling).length > 0;
  if (frozen || busy || !open.length) {
    return { mem: { ...mem, idleSince: null }, line: '' };
  }
  const idleSince = ms(mem.idleSince) ?? now,
    sig = open
      .map((c) => `${c.n}:${c.column}:${c.head || ''}`)
      .sort()
      .join(' ');
  const next = { ...mem, idleSince };
  if (now - idleSince < Number(cfg.stallMin) * MIN) {
    return { mem: next, line: '' };
  }
  if (mem.sig === sig && now - (ms(mem.toldAt) ?? -Infinity) < Number(cfg.repeatMin) * MIN) {
    return { mem: next, line: '' };
  }
  const c = open[0];
  return {
    mem: { ...next, sig, toldAt: now },
    line: `time parado há ${min(now - idleSince)} min com ${open.length} card(s) aberto(s): #${c.n} em ${COLUMNS[c.column].base} (${COLUMNS[c.column].who.join(', ')}) e o supervisor não tem tarefa para dar. Veja o que falta para ele andar.`,
  };
}
export function cardStalls({ cards = [], now, cardMin }) {
  return cards
    .filter(
      (c) =>
        OPEN.includes(c.column) && !c.blocked && ms(c.movedAt) !== null && now - ms(c.movedAt) >= Number(cardMin) * MIN,
    )
    .map((c) => ({
      key: `card:#${c.n}`,
      sig: `${c.column}@${new Date(ms(c.movedAt)).toISOString()}`,
      line: `parado: #${c.n} em ${COLUMNS[c.column].base} há ${min(now - ms(c.movedAt))} min, dono: ${COLUMNS[c.column].who.join('/')}`,
    }));
}
