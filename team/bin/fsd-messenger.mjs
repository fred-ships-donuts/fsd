// fsd-messenger.mjs — mensagens entre agentes (F3.3). O remetente é o dono Unix do arquivo no outbox, nunca o texto (A4).
//   say(msg, { from })            fsd-say: grava $FSD_STATE/outbox/<from>/<id>.json (0600). O from só escolhe a pasta
//   collect({ uidToRole })        o supervisor lê os outboxes: { messages, rejected }. from = uidToRole(dono do arquivo);
//                                 sem usuário Unix por papel (antes da E2), cai no nome da pasta e marca trusted: false
//   deliver(m)                    põe na caixa do destino ($FSD_STATE/inbox/<to>, a mesma do fsd-inbox) e tira do outbox
//   hook(event, input)            hook da sessão nova (FSD_RUNNER=session): PostToolUse e UserPromptSubmit entregam a caixa
//                                 como additionalContext e marcam "working"; Stop marca "idle"; SessionStart e UserPromptSubmit
//                                 reinjetam o cartão da tarefa (fsd-task.mjs) ($FSD_STATE/session-state/<agente>.json)
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  statSync,
  unlinkSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  AGENTS,
  CFG,
  stateDir,
  stateRoot,
  roleStateDir,
  shareMode,
  inboxAppend,
  inboxDrain,
  noticeLine,
  clock,
} from './fsd-lib.mjs';
import { checkDelivery } from './fsd-contract.mjs';
import { loadCard, loadTask, saveTask, clearCard } from './fsd-task.mjs';
import { list as leases } from './fsd-lease.mjs';
import { ctxOf, blownOf } from './fsd-eod.mjs';

// Outbox de um papel: <estado do papel>/outbox/<papel>. Validação R1: no time nativo, a pasta do papel, que só ele e o supervisor gravam.
export const outboxDir = (role) => (role ? join(roleStateDir(role), 'outbox', role) : join(stateDir(), 'outbox'));
const atomic = (f, data) => {
  const tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, data, { mode: shareMode(0o600) });
  renameSync(tmp, f);
};

// quiet: não abre turno; vai junto do próximo (avisos dos comandos, que o supervisor já cobre com a tarefa).
export function say({ to, text, urgent = false, quiet = false, ref }, { from }) {
  const m = {
    kind: 'message',
    from,
    to,
    text,
    urgent: !!urgent,
    ...(quiet ? { quiet: true } : {}),
    ...(ref ? { ref } : {}),
  };
  const { errors } = checkDelivery(m);
  if (!AGENTS.includes(from)) {
    errors.push(`$.from: ${JSON.stringify(from)} não é um agente (FSD_AGENT)`);
  }
  if (from === to) {
    errors.push('$.to: mensagem para si mesmo');
  }
  if (errors.length) {
    return { ok: false, errors };
  }
  const dir = outboxDir(from);
  mkdirSync(dir, { recursive: true, mode: shareMode(0o700) });
  const id = `${Date.now()}-${randomBytes(3).toString('hex')}`;
  const file = join(dir, `${id}.json`);
  const { from: _ignored, ...body } = m; // o remetente não vai no arquivo: vem do dono
  atomic(file, JSON.stringify({ ...body, at: new Date().toISOString() }) + '\n');
  return { ok: true, id, file };
}

// Usuário Unix de cada papel: agents.json → agents.<papel>.unix_user (padrão fsd-<papel>), resolvido pelo getent. Sem nenhum → null.
export function defaultUidToRole() {
  const map = new Map();
  for (const a of AGENTS) {
    const u = CFG.agents[a].unix_user || `fsd-${a}`;
    try {
      const line = execFileSync('getent', ['passwd', u], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      const uid = Number(line.split(':')[2]);
      if (Number.isInteger(uid)) {
        map.set(uid, a);
      }
    } catch {}
  }
  return map.size ? (uid) => map.get(uid) || null : null;
}
export function collect({ uidToRole = defaultUidToRole() } = {}) {
  const messages = [],
    rejected = [];
  // Com a raiz do time nativo, só o outbox de cada papel na pasta dele; um outbox/<outro> que o papel crie na própria pasta não é lido.
  let roles = stateRoot() ? [...AGENTS] : [];
  if (!stateRoot()) {
    try {
      roles = readdirSync(outboxDir());
    } catch {
      return { messages, rejected };
    }
  }
  for (const dirRole of roles.sort()) {
    let files = [];
    try {
      files = readdirSync(outboxDir(dirRole))
        .filter((f) => f.endsWith('.json'))
        .sort();
    } catch {
      continue;
    }
    for (const f of files) {
      const file = join(outboxDir(dirRole), f);
      let body, st;
      try {
        st = statSync(file);
        body = JSON.parse(readFileSync(file, 'utf8'));
      } catch (e) {
        rejected.push({ file, errors: [`ilegível: ${e.message}`] });
        continue;
      }
      const from = uidToRole ? uidToRole(st.uid) : AGENTS.includes(dirRole) ? dirRole : null;
      const m = { kind: 'message', ...body, from };
      delete m.at;
      const errors = from ? checkDelivery(m).errors : [`remetente desconhecido (uid ${st.uid})`];
      if (from && m.to === from) {
        errors.push('$.to: mensagem para si mesmo');
      }
      if (errors.length) {
        rejected.push({ file, from, errors });
        continue;
      }
      messages.push({
        id: f.replace(/\.json$/, ''),
        file,
        from,
        to: m.to,
        text: m.text,
        urgent: !!m.urgent,
        ...(m.quiet ? { quiet: true } : {}),
        ...(m.ref ? { ref: m.ref } : {}),
        trusted: !!uidToRole,
      });
    }
  }
  return { messages, rejected };
}
export const messageText = (m) => `${m.urgent ? '[urgente] ' : ''}${m.ref ? `${m.ref}: ` : ''}${m.text}`;
// consume: tira do outbox sem pôr na caixa (a mensagem foi junto no texto do turno, validação R23).
export function consume(m) {
  try {
    unlinkSync(m.file);
  } catch {}
}
export function deliver(m) {
  inboxAppend(m.to, m.from, messageText(m));
  consume(m);
}

const stateFile = (agent) => join(roleStateDir(agent), 'session-state', `${agent}.json`);
export const sessionState = (agent) => {
  try {
    return JSON.parse(readFileSync(stateFile(agent), 'utf8'));
  } catch {
    return null;
  }
};
export function hook(event, input = {}, agent = process.env.FSD_AGENT) {
  if (!AGENTS.includes(agent)) {
    return null;
  }
  // Validação R11: no fim do turno o hook grava também o contexto da conversa (o transcript é do papel; o supervisor lê o número aqui).
  const mark = (state, ctx, more = {}) => {
    mkdirSync(join(roleStateDir(agent), 'session-state'), { recursive: true });
    atomic(
      stateFile(agent),
      JSON.stringify({
        state,
        at: new Date(clock()).toISOString(),
        session_id: input.session_id || null,
        ...(ctx ? { ctx } : {}),
        ...more,
      }) + '\n',
    );
  };
  const ctx = () => (input.transcript_path ? ctxOf(input.transcript_path) : 0);
  // Validação R29: as portas do Stop numa corrente só; o idle só é gravado quando nenhuma bloqueia (senão a rodada seguinte via o papel
  // ocioso e cortava a continuação).
  if (event === 'Stop') {
    const g = stopChain(input) || stopGate(agent);
    if (g) {
      return g;
    }
    mark('idle', ctx());
    return null;
  }
  // Validação R3: um turno que acaba por erro da API (StopFailure: rate limit, sobrecarga) ou uma sessão parada/morta (SessionEnd)
  // não pode deixar o estado em working para sempre, senão o papel nunca mais recebe turno.
  // O supervisor vê o erro e se a conversa estourou (aí nenhum turno nela volta a funcionar: ela é aposentada).
  if (event === 'StopFailure') {
    mark('idle', ctx(), {
      error: String(input.error || input.error_type || 'erro da API').slice(0, 80),
      ...(input.transcript_path && blownOf(input.transcript_path) ? { blown: true } : {}),
    });
    return null;
  }
  if (event === 'SessionEnd') {
    mark('off');
    return null;
  }
  if (!['PostToolUse', 'UserPromptSubmit', 'SessionStart'].includes(event)) {
    return null;
  }
  if (event !== 'SessionStart') {
    mark('working');
  }
  // T3.4.5: o cartão da tarefa volta ao abrir a sessão e a cada mensagem nova (não a cada ferramenta).
  const card = event === 'PostToolUse' ? '' : loadCard(agent);
  const n = event === 'SessionStart' ? [] : inboxDrain(agent); // no SessionStart a caixa já sai pelo fsd-inbox drain
  const parts = [card, n.length ? `[fsd-mensagens: ${n.length}]\n${n.map(noticeLine).join('\n')}` : ''].filter(Boolean);
  return parts.length ? { hookSpecificOutput: { hookEventName: event, additionalContext: parts.join('\n\n') } } : null;
}
// T3.7.6: com tarefa ativa, o turno só termina com a entrega válida do card (fsd-deliver grava em entregas/<contrato>/<card>-*.json)
// feita depois do início da tarefa. Sem ela: bloqueia com "continue: falta …", no máximo MAX_BLOCKS vezes por tarefa (contador
// próprio: stop_hook_active fica true depois de qualquer bloqueio); na última, deixa parar e avisa o Kevin.
export const MAX_BLOCKS = 3;
// Os guards do time (contexto, pedido ao autor) na ordem, com o mesmo input; o primeiro bloqueio vale. Só na sessão nova.
const BIN = fileURLToPath(new URL('.', import.meta.url));
export const STOP_GUARDS = ['fsd-context-guard', 'fsd-stop-guard'];
export function stopChain(
  input,
  {
    run = (g) =>
      spawnSync(join(BIN, g), {
        input: JSON.stringify(input),
        encoding: 'utf8',
        env: { ...process.env, FSD_STOP_CHAIN: '1' },
        timeout: 8000,
      }),
  } = {},
) {
  if (process.env.FSD_RUNNER !== 'session') {
    return null;
  }
  for (const g of STOP_GUARDS) {
    let o = null;
    try {
      o = JSON.parse(
        String(run(g)?.stdout || '')
          .trim()
          .split('\n')
          .pop() || 'null',
      );
    } catch {}
    if (o?.decision === 'block') {
      return o;
    }
  }
  return null;
}
// Validação R26: o turno do fim do dia (o supervisor marca <estado do papel>/session-state/<papel>.eod) termina sem a entrega.
// Pedido de conversa nova (fsd-restart).
export const restartFile = (agent) => join(roleStateDir(agent), 'session-state', `${agent}.restart`);
export const eodFile = (agent) => join(roleStateDir(agent), 'session-state', `${agent}.eod`);
/**
 * O arquivo foi gravado no instante `at` ou depois? (#347) Compara em milissegundos inteiros: o carimbo de um arquivo (utimes com
 * segundos fracionários, ou o sistema de arquivos) volta com o mtimeMs 0,001 ms abaixo do valor gravado em metade dos casos no CI
 * (1797019119300 → 1797019119299.999), e a entrega válida parecia anterior à tarefa.
 * @param {number} mtimeMs O mtime do arquivo, em ms (fracionário).
 * @param {number} at O início da tarefa, em ms inteiros.
 * @returns {boolean} true se o arquivo não é anterior ao início.
 */
export const notBefore = (mtimeMs, at) => Math.round(mtimeMs) >= at;
/**
 * A tarefa tem entrega válida: um arquivo do card na pasta de entregas do contrato, gravado no início da tarefa ou depois (R44, #347).
 * @param {{contract:string, n:number, at:number}} task O contrato, o número do card e o início da tarefa (ms).
 * @param {string} [agent] O papel (pasta dele no time nativo); sem ele, a pasta de estado de quem roda.
 * @returns {boolean} true com uma entrega válida.
 */
export function hasDelivery(task, agent) {
  const d = join(agent ? roleStateDir(agent) : stateDir(), 'entregas', task.contract);
  try {
    return readdirSync(d).some(
      (f) => f.startsWith(`${task.n}-`) && f.endsWith('.json') && notBefore(statSync(join(d, f)).mtimeMs, task.at),
    );
  } catch {
    return false;
  }
}
function stopGate(agent) {
  const t = loadTask(agent);
  if (!t) {
    return null;
  }
  if (hasDelivery(t, agent)) {
    clearCard(agent);
    return null;
  } // R26: entrega válida, o cartão não volta mais
  // R26: esperando um colega (lease ativo) ou no fechamento do dia, o turno termina sem a entrega.
  if (existsSync(eodFile(agent))) {
    return null;
  }
  try {
    if (leases().some((l) => l.agent === agent)) {
      return null;
    }
  } catch {}
  if ((t.blocks || 0) >= MAX_BLOCKS) {
    // R26: avisa o Kevin uma vez por tarefa, não a cada Stop seguinte.
    if (!t.notified) {
      if (agent !== 'kevin') {
        say(
          {
            to: 'kevin',
            text: `${agent} terminou o turno sem a entrega válida de ${t.kind} #${t.n} depois de ${MAX_BLOCKS} avisos.`,
            ref: `#${t.n}`,
          },
          { from: agent },
        );
      }
      saveTask(agent, { ...t, notified: true });
    }
    return null;
  }
  saveTask(agent, { ...t, blocks: (t.blocks || 0) + 1 });
  return {
    decision: 'block',
    reason: `continue: falta a entrega válida de ${t.kind} #${t.n}. Escreva o JSON do contrato team/contracts/${t.contract}.schema.json com a Definition of Done e rode fsd-deliver <arquivo.json>${t.acceptance ? ` --acceptance ${t.acceptance}` : ''}. Sem entrega válida o card não anda.`,
  };
}
export const _test = { stateFile, existsSync };
