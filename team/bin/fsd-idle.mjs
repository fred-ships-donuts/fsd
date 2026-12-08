// fsd-idle.mjs — o pedido de encerramento com handoff e a leitura do HANDOFF-OK, de quem fecha uma sessão de papel: o fsd-stop do
// autor e o supervisor, que fecha a sessão ociosa há timing.turn.idleCloseMin (idleclose, #334).
import { transcript } from './fsd-session.mjs';
import { parseTranscript } from './fsd-team.mjs';

/**
 * The text of the turn that asks a role to close: what is ready on GitHub, commit and push, the handoff, then one line
 * `HANDOFF-OK <id>`.
 *
 * @param {string} [by] Who asks and why, after "Encerramento pedido".
 * @returns {string} The prompt of the turn.
 */
export const handoffPrompt = (by = 'pelo autor') =>
  `[fsd] Encerramento pedido ${by}. Não comece nada novo. Registre no GitHub só o que já estiver pronto; commit e push do que está no disco. Faça o handoff com memory_handoff_begin: o que você fez, o que falta, branch e worktree, próximo passo. No fim, responda numa linha só, trocando o que está entre <> pelo id do handoff: HANDOFF-OK <id>`;

/**
 * The handoff id of `HANDOFF-OK <id>` in what the conversation said after the ask, and only after it (the copy of a turn
 * carries the whole history).
 *
 * @param {string} role Role of the session.
 * @param {string} sessionId Conversation to read.
 * @param {string} mark Marker written at the end of the ask.
 * @param {{ read?: (role: string, sessionId: string) => string }} [io] Transcript reader (tests).
 * @returns {string | null} The id, or null without an answer.
 */
export function handoffSaid(role, sessionId, mark, { read = transcript } = {}) {
  const t = read(role, sessionId) || '';
  const at = t.lastIndexOf(mark);
  return (
    /HANDOFF-OK ([A-Za-z0-9][A-Za-z0-9_-]*)/.exec(
      at < 0 ? '' : parseTranscript(t.slice(t.lastIndexOf('\n', at) + 1)).text,
    )?.[1] || null
  );
}
