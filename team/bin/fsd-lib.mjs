// fsd-lib.mjs — código comum dos comandos fsd-* (agentes do fred-ships-donuts).
// Saídas curtas, uma linha quando possível. Códigos de saída: 0 ok · 1 regra não cumprida · 2 uso · 3 transitório · 4 GitHub/rede.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  appendFileSync,
  renameSync,
  readdirSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BIN = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(BIN, '..');
export const CFG = JSON.parse(readFileSync(join(ROOT, 'agents.json'), 'utf8'));
export const REPO = process.env.FSD_REPO_SLUG || CFG.board?.repo || 'fred-ships-donuts/fsd';
// Tipos de branch (<tipo>/<n>-<slug> com tarefa, <tipo>/<slug> sem): os mesmos tipos de commit do commitlint, mais feature.
export const BRANCH_TYPES = [
  'feature',
  'feat',
  'fix',
  'docs',
  'chore',
  'refactor',
  'test',
  'perf',
  'build',
  'ci',
  'style',
  'revert',
];
export const REPO_DIR = process.env.FSD_REPO || join(BIN, '..', '..'); // o clone em que team/bin/ mora
export const ME = process.env.FSD_AGENT || '';
export const AGENTS = Object.keys(CFG.agents);
export const today = () => new Date().toISOString().slice(0, 10);
export const REVIEWERS = CFG.reviewers || ['mel', 'bob'];
// Dono de cada coluna: quem é avisado quando um card chega nela (fora os avisos próprios de cada comando).
// Etapas do quadro e donos de cada fila: só em fsd-stages.mjs.
import { STAGE, OWNERS, WHO, stageName, ownersOf } from './fsd-stages.mjs';
import { timing } from './fsd-timing.mjs';
import { cardColumn, prFromGh } from './fsd-column.mjs';
export { STAGE, OWNERS, WHO, stageName, ownersOf };
export { cardColumn, prFromGraphQL, prFromGh, PR_GRAPHQL } from './fsd-column.mjs';
const NAME = String(process.argv[1] || 'fsd')
  .split('/')
  .pop();
// die lança; nunca sai do processo. Quem chama pode tratar (o laço do fsd-dispatch falha a rodada e segue); sem tratamento, o comando
// termina aqui, com a mensagem como ela é e o código dela. Outro erro leva o nome do comando na frente (ENOENT → 2, sem código → 4).
class Fatal extends Error {
  constructor(msg, code) {
    super(msg);
    this.code = code;
  }
}
function quit(e) {
  if (e instanceof Fatal) {
    console.log(e.message);
    process.exit(e.code);
  }
  console.log(
    `${NAME}: ${String(e?.message || e)
      .split('\n')[0]
      .slice(0, 200)}`,
  );
  process.exit(e?.code === 'ENOENT' ? 2 : Number.isInteger(e?.code) ? e.code : 4);
}
process.on('uncaughtException', quit);
process.on('unhandledRejection', quit);

export function die(msg, code = 1) {
  throw new Fatal(msg, code);
}
export const firstLine = (s) =>
  String(s || '')
    .trim()
    .split('\n')
    .filter(Boolean)
    .slice(-1)[0] || '';

// Roda um comando; em erro, sai com a última linha útil do stderr (sem dump).
export function run(cmd, args, { input, allowFail = false, cwd } = {}) {
  const r = spawnSync(cmd, args, {
    input,
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 << 20,
    env: process.env,
    timeout: 90000,
    killSignal: 'SIGKILL',
  });
  if ((r.error || r.signal) && !allowFail) {
    die(`${cmd} ${args[0] ?? ''}: sem resposta (${r.error?.code || r.signal}); tente de novo`, 3);
  }
  if (r.status !== 0 && !allowFail) {
    die(`${cmd} ${args[0] ?? ''} falhou: ${firstLine(r.stderr || r.stdout).slice(0, 200)}`, 4);
  }
  return allowFail
    ? { ok: r.status === 0, out: (r.stdout || '').trim(), err: firstLine(r.stderr || r.stdout) }
    : (r.stdout || '').trim();
}
// FSD_GH: um gh no lugar do wrapper, só para testes e ciclos dry (team/setup/fake-gh). Sem token nem rede: quem o usa só engana a si mesmo.
export const GH = process.env.FSD_GH || join(BIN, 'gh');
export const gh = (args, o) => run(GH, args, o);
// Escrita no GitHub/quadro/avisos: com FSD_DRY=1 só imprime o que faria (para testes).
export const DRY = !!process.env.FSD_DRY;
export function write(cmd, args, o = {}) {
  if (DRY) {
    console.log(
      `[dry] ${cmd.split('/').pop()} ${args.map((x) => (/\s/.test(x) ? JSON.stringify(x) : x)).join(' ')}${o.input ? ` <<${JSON.stringify(o.input.slice(0, 120))}${o.input.length > 120 ? '…' : ''}` : ''}`,
    );
    return o.allowFail ? { ok: true, out: '', err: '' } : 'https://github.com/x/y/issues/0';
  }
  return run(cmd, args, o);
}
export const ghw = (args, o) => write(GH, args, o);
export const ghJson = (args) => JSON.parse(gh(args) || 'null');
// Tamanho do issue pela label size:S|M|L (null sem label). A documentação escala por ele: S só o essencial, L a cadeia toda.
export const sizeOf = (i) =>
  ((i.labels || []).map((l) => l.name).find((x) => /^size:[SML]$/.test(x)) || '').slice(5) || null;

// Logins: "app/fsd-kevin", "fsd-kevin[bot]" e "fsd-kevin" são a mesma pessoa.
export const norm = (l) =>
  String(l || '')
    .replace(/^app\//, '')
    .replace(/\[bot\]$/, '');
export const meLogin = () => (ME ? `fsd-${ME}` : '');

// Issues fechados pelo PR (mesma regra do GitHub, aceita "Closes: #N").
export function closes(body) {
  const out = new Set();
  for (const m of String(body || '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi)) {
    out.add(Number(m[1]));
  }
  return [...out];
}

const PR_FIELDS =
  'number,title,url,state,isDraft,baseRefName,headRefName,headRefOid,author,reviews,mergeable,body,mergeCommit,reviewRequests,statusCheckRollup,reviewDecision,updatedAt';
export function pr(n) {
  const r = run(GH, ['pr', 'view', String(n), '--json', PR_FIELDS], { allowFail: true });
  if (!r.ok) {
    die(
      /not found|Could not resolve/i.test(r.err) ? `PR #${n} não encontrado` : `gh falhou: ${r.err.slice(0, 200)}`,
      /not found|Could not resolve/i.test(r.err) ? 1 : 4,
    );
  }
  return markBots(JSON.parse(r.out));
}
export const openPrs = () => markBots(ghJson(['pr', 'list', '--state', 'open', '--limit', '100', '--json', PR_FIELDS]));
// O gh tira o "[bot]" do login nas revisões: um usuário humano chamado fsd-mel ficaria igual ao App (A10; o repositório é
// público e esses logins de usuário estão livres). Uma consulta GraphQL só (um alias por PR) traz o __typename de cada revisão
// e marca author.bot. Revisão sem marca (fora das últimas 100) não conta. Falha do gh derruba o comando, como no pr().
export function markBots(prs, query = (q) => ghJson(['api', 'graphql', '-f', `query=${q}`])) {
  const list = (Array.isArray(prs) ? prs : [prs]).filter((p) => p?.number && p.reviews?.length);
  if (!list.length) {
    return prs;
  }
  const [owner, name] = REPO.split('/');
  const q = `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){${list.map((p) => `p${Number(p.number)}:pullRequest(number:${Number(p.number)}){reviews(last:100){nodes{id author{__typename}}}}`).join(' ')}}}`;
  const repo = query(q)?.data?.repository || {};
  const type = new Map();
  for (const k of Object.keys(repo)) {
    for (const r of repo[k]?.reviews?.nodes || []) {
      type.set(r.id, r.author?.__typename);
    }
  }
  for (const p of list) {
    for (const r of p.reviews) {
      if (r.author) {
        r.author.bot = type.get(r.id) === 'Bot';
      }
    }
  }
  return prs;
}
// Revisor do time = um dos Apps do time (slug de agents.json). Bot pela marca do GraphQL (markBots) ou pelo login com "[bot]" /
// "app/", que só App tem (usuário não pode ter esses caracteres). Usuário humano com o mesmo nome não conta.
export const TEAM_BOTS = new Set(AGENTS.map((a) => CFG.agents[a].slug || `fsd-${a}`));
export function isTeamBot(author) {
  const l = String(author?.login || '');
  return TEAM_BOTS.has(norm(l)) && (author?.bot === true || /\[bot\]$|^app\//.test(l));
}

// Revisões: a última decisiva de cada bot do time (APPROVED / CHANGES_REQUESTED / DISMISSED), em ordem cronológica.
// Revisão de quem não é bot do time (isTeamBot) não aprova nem pede mudança (A10).
export function reviewState(p) {
  const author = norm(p.author?.login);
  const last = new Map();
  for (const r of p.reviews || []) {
    if (!['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state) || !isTeamBot(r.author)) {
      continue;
    }
    last.set(norm(r.author?.login), r);
  }
  const approvers = [],
    stale = [],
    changes = [];
  for (const [who, r] of last) {
    if (who === author) {
      continue;
    }
    if (r.state === 'CHANGES_REQUESTED') {
      changes.push(who);
    } else if (r.state === 'APPROVED') {
      (r.commit?.oid === p.headRefOid ? approvers : stale).push(who);
    } // sem commit não dá para dizer que é do head: antiga
  }
  return { author, approvers, stale, changes, last };
}
// Situação de um agente diante do PR: author | todo | ok | stale | changes
export function myStatus(p, login = meLogin()) {
  const { author, last } = reviewState(p);
  if (!login) {
    return '-';
  }
  if (author === login) {
    return 'author';
  }
  const r = last.get(login);
  if (!r || r.state === 'DISMISSED') {
    return 'todo';
  }
  if (r.state === 'CHANGES_REQUESTED') {
    return r.commit?.oid === p.headRefOid ? 'changes' : 'todo';
  }
  return r.commit?.oid && r.commit.oid !== p.headRefOid ? 'stale' : 'ok';
}

// Quadro e avisos: nunca derrubam o comando principal; devolvem um resumo curto.
export function board(col, nums, { quiet = true } = {}) {
  if (!nums.length) {
    return '';
  }
  col = stageName(col);
  const r = write(join(BIN, 'fsd-board'), ['move', col, ...nums.map(String), ...(quiet ? ['--quiet'] : [])], {
    allowFail: true,
  });
  if (!r.ok && !quiet && ownersOf(col)) {
    notify(ownersOf(col), `${nums.map((n) => '#' + n).join(',')} → ${col}`);
  }
  return r.ok
    ? `${nums.map((n) => '#' + n).join(',')}→${col}`
    : `quadro não atualizado (${r.err.replace(/^fsd-board: /, '').slice(0, 80)})`;
}
// Aviso de um comando: devolve { delivered, queued } (para quem saiu, para quem não saiu). Use noticeSummary(r) para imprimir. Sem wake, vai
// junto do próximo turno do destino: a tarefa que o supervisor manda já diz o que fazer, e abrir um turno só para o aviso custaria à toa.
export function notify(agents, text, { wake = false } = {}) {
  const res = { delivered: [], queued: [] };
  const to = [...new Set(agents.map((a) => a.replace(/^fsd-/, '')).filter((a) => AGENTS.includes(a) && a !== ME))];
  if (!to.length) {
    return res;
  }
  // Dry run (FSD_DRY) não entrega nem enfileira nada: passa por write(), que só imprime. Chamado direto, o fsd-notify trata o FSD_DRY sozinho.
  const r = (DRY ? write : run)(join(BIN, 'fsd-notify'), [to.join(','), text, ...(wake ? [] : ['--quiet'])], {
    allowFail: true,
  });
  for (const l of r.out.split('\n')) {
    const d = l.match(/^sent: (.+)$/);
    const q = l.match(/^(\S+) did not receive: /);
    if (d) {
      res.delivered.push(...d[1].split(','));
    } else if (q) {
      res.queued.push(q[1]);
    }
  }
  return res;
}
export const noticeSummary = (r) =>
  [
    r.delivered.length ? `avisados: ${r.delivered.join(',')}` : '',
    r.queued.length ? `não avisados: ${r.queued.join(',')}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
// Caixa de avisos não entregues: <estado do agente>/inbox/<agente>, uma linha JSON por aviso. Só nomes de agents.json viram caminho.
// No time nativo a caixa fica na pasta do papel (roleStateDir), que o supervisor grava pela ACL do grupo fsd-dispatch.
export const inboxDir = (agent) => join(agent ? roleStateDir(agent) : stateDir(), 'inbox');
export const inboxValid = (a) => typeof a === 'string' && /^[a-z0-9_-]+$/.test(a) && AGENTS.includes(a);
const inboxFile = (a) => {
  if (!inboxValid(a)) {
    throw new Error(`unknown agent: ${a}`);
  }
  return join(inboxDir(a), a);
};
export function inboxAppend(agent, from, text) {
  const f = inboxFile(agent);
  mkdirSync(inboxDir(agent), { recursive: true });
  appendFileSync(f, JSON.stringify({ t: new Date().toISOString(), from, text }) + '\n');
}
// Esvazia por rename: um aviso que chega durante a leitura cai num arquivo novo, sem perda nem leitura dupla.
export function inboxDrain(agent) {
  const f = inboxFile(agent);
  const tmp = `${f}.${process.pid}`;
  try {
    renameSync(f, tmp);
  } catch {
    return [];
  }
  let raw = '';
  try {
    raw = readFileSync(tmp, 'utf8');
  } catch {}
  try {
    unlinkSync(tmp);
  } catch {}
  const out = [];
  for (const l of raw.split('\n')) {
    if (!l.trim()) {
      continue;
    }
    try {
      const n = JSON.parse(l);
      if (n && typeof n.text === 'string') {
        out.push({ t: String(n.t || ''), from: String(n.from || '?'), text: n.text });
      }
    } catch {}
  }
  return out;
}
export function inboxCount(agent) {
  try {
    return readFileSync(inboxFile(agent), 'utf8')
      .split('\n')
      .filter((l) => l.trim()).length;
  } catch {
    return 0;
  }
}
export const noticeLine = (n) => `[${n.t.slice(0, 16).replace('T', ' ')}] ${n.from}: ${n.text}`;
export const stateDir = () => process.env.FSD_STATE || join(process.env.HOME || '', '.config', 'fsd-agents');
// Validação R1: no time nativo (FSD_STATE_ROOT, padrão do container /var/lib/fsd-state) cada papel guarda o estado em
// $FSD_STATE_ROOT/<papel>: dono o papel, grupo fsd-dispatch, 2770 com ACL padrão para o papel e o supervisor (fsd-users). Outbox,
// caixa, estado do hook, cartão, tarefa, leases e entregas de um papel moram ali, e o supervisor lê e grava a pasta de cada um.
// Sem FSD_STATE_ROOT (testes de um uid só), tudo fica no stateDir().
export const stateRoot = () => process.env.FSD_STATE_ROOT || '';
export function roleStateDir(role) {
  if (!stateRoot()) {
    return stateDir();
  }
  if (!AGENTS.includes(role)) {
    throw new Error(`agente desconhecido: ${role}`);
  }
  return join(stateRoot(), role);
}
// Validação R12: um PAUSE só para o time nativo, na raiz do estado; sem raiz, o PAUSE de sempre.
export const pausePath = (name = 'PAUSE') => join(stateRoot() || stateDir(), name);
// Arquivo de estado de papel: com a raiz (ACL), o modo pedido vale também para o grupo, senão a máscara da ACL zera o acesso do
// supervisor e o do papel; sem a raiz, o modo de sempre.
export const shareMode = (mode) => (stateRoot() ? mode | ((mode & 0o700) >> 3) : mode);
// Detector de impasse (#91). Relógio: FSD_NOW (ms ou data ISO) faz o tempo "simulado" dos testes; sem ele, Date.now().
export const clock = () => {
  const v = process.env.FSD_NOW;
  if (v) {
    const n = /^\d+$/.test(v) ? Number(v) : Date.parse(v);
    if (Number.isFinite(n)) {
      return n;
    }
  }
  return Date.now();
};
// Última atividade de um PR/issue (ms): updated_at move com comentário, revisão, label e push. Mover o card no quadro NÃO conta: aceito, sem consultar o quadro.
export const activityOf = (ref) =>
  Date.parse(ghJson(['api', `repos/${REPO}/issues/${String(ref).replace(/^#/, '')}`]).updated_at);
// Pura: sem arquivo, rede nem Date.now(); tudo entra por parâmetro. activityOf só é chamada para candidatos, no máximo uma vez por ref.
// DEADLOCK: ciclo de esperas no mesmo ref, quieto há cycleMin. STALLED: ref sem ciclo em que todos esperam e nada se mexe há stallMin.
export function findDeadlocks(waits, { now, activityOf: act, cycleMin, stallMin }) {
  const groups = new Map();
  for (const w of waits) {
    if (w.ref) {
      if (!groups.has(w.ref)) {
        groups.set(w.ref, []);
      }
      groups.get(w.ref).push(w);
    }
  }
  const t = (w) => Date.parse(w.since);
  const out = [];
  const quiet = {};
  const activity = (ref) => (ref in quiet ? quiet[ref] : (quiet[ref] = act(ref)));
  const sigOf = (ws) =>
    ws
      .map((w) => `${w.agent}>${w.for}@${w.since}`)
      .sort()
      .join(',');
  for (const [ref, ws] of [...groups].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) {
    const by = new Map(ws.map((w) => [w.agent, w]));
    const seen = new Set();
    const cycles = [];
    for (const a of [...by.keys()].sort()) {
      if (seen.has(a)) {
        continue;
      }
      const path = [];
      let cur = a;
      while (cur && by.has(cur) && !path.includes(cur) && !seen.has(cur)) {
        path.push(cur);
        cur = by.get(cur).for;
      }
      path.forEach((x) => seen.add(x));
      if (cur && path.includes(cur)) {
        cycles.push(path.slice(path.indexOf(cur)));
      }
    }
    if (cycles.length) {
      for (const c of cycles) {
        const i = c.indexOf([...c].sort()[0]);
        const cyc = [...c.slice(i), ...c.slice(0, i)];
        const cw = cyc.map((a) => by.get(a));
        const newest = Math.max(...cw.map(t));
        if (!(now - newest >= cycleMin * 60000)) {
          continue;
        }
        if (!(now - Math.max(activity(ref), newest) >= cycleMin * 60000)) {
          continue;
        }
        const chain = [...cyc, cyc[0]].join('→');
        out.push({
          kind: 'DEADLOCK',
          ref,
          line: `DEADLOCK ${ref}: ${chain}`,
          sig: sigOf(cw),
          key: cycles.length > 1 ? `DEADLOCK ${ref} ${chain}` : `DEADLOCK ${ref}`,
        });
      }
    } else if (ws.every((w) => now - t(w) >= stallMin * 60000) && now - activity(ref) >= stallMin * 60000) {
      const sorted = [...ws].sort((a, b) => a.agent.localeCompare(b.agent));
      out.push({
        kind: 'STALLED',
        ref,
        line: `STALLED ${ref}: ${sorted.map((w) => `${w.agent}→${w.for} "${w.what}"`).join('; ')}`,
        sig: sigOf(ws),
        key: `STALLED ${ref}`,
      });
    }
  }
  return out;
}
// Memória persistida ($FSD_STATE/<arquivo>.json = { chave: sig }): o supervisor reinicia, então a memória não pode ficar no processo.
// Devolve só o que é novo ou mudou; guarda o que está presente e esquece o que sumiu (o mesmo achado formado de novo vale de novo).
// Só o Kevin grava (persist = ME === 'kevin'): quem não é o Kevin lê sem consumir, para o aviso do Kevin não se perder. O supervisor
// e o fsd-progress passam persist: true.
export function seenNew(name, findings, all = false, persist = ME === 'kevin') {
  const file = join(stateDir(), name);
  let seen = {};
  try {
    seen = JSON.parse(readFileSync(file, 'utf8')) || {};
  } catch {}
  const next = Object.fromEntries(findings.map((f) => [f.key, f.sig]));
  if (persist && JSON.stringify(next) !== JSON.stringify(seen)) {
    try {
      mkdirSync(dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(next));
      renameSync(tmp, file);
    } catch {}
  }
  return all ? findings : findings.filter((f) => seen[f.key] !== f.sig);
}
export const deadlocksNew = (findings, all = false) => seenNew('deadlocks.json', findings, all);

// Cards com a label `blocked` cujo bloqueio acabou. O bloqueio vem do ÚLTIMO comentário que começa com "Blocked by #<m>[, #<k>]: <o que destrava>";
// com todos os #<m> fora de OPEN (fechados, ou PR mesclado/fechado) o card entra: { key, sig, line }. Bloqueio ainda aberto, ou card sem esse comentário,
// não entra. Uma chamada ao GitHub por card bloqueado (a lista só custa uma). O script nunca tira a label: é do Kevin.
export function unblocked() {
  const out = [];
  for (const i of ghJson([
    'issue',
    'list',
    '--label',
    'blocked',
    '--state',
    'open',
    '--json',
    'number',
    '--limit',
    '100',
  ]) || []) {
    const last = [...(ghJson(['issue', 'view', String(i.number), '--json', 'comments'])?.comments || [])]
      .reverse()
      .find((c) => /^\s*Blocked by\b/i.test(c.body));
    const head = last
      ? last.body
          .trim()
          .split('\n')[0]
          .replace(/^Blocked by\b/i, '')
          .split(':')[0]
      : '';
    const refs = [...new Set((head.match(/#(\d+)/g) || []).map((x) => Number(x.slice(1))))].filter(
      (m) => m !== i.number,
    );
    if (!refs.length || refs.some((m) => ghJson(['issue', 'view', String(m), '--json', 'state'])?.state === 'OPEN')) {
      continue;
    }
    out.push({
      key: `#${i.number}`,
      sig: refs.join(','),
      line: `desbloqueado: #${i.number} (${refs.map((m) => '#' + m).join(', ')} fechado)`,
    });
  }
  return out;
}
export const unblockedNew = (findings, all = false) => seenNew('blocked.json', findings, all);
export const agentOf = (login) => norm(login).replace(/^fsd-/, '');

// Seção de aceite de um issue: do título "Acceptance"/"Como verificar"/"aceite" até o próximo título de mesmo nível ou acima.
export function acceptance(body) {
  const lines = String(body || '').split('\n');
  let on = false,
    lvl = 0;
  const out = [];
  for (const l of lines) {
    const h = l.match(/^(#+)\s/);
    if (h) {
      if (on && h[1].length <= lvl) {
        break;
      }
      if (!on && /acceptance|aceite|como verificar/i.test(l)) {
        on = true;
        lvl = h[1].length;
        continue;
      }
    }
    if (on) {
      out.push(l);
    }
  }
  const items = out
    .filter((l) => /^\s*(\d+\.|- \[[ xX]\]|[-*] )/.test(l))
    .map((l) => l.replace(/^\s*(\d+\.|- \[[ xX]\]|[-*])\s*/, '').trim());
  const fallback = items.length ? items : out.map((l) => l.trim()).filter((l) => l && !/^#/.test(l));
  return { found: on, items: fallback };
}
export function readArgFile(f) {
  if (!f || f.startsWith('--')) {
    die('faltou o arquivo (ou - para ler da entrada padrão)', 2);
  }
  return f === '-' ? readFileSync(0, 'utf8') : readFileSync(f, 'utf8');
}
export function state(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}
export function saveState(file, s) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(s, null, 1));
}
export { existsSync };

// Cards de uma coluna do quadro: [números]. Quadro fora do ar ou não configurado: [] (quem chama decide se isso basta).
export function columnCards(col) {
  const r = run(join(BIN, 'fsd-board'), ['list', stageName(col)], { allowFail: true });
  const m = r.ok && r.out.match(/\((\d+)\):\s*(.*)/);
  return m ? (m[2].match(/(?<![A-Za-z])#(\d+)/g) || []).map((x) => Number(x.slice(1))) : [];
}
// Os cards do desenvolvedor em andamento: Changes Requested e Developing (nessa ordem), com a coluna de cada um. Espera por revisão não conta.
export function devCards() {
  return [STAGE.changes, STAGE.dev].flatMap((col) => columnCards(col).map((n) => ({ n, col })));
}
// Um card por vez (#185): só Developing conta; Changes Requested é fila. `pulling` = o card pedido já tem PR (correção).
export function oneCardRule(cards, n, pulling) {
  const dev = cards.filter((c) => c.col === STAGE.dev && c.n !== n);
  return pulling ? { refuse: null, back: dev.map((c) => c.n) } : { refuse: dev[0] || null, back: [] };
}
// Move o card de um PR para a coluna que cardColumn calcula (#187); null (fechado, draft) deixa o card onde está. `p` é o JSON do gh (L.pr).
export function boardPr(p, { pulled = false, state } = {}) {
  const n = prFromGh(p);
  if (state) {
    n.state = state;
  }
  const col = cardColumn(n, { pulled });
  return col ? board(col, closes(p.body)) : '';
}
// ciState: 'green' só com todos os jobs de REQUIRED_CI presentes e SUCCESS; 'red' se algum falhou; 'pending' se falta
// job ou algum não terminou (inclui "ainda sem checks").
/**
 * Os jobs do workflow regression.yml que têm de estar verdes para um PR ir a Ready to Merge e ser mesclado (#152).
 * Job novo no workflow só bloqueia o merge depois de entrar aqui.
 *
 * @type {readonly string[]}
 */
export const REQUIRED_CI = ['build', 'test', 'paths', 'format', 'docs', 'shellcheck'];
const CI_BAD = ['FAILURE', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE', 'ERROR'];
export function ciState(p) {
  const by = new Map(
    (p.statusCheckRollup || []).filter((c) => c.workflowName === 'regression').map((c) => [c.name, c]),
  );
  const res = REQUIRED_CI.map((k) => by.get(k));
  if (res.some((c) => c && CI_BAD.includes(c.conclusion))) {
    return 'red';
  }
  return res.every((c) => c && c.status === 'COMPLETED' && c.conclusion === 'SUCCESS') ? 'green' : 'pending';
}
// 2 aprovações e CI verde → Ready to Merge (Kevin) + avisa o autor.
export function promote(p) {
  const n = p.number;
  const cl = closes(p.body);
  const author = agentOf(p.author?.login);
  return [
    board(STAGE.mergeReady, cl),
    noticeSummary(notify([author], `PR #${n} tem 2 aprovações e CI verde: o supervisor mescla.`)),
  ]
    .filter(Boolean)
    .join(' | ');
}
// Depois de uma revisão: mudança pedida → Changes Requested (Stuart) + avisa o autor (e, se ele está em outro card, manda terminar o commit,
// devolver o card novo para Ready for Development e ir para a correção); 2 aprovações atuais → Ready to Merge (Kevin) + avisa o autor.
// A decisão pura de afterReview (sem gh nem avisos): 'changes' | 'promote' | 'hold-ci' (2 aprovações, CI não verde) | 'count'.
export function reviewOutcome(p) {
  const s = reviewState(p);
  if (s.changes.length) {
    return 'changes';
  }
  if (s.approvers.length >= 2) {
    return ciState(p) === 'green' ? 'promote' : 'hold-ci';
  }
  return 'count';
}
export function afterReview(n) {
  const p = pr(n);
  const s = reviewState(p);
  const cl = closes(p.body);
  const author = agentOf(p.author?.login);
  const col = cardColumn(prFromGh(p));
  if (reviewOutcome(p) === 'changes') {
    const other = devCards().filter((c) => !cl.includes(c.n) && c.col === STAGE.dev);
    const rework = other.length
      ? ` Você está em ${other.map((c) => '#' + c.n).join(', ')} (${STAGE.dev}): termine o commit atual, devolva o card com fsd-board move "${STAGE.devReady}" ${other.map((c) => c.n).join(' ')} (mantenha o worktree) e vá para a correção.`
      : '';
    return [
      board(col, cl),
      noticeSummary(
        notify(
          [author],
          `PR #${n}: mudanças pedidas por ${s.changes.join(',') || 'conflito'}. Veja a revisão.${rework}`,
        ),
      ),
    ]
      .filter(Boolean)
      .join(' | ');
  }
  if (s.approvers.length >= 2) {
    const ci = ciState(p);
    if (reviewOutcome(p) === 'hold-ci') {
      return [
        `2 aprovações, CI ${ci}: o card fica onde está`,
        noticeSummary(
          notify(
            [author],
            `PR #${n} tem 2 aprovações, mas o CI da regressão está ${ci}: o card só vai para ${STAGE.mergeReady} com o CI verde.`,
            { wake: ci === 'red' },
          ),
        ),
      ]
        .filter(Boolean)
        .join(' | ');
    }
    return promote(p);
  }
  return `aprovações ${s.approvers.length}/2`;
}

// Portão de merge, decisão pura: as razões que impedem o merge (vazio = pode entrar) e se o GitHub ainda calcula o conflito.
// Exige 2 aprovações atuais, nenhum pedido de mudança, base develop, sem conflito e o CI da regressão verde: vermelho ou
// pendente recusa (o ruleset da develop também exige os jobs, este portão só recusa antes de chamar o GitHub).
// Validação R22 (decisão do autor): PR de código (do Stuart) só entra com a aprovação da Mel (revisão) e do Bob (QA).
export const MUST_APPROVE = { stuart: ['mel', 'bob'] };
const missingApprovers = (p, s) =>
  (MUST_APPROVE[agentOf(p.author?.login)] || []).filter((r) => !s.approvers.map(agentOf).includes(r));
export function mergeGate(p) {
  const s = reviewState(p);
  const fail = [];
  if (p.state !== 'OPEN') {
    fail.push(`estado ${p.state}`);
  }
  if (p.isDraft) {
    fail.push('draft');
  }
  if (p.baseRefName !== 'develop') {
    fail.push(`base ${p.baseRefName} (só develop; a main é do autor)`);
  }
  if (p.mergeable === 'CONFLICTING') {
    fail.push('conflito com a develop');
  }
  if (s.approvers.length < 2) {
    fail.push(`${s.approvers.length}/2 aprovações atuais${s.stale.length ? ` (antigas: ${s.stale.join(',')})` : ''}`);
  }
  const miss = missingApprovers(p, s);
  if (miss.length) {
    fail.push(`falta a aprovação de ${miss.join(', ')} (PR de código)`);
  }
  if (s.changes.length) {
    fail.push(`mudanças pedidas por ${s.changes.join(',')}`);
  }
  const ci = ciState(p);
  if (ci !== 'green') {
    fail.push(`CI da regressão ${ci === 'red' ? 'vermelho' : 'pendente'} (${REQUIRED_CI.join(', ')})`);
  }
  return { fail, approvers: s.approvers, calculating: p.mergeable === 'UNKNOWN' };
}
// PRs prontos para entrar: abertos, não draft, base develop, 2+ aprovações atuais, sem pedido de mudança, sem conflito, CI verde.
export const ready = (p) => {
  const s = reviewState(p);
  return (
    p.state === 'OPEN' &&
    !p.isDraft &&
    p.baseRefName === 'develop' &&
    s.approvers.length >= 2 &&
    !missingApprovers(p, s).length &&
    !s.changes.length &&
    p.mergeable !== 'CONFLICTING' &&
    ciState(p) === 'green'
  );
};
// Prontos "parados": de agentes (PR do autor só por número), com a 2ª aprovação há mais de agents.json → timing.readyGraceMin
// (FSD_READY_GRACE passa por cima).
// Assim o autor do PR mescla primeiro; --now ignora a espera.
export function readyIdle(p, now = process.argv.includes('--now')) {
  if (!ready(p) || !AGENTS.includes(agentOf(p.author?.login))) {
    return false;
  }
  if (now) {
    return true;
  }
  const s = reviewState(p);
  const t = s.approvers.map((w) => Date.parse(s.last.get(w)?.submittedAt || 0)).sort((x, y) => x - y)[1] || 0;
  return Date.now() - t > Number(timing().readyGraceMin) * 60000;
}
// PRs que um revisor (mel, bob) precisa olhar agora; os outros agentes não revisam por padrão.
export function todo(login) {
  const me = login.replace(/^fsd-/, '');
  const rev = REVIEWERS.includes(me);
  if (!rev && me !== 'kevin') {
    die(`só ${REVIEWERS.join(', ')} e kevin (PRs de revisores) revisam; ${login} não tem fila de revisão`, 2);
  }
  return openPrs().filter(
    (p) =>
      !p.isDraft &&
      p.baseRefName === 'develop' &&
      (rev || REVIEWERS.includes(agentOf(p.author?.login))) &&
      ['todo', 'stale'].includes(myStatus(p, login)),
  );
}
export function issue(n) {
  const r = run(GH, ['issue', 'view', String(n), '--json', 'number,title,body,state,labels,comments'], {
    allowFail: true,
  });
  if (!r.ok) {
    die(
      /not found|Could not resolve/i.test(r.err) ? `issue #${n} não encontrado` : `gh falhou: ${r.err.slice(0, 200)}`,
      /not found|Could not resolve/i.test(r.err) ? 1 : 4,
    );
  }
  return JSON.parse(r.out);
}
export const handoffOf = (i) =>
  [...(i.comments || [])]
    .reverse()
    .find((c) => /^\*\*(Architect handoff|Arquiteto: passagem)\*\*/i.test(c.body.trim()));
export const clip = (t, max, chars = 2500) => {
  const l = String(t || '')
    .trim()
    .split('\n');
  let o = l.length > max ? l.slice(0, max).join('\n') + `\n… +${l.length - max} linhas` : l.join('\n');
  if (o.length > chars) {
    o = o.slice(0, chars) + ` … (+${o.length - chars} caracteres; use --full)`;
  }
  return o;
};
