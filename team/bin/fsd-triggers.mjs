// fsd-triggers.mjs — o que o quadro e os PRs pedem ao supervisor além das filas (SPEC 1.6 e 1.7 da migração nativa). Puro.
//   reviewersOf(author)              quem revisa o PR de quem (nunca o próprio autor); autor humano ou desconhecido: Mel e Bob
//   orphanCards(prs, { onBoard, closes, columnOf, reviewed })   PR aberto sem card → cards de trabalho (noCard: true, n = número do PR)
//   stickyConflicts(prs, mem)       o conflito não some enquanto o GitHub recalcula
//   condState(lease, pr)             null (ainda não) | { done, text } da espera com condição; done = cumprida, senão impossível
//   CONDITIONS · validCond(cond)
export const CONDITIONS = ['merged', 'closed', 'approved', 'changes', 'new-head'];
const TEAM = { stuart: ['mel', 'bob'], mel: ['bob', 'kevin'], bob: ['mel', 'kevin'], kevin: ['mel', 'bob'] };
export const reviewersOf = (author) => TEAM[author] || ['mel', 'bob'];
export const isRole = (who) => Object.hasOwn(TEAM, who ?? '');
// Sem issue não há aceite numerado: a tarefa tem este item só.
export const NO_CARD_ACCEPTANCE = ['O PR faz o que a descrição diz e não quebra o que existe'];

export function orphanCards(prs, { onBoard, closes, columnOf, reviewed = () => [], roleOf }) {
  const out = [];
  for (const p of prs || []) {
    if (p.state !== 'OPEN' || p.isDraft || p.baseRefName !== 'develop' || closes(p.body).some((n) => onBoard.has(n))) {
      continue;
    }
    const column = columnOf(p);
    if (!['review', 'changes', 'mergeReady'].includes(column)) {
      continue;
    }
    const author = roleOf(p),
      mine = isRole(author);
    // Mudança pedida num PR de gente: quem corrige é a pessoa, então não é trabalho do time.
    out.push({
      n: p.number,
      column,
      blocked: column === 'changes' && !mine,
      noCard: true,
      pr: p.number,
      head: p.headRefOid,
      author: mine ? author : null,
      reviewers: reviewersOf(author),
      reviewedBy: reviewed(p),
      ...(p.mergeable === 'CONFLICTING' ? { conflict: true } : {}),
    });
  }
  return out;
}
// O GitHub recalcula o conflito a cada push na develop e responde UNKNOWN no meio: vale o último estado conhecido do mesmo head, senão a
// chave da tarefa alternaria e o autor receberia a mesma correção duas vezes. mem = { <pr>: head em conflito }; devolve o novo.
export function stickyConflicts(prs, mem) {
  const was = mem && typeof mem === 'object' ? mem : {},
    next = {};
  for (const p of prs || []) {
    if (p.mergeable === 'UNKNOWN' && was[p.number] === p.headRefOid) {
      p.mergeable = 'CONFLICTING';
    }
    if (p.mergeable === 'CONFLICTING') {
      next[p.number] = p.headRefOid;
    }
  }
  return next;
}
export const validCond = (c) =>
  !!c &&
  typeof c === 'object' &&
  Number.isInteger(c.pr) &&
  c.pr > 0 &&
  CONDITIONS.includes(c.on) &&
  (c.on !== 'new-head' || typeof c.head === 'string');
// pr = { number, state, headRefOid } com { approvers, changes } (reviewState).
export function condState({ cond }, pr, { approvers = [], changes = [] } = {}) {
  if (!validCond(cond) || !pr) {
    return null;
  }
  const n = `#${cond.pr}`,
    open = pr.state === 'OPEN';
  if (cond.on === 'merged' && pr.state === 'MERGED') {
    return { done: true, text: `${n} mesclado` };
  }
  if (cond.on === 'closed' && !open) {
    return { done: true, text: `${n} ${pr.state === 'MERGED' ? 'mesclado' : 'fechado'}` };
  }
  if (open && cond.on === 'approved' && approvers.length >= 2 && !changes.length) {
    return { done: true, text: `${n} com 2 aprovações` };
  }
  if (open && cond.on === 'changes' && changes.length) {
    return { done: true, text: `${n} mudanças pedidas por ${changes.join(',')}: fsd-review read ${cond.pr}` };
  }
  if (open && cond.on === 'new-head' && pr.headRefOid !== cond.head) {
    return { done: true, text: `${n} commit novo ${String(pr.headRefOid).slice(0, 7)}` };
  }
  return open
    ? null
    : {
        done: false,
        text: `${n} já está ${pr.state === 'MERGED' ? 'mesclado' : 'fechado'}: ${cond.on} não acontece mais`,
      };
}
