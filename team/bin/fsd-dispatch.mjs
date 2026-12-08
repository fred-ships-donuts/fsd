// fsd-dispatch.mjs — a decisão do supervisor de sessões e mensageiro (F3.1, T3.1.1). Pura: sem arquivo, rede, relógio ou
// processo; tudo entra em `state` e sai como uma lista de ações. Quem executa (ligar, retomar, entregar, mesclar) é o laço da F3.2.
//
// state = {
//   now,                                    ms
//   paused,                                 PAUSE ligado (o único freio; vale também o PAUSE.usage)
//   budgetOk,                               orçamento de cota (false = como PAUSE para turnos novos)
//   maxConcurrent,                          quantos agentes podem estar trabalhando ao mesmo tempo (D4: 1, depois 2)
//   offline: 'byUrgency'|'wait'|'wake',     D11: mensagem para agente desligado (padrão byUrgency: urgente religa, comum espera)
//   sessions: { <papel>: { state: 'working'|'idle'|'off', id?, task? } }   task = { key } da tarefa em andamento
//   readyMin,                               quantos cards manter em cada fila Ready, puxados do Backlog (0 = não puxa)
//   cards[].author  papel do autor do PR (null = gente, undefined = sem PR) · .reviewers  quem revisa · .noCard  PR sem card (n = o PR) · .conflict
//   cards: (na ordem do quadro) [{ n, column, size?: 'S'|'M'|'L', held?, blocked?, unsized?, pr?, head?, reviewedBy?: [papel] }]   column = chave de COLUMNS; unsized = sem size:
//   messages: [{ id, from, to, text, urgent?, quiet? }]                   o que está no outbox, ainda não entregue; quiet não abre turno
//   deadlocks: [{ ref, key }]                                              de findDeadlocks (fsd-lib), sem juiz ainda
//   cooling: { <papel>: <até> }           o turno dele vem falhando (fsd-failures): sem turno até lá, e sem ocupar a vez dos outros
//   stopped: [papel]                        parado pelo autor (fsd-stop): nenhum turno, nenhuma tarefa; as mensagens esperam
//   heldTasks: [key]                        tarefa que travou vezes demais: ninguém a recebe até o card mudar
//   sessions[r].blown                       a conversa passou do limite da API: aposenta sem pedir nada nela
//   sessions[r].stuck = { why, quietMin }   turno travado (fsd-vigil)
//   judged: [ref]                                                          refs que já foram ao juiz
// }
// Ações (na ordem em que o laço executa):
//   { type: 'inbox', to, ids }                       destino trabalhando: vai para a caixa; o hook PostToolUse entrega
//   { type: 'turn', to, how: 'resume'|'wake', id?, task?, ids }   turno novo na mesma conversa (ocioso: stop + --resume <id>;
//                                                    desligado: religa pelo id ou abre sessão nova). Leva a tarefa e as mensagens juntas
//                                                    fresh: true = desligado com ctx ≥ endOfDayAt: conversa nova, não a cheia
//   { type: 'hold', to, ids, why }                   fica na caixa até o próximo turno do destino
//   { type: 'merge', n }                             card em Ready to Merge: o supervisor mescla (D2; o portão é o mergeGate)
//   { type: 'pull', n, column }                      card do Backlog para Ready: size:S → devReady, M e L → archReady (0 token)
//   { type: 'judge', ref }                           impasse: chama o juiz uma vez por ref
//   { type: 'endofday', to } · { type: 'retire', to } fim do dia: pede o fechamento; depois, aposenta a conversa (state.endOfDayAt,
//                                                    sessions[r].ctx e sessions[r].eod); ociosa com ctx ≥ sessions[r].urgentAt
//                                                    (a faixa 🔴 do guard, #216) vai direto ao retire
//   { type: 'unstick', to, id, why }                 turno travado: para a sessão e devolve a tarefa (vale sob PAUSE)
// Regras: PAUSE ou orçamento estourado → nenhum turno novo (a caixa de quem trabalha ainda recebe; o merge espera também).
// maxConcurrent conta quem já trabalha mais os turnos abertos nesta rodada. Prioridade dos turnos: correção primeiro
// (Changes Requested do Stuart), depois revisão, depois Ready for Development, depois arquitetura, depois triagem do Backlog,
// depois mensagens soltas.
// Dentro de cada coluna vale a posição no quadro, de cima para baixo (decisão do autor, 2026-11-25): cards vem nessa ordem e o número não conta.
// O Stuart pega um card por vez: com um card em Developing ou em Changes Requested, Ready for Development não sai para ele.
import { COLUMNS } from './fsd-stages.mjs';

export const TASK_OF = {
  // coluna → tarefas (papel e tipo do contrato da F3.7)
  archReady: [{ role: 'mel', kind: 'arquitetura' }],
  devReady: [{ role: 'stuart', kind: 'entrega-codigo' }],
  changes: [{ role: 'stuart', kind: 'correcao' }],
  review: [
    { role: 'mel', kind: 'revisao' },
    { role: 'bob', kind: 'qa' },
  ],
  // Validação R4: card já em andamento (Developing, Architecting) continua com a mesma chave da tarefa, então só volta depois que a
  // tarefa anterior terminou sem entrega (turno acabou, lease vencido, fim do dia): o card não fica parado.
  dev: [{ role: 'stuart', kind: 'entrega-codigo' }],
  arch: [{ role: 'mel', kind: 'arquitetura' }],
  // Validação R4 (decisão do autor): card no Backlog sem size: ganha um turno de triagem do Kevin (fsd-issue triage --entrega).
  backlog: [{ role: 'kevin', kind: 'triagem' }],
};
const PRIORITY = ['changes', 'review', 'dev', 'devReady', 'arch', 'archReady', 'backlog']; // correção primeiro; terminar antes de começar
// O conflito volta no mesmo head: a marca separa a tarefa dele da correção que já foi feita nesse head.
export const taskKey = (card, kind) =>
  `${kind}:#${card.n}${card.head ? `@${card.head}` : ''}${card.conflict ? '!conflito' : ''}`;
// Quem faz o quê num card: a correção é do autor do PR; a revisão, de quem revisa esse autor. O QA (Bob) precisa do aceite de um issue e de
// um PR que não é dele; sem isso, ele revisa.
export function tasksOf(col, c) {
  if (col === 'changes') {
    return c.author === null ? [] : [{ role: c.author || 'stuart', kind: 'correcao' }];
  }
  if (col !== 'review') {
    return TASK_OF[col];
  }
  return (c.reviewers || TASK_OF.review.map((t) => t.role)).map((role) => ({
    role,
    kind: role === 'bob' && !c.noCard ? 'qa' : 'revisao',
  }));
}

/**
 * Uma rodada do supervisor, pura: do estado (sessões, cards, mensagens) às ações a tomar.
 * @param {Record<string, any>} state State read in this round.
 * @returns {Record<string, any>[]} Actions, in order.
 */
export function decide(state) {
  /** @type {Record<string, any>} */
  const s = {
    offline: 'byUrgency',
    maxConcurrent: 1,
    sessions: {},
    cards: [],
    messages: [],
    deadlocks: [],
    judged: [],
    cooling: {},
    heldTasks: [],
    stopped: [],
    budgetOk: true,
    ...state,
  };
  const out = [];
  const frozen = s.paused || !s.budgetOk;
  const sess = (r) => s.sessions[r] || { state: 'off' };
  // #216: na faixa urgente do guard (se.urgentAt, de fsd-context.mjs) a conversa já não serve, mesmo abaixo do endOfDayAt.
  const urgent = (se) => se.urgentAt > 0 && (se.ctx || 0) >= se.urgentAt;
  const fresh = (se) =>
    se.state === 'off' && (se.restart || urgent(se) || (s.endOfDayAt && (se.ctx || 0) >= s.endOfDayAt))
      ? { fresh: true }
      : {};
  let busy = Object.values(s.sessions).filter((x) => x.state === 'working').length;
  const turned = new Set();
  const pendingFor = (r) => s.messages.filter((m) => m.to === r);

  // 0a. Turno travado: a sessão é parada antes de qualquer outra coisa dela; a tarefa volta na rodada seguinte.
  for (const r of Object.keys(s.sessions).sort()) {
    const se = s.sessions[r];
    if (se.state === 'working' && se.stuck && !s.cooling[r]) {
      out.push({
        type: 'unstick',
        to: r,
        ...(se.id ? { id: se.id } : {}),
        why: se.stuck.why,
        quietMin: se.stuck.quietMin,
      });
      turned.add(r);
    }
  }
  // 0b. Contexto estourado: pedir o fechamento gastaria turnos que a API recusa; a conversa sai e a tarefa volta numa nova.
  for (const r of Object.keys(s.sessions).sort()) {
    const se = s.sessions[r];
    if (se.blown && se.state !== 'working' && !s.cooling[r]) {
      out.push({ type: 'retire', to: r, ...(se.id ? { id: se.id } : {}), blown: true });
      turned.add(r);
    }
  }
  // 0. Fim do dia (T3.4.2, D12): sessão ociosa com contexto ≥ endOfDayAt recebe o pedido de fechamento (vale até sob PAUSE: é
  //    fechar, não começar); depois de pedido (eod) e com a sessão ociosa de novo, o supervisor a aposenta (retire, 0 token).
  //    sessions[r].restart = o papel pediu conversa nova (fsd-restart): ocioso, aposenta; desligado, o próximo turno já abre outra.
  for (const r of Object.keys(s.sessions).sort()) {
    const se = s.sessions[r];
    if (s.cooling[r] || s.stopped.includes(r) || turned.has(r)) {
      continue;
    }
    if (se.eodHold) {
      continue;
    } // validação R27: o fechamento já foi pedido 3 vezes e o Kevin avisado; o papel segue trabalhando
    if (!s.endOfDayAt && !se.restart && !urgent(se)) {
      continue;
    }
    // #216: o papel já fechou o dia pelo aviso do guard (passagem, push, fim do turno); o retire confere o disco e, se algo
    // ficou só nele, pede o push em vez de aposentar.
    if (se.state === 'idle' && (se.eod || se.restart || urgent(se))) {
      out.push({ type: 'retire', to: r, ...(se.id ? { id: se.id } : {}) });
      turned.add(r);
      continue;
    }
    if (se.state === 'idle' && s.endOfDayAt && (se.ctx || 0) >= s.endOfDayAt) {
      out.push({ type: 'endofday', to: r, ...(se.id ? { id: se.id } : {}) });
      turned.add(r);
      busy++;
    }
  }
  // 1. Mensagens para quem está trabalhando: caixa, a qualquer hora (até sob PAUSE: o agente está fechando o trabalho).
  for (const r of [...new Set(s.messages.map((m) => m.to))].sort()) {
    if (sess(r).state === 'working' && !turned.has(r)) {
      out.push({ type: 'inbox', to: r, ids: pendingFor(r).map((m) => m.id) });
    }
  }

  // 2. Tarefas do quadro, por prioridade. Um turno por papel por rodada; nunca para quem trabalha; nunca a mesma tarefa de novo.
  const stuartBusy = s.cards.some(
    (c) =>
      !c.blocked &&
      (c.column === 'dev' || (c.column === 'changes' && (c.author === undefined || c.author === 'stuart'))),
  );
  const tasks = [];
  for (const col of PRIORITY) {
    for (const c of s.cards.filter((x) => x.column === col && !x.blocked)) {
      for (const t of tasksOf(col, c)) {
        if (col === 'devReady' && stuartBusy) {
          continue;
        } // um card por vez para o Stuart
        if (col === 'backlog' && !c.unsized) {
          continue;
        } // já triado (tem size:): fica no Backlog até o autor puxar
        if (col === 'review' && (c.reviewedBy || []).includes(t.role)) {
          continue;
        } // já revisou este head
        tasks.push({ role: t.role, kind: t.kind, card: c, key: taskKey(c, t.kind) });
      }
    }
  }
  for (const t of tasks) {
    const se = sess(t.role);
    if (
      turned.has(t.role) ||
      se.state === 'working' ||
      se.task?.key === t.key ||
      s.cooling[t.role] ||
      s.stopped.includes(t.role) ||
      s.heldTasks.includes(t.key)
    ) {
      continue;
    }
    if (frozen || busy >= s.maxConcurrent) {
      continue;
    }
    const ids = pendingFor(t.role).map((m) => m.id);
    out.push({
      type: 'turn',
      to: t.role,
      how: se.state === 'idle' ? 'resume' : 'wake',
      ...(se.id ? { id: se.id } : {}),
      ...fresh(se),
      task: {
        key: t.key,
        kind: t.kind,
        n: t.card.n,
        ...(t.card.head ? { head: t.card.head } : {}),
        ...(t.card.noCard ? { pr: t.card.pr } : {}),
        ...(t.card.conflict ? { conflict: t.card.pr } : {}),
      },
      ids,
    });
    turned.add(t.role);
    busy++;
  }

  // 3. Mensagens para quem não trabalha e não ganhou turno com tarefa.
  for (const r of [...new Set(s.messages.map((m) => m.to))].sort()) {
    const se = sess(r);
    if (se.state === 'working' || turned.has(r)) {
      continue;
    }
    const list = pendingFor(r),
      ids = list.map((m) => m.id),
      urgent = list.some((m) => m.urgent);
    const wantsTurn = se.state === 'idle' || s.offline === 'wake' || (s.offline === 'byUrgency' && urgent);
    if (s.stopped.includes(r)) {
      out.push({ type: 'hold', to: r, ids, why: 'parado pelo autor (fsd-stop)' });
      continue;
    }
    if (list.every((m) => m.quiet)) {
      out.push({ type: 'hold', to: r, ids, why: 'sem pressa: vai no próximo turno' });
      continue;
    }
    if (s.cooling[r]) {
      out.push({ type: 'hold', to: r, ids, why: 'o turno dele vem falhando: espera a próxima tentativa' });
      continue;
    }
    if (!wantsTurn) {
      out.push({ type: 'hold', to: r, ids, why: 'desligado: entrega no próximo turno (SessionStart)' });
      continue;
    }
    if (frozen) {
      out.push({ type: 'hold', to: r, ids, why: 'PAUSE ou orçamento' });
      continue;
    }
    if (busy >= s.maxConcurrent) {
      out.push({ type: 'hold', to: r, ids, why: `maxConcurrent ${s.maxConcurrent}` });
      continue;
    }
    out.push({
      type: 'turn',
      to: r,
      how: se.state === 'idle' ? 'resume' : 'wake',
      ...(se.id ? { id: se.id } : {}),
      ...fresh(se),
      ids,
    });
    turned.add(r);
    busy++;
  }

  // 4. Merge (D2) e juiz: 0 token, fora do maxConcurrent; o PAUSE segura os dois.
  if (!s.paused) {
    for (const c of s.cards.filter((x) => x.column === 'mergeReady' && !x.blocked)) {
      out.push({ type: 'merge', n: c.pr ?? c.n });
    }
    for (const d of s.deadlocks) {
      if (!s.judged.includes(d.ref)) {
        out.push({ type: 'judge', ref: d.ref });
      }
    }
  }

  // 5. Backlog (decisão do autor, 2026-11-25): o supervisor mantém readyMin cards em cada fila Ready, do topo do quadro para baixo. Com size:, sem bloqueio e sem held (reservado, permanente ou com decisão pendente). O turno vem depois.
  if (!frozen && s.readyMin > 0) {
    const have = (col) => s.cards.filter((c) => c.column === col && !c.blocked).length;
    const count = { devReady: have('devReady'), archReady: have('archReady') };
    for (const c of s.cards) {
      if (c.column !== 'backlog' || c.blocked || c.held || !c.size) {
        continue;
      }
      const column = c.size === 'S' ? 'devReady' : 'archReady';
      if (count[column] >= s.readyMin) {
        continue;
      }
      out.push({ type: 'pull', n: c.n, column });
      count[column]++;
    }
  }
  return out;
}
export const COLUMN_KEYS = Object.keys(COLUMNS);
