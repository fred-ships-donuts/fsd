// fsd-eod.mjs — fim do dia (F3.4, T3.4.2; D12). Perto do limite de contexto o supervisor pede o fechamento (passagem no ai-memory e no
// GitHub, commit e push pelo fsd-handoff, #202, #342); a sessão fecha só sem nada do papel só no disco; a próxima tarefa abre uma sessão nova, que lê a passagem.
//   EOD_PROMPT · USAGE_CLOSE_PROMPT (#359) · NEW_DAY_NOTE
//   worktrees(role, { repo }) todos os worktrees do papel (na home dele, ou com a marca agent), com dirty, ahead e head (#342)
//   unpushed(path, branch)    commits que não estão em origin/<branch> (ou em remoto nenhum); nunca o @{u} (#348)
//   unsaved(role, { repo })   os worktrees do papel com mudança sem commit ou commit sem push;
//                             worktree que não dá para ler entra como unreadable (não aposenta às cegas; o wrapper da F2.6 resolve)
//   latestTranscript()        o transcript mais novo do papel (o desta conversa), ou null
//   blownOf(transcript)       a conversa passou do limite da API
//   ctxOf(transcript)         contexto da última resposta (entrada + cache lido + cache gravado + saída), como o fsd-stats
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { markGet } from './fsd-mark.mjs';

/** O conteúdo da passagem de bastão (memory_handoff_begin): detalhado e completo, para a próxima sessão seguir sem perguntar. */
export const HANDOFF_SPEC =
  'A passagem tem de ser detalhada e completa (a próxima sessão não vê esta conversa): (a) tarefa e card: tipo, número, coluna, o objetivo e os critérios de aceite; (b) o que foi feito, com arquivos, funções e commits (hashes); (c) o que falta, em passos concretos e na ordem; (d) branch, worktree, PR e o estado do CI; (e) decisões tomadas e o porquê, e o que foi descartado; (f) bloqueios, riscos, dúvidas abertas e quem decide; (g) comandos já rodados e o resultado (testes, lint, build), e o que ainda precisa ser conferido; (h) avisos enviados e pendentes na caixa; (i) o primeiro passo da próxima conversa.';
/** O pedido de fechamento do dia: passagem no ai-memory, comentário no GitHub, fsd-handoff, fim do turno. */
export const EOD_PROMPT = [
  '[fsd-fim-do-dia] Seu contexto está perto do limite: feche o dia agora, nesta ordem, e termine o turno.',
  '1. Grave a passagem de bastão no ai-memory (memory_handoff_begin). ' + HANDOFF_SPEC,
  '2. No GitHub, deixe no PR ou issue em andamento um comentário curto com o mesmo estado.',
  '3. Salve tudo o que estiver no disco: fsd-handoff (commit com --commit "<tipo>: <resumo> (#n)", push sem abrir PR) ou, para entregar, fsd-pr open. Nada pode ficar só no disco.',
  'Não comece trabalho novo. A próxima tarefa abre uma sessão nova, que lê a sua passagem.',
].join('\n');
/** O turno de fechamento da pausa por uso (#359): a conta chegou ao limite; salvar tudo com o fsd-handoff e fechar a conversa. */
export const USAGE_CLOSE_PROMPT = [
  '[fsd-pausa-por-uso] O uso da conta do time chegou ao limite e o time está em PAUSE até o autor retomar. Este é o seu turno de fechamento: feche a conversa agora e termine o turno.',
  '1. Termine só o que já está aberto (nada de trabalho novo; nada de fsd-dev start, fsd-review start, fsd-qa prep).',
  '2. Rode fsd-handoff --commit "<tipo>: <resumo> (#n)" --push --note: commit e push sem abrir PR, e o texto do handoff.',
  '3. Grave a passagem no ai-memory (memory_handoff_begin) com o texto do fsd-handoff. ' + HANDOFF_SPEC,
  'Depois termine o turno. A conversa fecha; a próxima tarefa abre outra, que lê a sua passagem.',
].join('\n');
export const NEW_DAY_NOTE =
  '[fsd] Sessão nova (a conversa anterior fechou): leia o handoff do ai-memory, se houver, e o estado do PR e dos seus worktrees antes de seguir o cartão.';

const git = (cwd, ...a) => spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8' });
/**
 * Os worktrees do papel com algo só no disco: sujos, com commit não enviado ou ilegíveis.
 * @param {string} role O papel.
 * @param {{ repo: string }} o `repo`: o clone principal.
 * @returns {Array<{ path: string, branch: string, dirty: number | null, ahead: number | null, unreadable?: boolean }>}
 *   Os worktrees com algo a salvar, sem o HEAD.
 */
export const unsaved = (role, o) =>
  worktrees(role, o)
    .filter((w) => w.unreadable || w.dirty || w.ahead)
    .map(({ head, ...w }) => w);
/**
 * O transcript mais novo do papel, que é o desta conversa.
 * @param {string} [base] A pasta projects da configuração do Claude Code do papel.
 * @returns {string | null} O caminho do .jsonl mais novo, ou null sem nenhum.
 */
export function latestTranscript(
  base = join(process.env.CLAUDE_CONFIG_DIR || join(process.env.HOME || '', '.claude'), 'projects'),
) {
  let best = null;
  try {
    for (const d of readdirSync(base)) {
      let fs = [];
      try {
        fs = readdirSync(join(base, d));
      } catch {
        continue;
      }
      for (const f of fs.filter((x) => x.endsWith('.jsonl'))) {
        const p = join(base, d, f),
          m = statSync(p).mtimeMs;
        if (!best || m > best.m) {
          best = { p, m };
        }
      }
    }
  } catch {}
  return best?.p || null;
}
/**
 * Commits do worktree que não estão no GitHub (#348): os que faltam em `origin/<branch>`; sem esse branch remoto, os que não estão em
 * remoto nenhum. Nunca lê o `@{u}`: um branch criado de `origin/develop` rastreia a develop, e todo commit dele parecia não enviado.
 * @param {string} path O worktree.
 * @param {string} branch O branch dele ('' = HEAD solto: conta o que não está em remoto nenhum).
 * @returns {number} Quantos commits não foram enviados.
 */
export function unpushed(path, branch) {
  const remote = branch ? `refs/remotes/origin/${branch}` : '';
  const has = remote && git(path, 'rev-parse', '--verify', '--quiet', remote).status === 0;
  const r = has
    ? git(path, 'rev-list', '--count', `${remote}..HEAD`)
    : git(path, 'rev-list', '--count', 'HEAD', '--not', '--remotes');
  return Number(r.stdout.trim() || 0);
}
/**
 * Os worktrees do papel com o estado de cada um: alterações no disco, commits à frente do remoto e HEAD.
 * @param {string} role O papel dono (pela home na sessão nova, pela marca do branch fora dela).
 * @param {{ repo: string }} opts `repo`: o clone principal.
 * @returns {Array<{ path: string, branch: string, dirty: number | null, ahead: number | null, head?: string,
 *   unreadable?: boolean }>} Um item por worktree; sem acesso, `unreadable` e contagens null.
 */
export function worktrees(role, { repo }) {
  const out = [];
  const wt = git(repo, 'worktree', 'list', '--porcelain')
    .stdout.split('\n\n')
    .map((b) => ({ path: /^worktree (.+)$/m.exec(b)?.[1], branch: /^branch refs\/heads\/(.+)$/m.exec(b)?.[1] }))
    .filter((w) => w.path && w.branch);
  for (const w of wt) {
    // Dono: na sessão nova (F2.2) o worktree está na home do papel; fora dela, a marca branch.<b>.fsd-agent.
    const owner = w.path.startsWith(`${process.env.FSD_ROLE_HOME_PREFIX || '/home/fsd-'}${role}/`)
      ? role
      : markGet(w.branch, 'agent', { cwd: repo });
    if (owner !== role) {
      continue;
    }
    if (spawnSync('test', ['-r', w.path]).status !== 0) {
      out.push({ path: w.path, branch: w.branch, dirty: null, ahead: null, unreadable: true });
      continue;
    } // sem acesso: não dá para dizer que está limpo
    const dirty = git(w.path, 'status', '--porcelain').stdout.trim().split('\n').filter(Boolean).length;
    const ahead = unpushed(w.path, w.branch);
    const head = git(w.path, 'rev-parse', '--short', 'HEAD').stdout.trim();
    out.push({ path: w.path, branch: w.branch, dirty, ahead, head });
  }
  return out;
}
// A conversa estourou: a última resposta é o erro da API por tamanho (mensagem sintética). Nenhum turno nela volta a funcionar.
export function blownOf(transcript) {
  let blown = false;
  try {
    for (const l of readFileSync(transcript, 'utf8').split('\n')) {
      if (!l.includes('"assistant"')) {
        continue;
      }
      let j;
      try {
        j = JSON.parse(l);
      } catch {
        continue;
      }
      if (j?.type !== 'assistant' || j.isSidechain) {
        continue;
      }
      blown =
        j.message?.model === '<synthetic>' &&
        /Prompt is too long|Context limit reached/i.test(JSON.stringify(j.message.content || ''));
    }
  } catch {}
  return blown;
}
export function ctxOf(transcript) {
  let last = 0;
  try {
    for (const l of readFileSync(transcript, 'utf8').split('\n')) {
      if (!l.includes('"usage"')) {
        continue;
      }
      let j;
      try {
        j = JSON.parse(l);
      } catch {
        continue;
      }
      const u = j.message?.usage;
      if (j.type === 'assistant' && u) {
        last =
          (u.input_tokens || 0) +
          (u.cache_read_input_tokens || 0) +
          (u.cache_creation_input_tokens || 0) +
          (u.output_tokens || 0);
      }
    }
  } catch {}
  return last;
}
