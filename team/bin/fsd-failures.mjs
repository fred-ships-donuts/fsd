// fsd-failures.mjs — a mesma ação que falha de novo e de novo (SPEC 1.3 da migração nativa). Pura; o laço guarda em failures.json.
//   sigOf(a)                        a assinatura: tipo, destino e tarefa ou PR
//   fail(store, a, error, now, o)   { store, tell: 'kevin'|'author'|null, entry }   o.soft = recusa (só o Kevin fica sabendo)
//   pass(store, a)                  store sem a assinatura (deu certo)
//   waiting(store, a, now)          true = ainda no intervalo entre duas tentativas
//   coolingRoles(store, now)        { <papel>: <até> } dos turnos em espera: não contam como ocupados nem recebem turno
//   prune(store, now)               esquece o que não falha há um dia
const MIN = 60000;
export const TELL_KEVIN = 3,
  TELL_AUTHOR = 10;
export const BACKOFF = [0, 1, 2, 4, 8, 16, 30]; // minutos depois da 1ª, 2ª… falha (a 1ª tenta na rodada seguinte); a última vale para as demais
const ROLE_ACTIONS = ['turn', 'endofday', 'retire', 'unstick'];
export const sigOf = (a) => [a.type, a.to ?? a.n ?? a.ref ?? '', a.task?.key ?? a.column ?? ''].join('|');
const clean = (s) => (s && typeof s === 'object' && !Array.isArray(s) ? s : {});
export function fail(store, a, error, now, { soft = false } = {}) {
  const s = clean(store),
    k = sigOf(a),
    p = clean(s[k]),
    n = (Number(p.n) || 0) + 1;
  const entry = {
    n,
    first: p.first ?? now,
    last: now,
    retryAt: now + BACKOFF[Math.min(n, BACKOFF.length) - 1] * MIN,
    error: String(error ?? '').slice(0, 300),
    type: a.type,
    ...(ROLE_ACTIONS.includes(a.type) ? { role: a.to } : {}),
    ...(soft ? { soft: true } : {}),
  };
  const author = !soft && (n === TELL_AUTHOR || (n === TELL_KEVIN && a.to === 'kevin')); // quem falha é o Kevin: ele não tem como receber o aviso
  return { store: { ...s, [k]: entry }, entry, tell: author ? 'author' : n === TELL_KEVIN ? 'kevin' : null };
}
export function pass(store, a) {
  const s = { ...clean(store) };
  delete s[sigOf(a)];
  return s;
}
export const waiting = (store, a, now) => (Number(clean(clean(store)[sigOf(a)]).retryAt) || 0) > now;
export function coolingRoles(store, now) {
  const out = {};
  for (const e of Object.values(clean(store))) {
    if (e?.role && Number(e.retryAt) > now) {
      out[e.role] = Math.max(out[e.role] || 0, Number(e.retryAt));
    }
  }
  return out;
}
export const prune = (store, now) =>
  Object.fromEntries(Object.entries(clean(store)).filter(([, e]) => Number(e?.last) > now - 24 * 60 * MIN));
