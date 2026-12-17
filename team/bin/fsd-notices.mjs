// fsd-notices.mjs — avisos que acordam (SPEC 1.1 da migração nativa). Do supervisor e do autor para um papel: um arquivo por aviso em
// $FSD_STATE/dispatch/notices/<id>.json. A lista sai no formato das mensagens do outbox (com file), então o decide() os trata igual:
// quem trabalha recebe na caixa, quem está ocioso ou desligado ganha turno, e deliver/consume apagam o arquivo.
//   add({ to, text, from, urgent, quiet, ref, key, at })   key igual à de um aviso ainda não entregue: troca o texto, não duplica
//   list()                                          { messages, rejected }: o ilegível ou inválido sai da fila e volta em rejected
//   rescue(role, from)                              o que ficou na caixa de um papel que não trabalha vira aviso (senão não acordaria ninguém)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { AGENTS, stateDir, inboxCount, inboxDrain } from './fsd-lib.mjs';

export const SENDERS = ['supervisor', 'author'];
export const noticesDir = () => join(stateDir(), 'dispatch', 'notices');
const valid = (n) =>
  n &&
  typeof n === 'object' &&
  AGENTS.includes(n.to) &&
  typeof n.text === 'string' &&
  n.text.trim() !== '' &&
  (SENDERS.includes(n.from) || AGENTS.includes(n.from));
const files = () => {
  try {
    return readdirSync(noticesDir())
      .filter((f) => f.endsWith('.json'))
      .sort();
  } catch {
    return [];
  }
};
const read = (f) => {
  try {
    return JSON.parse(readFileSync(join(noticesDir(), f), 'utf8'));
  } catch {
    return null;
  }
};

export function add({ to, text, from = 'supervisor', urgent = false, quiet = false, ref, key, at = Date.now() }) {
  // O texto antigo do supervisor marca a urgência com "[urgente] " na frente: vira o campo, que decide se religa quem está desligado.
  const m = /^\[urgente\]\s*/.exec(String(text ?? ''));
  const n = {
    from,
    to,
    text: String(text ?? '')
      .slice(m ? m[0].length : 0)
      .slice(0, 4000),
    urgent: urgent || !!m,
    ...(quiet ? { quiet: true } : {}),
    ...(ref ? { ref } : {}),
    ...(key ? { key } : {}),
    at: new Date(at).toISOString(),
  };
  if (!valid(n)) {
    return { ok: false, error: `aviso inválido para ${JSON.stringify(to)}` };
  }
  const same = key
    ? files().find((f) => {
        const x = read(f);
        return x?.key === key && x?.to === to;
      })
    : null;
  const id = same ? same.replace(/\.json$/, '') : `${at}-${randomBytes(3).toString('hex')}`;
  mkdirSync(noticesDir(), { recursive: true });
  const f = join(noticesDir(), `${id}.json`),
    tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(n) + '\n', { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, f);
  return { ok: true, id, replaced: !!same };
}
export function list() {
  const messages = [],
    rejected = [];
  for (const f of files()) {
    const file = join(noticesDir(), f),
      n = read(f);
    if (!valid(n)) {
      rejected.push({ file, errors: ['aviso ilegível ou inválido'] });
      try {
        unlinkSync(file);
      } catch {}
      continue;
    }
    messages.push({
      id: `n-${f.replace(/\.json$/, '')}`,
      file,
      from: n.from,
      to: n.to,
      text: n.text,
      urgent: !!n.urgent,
      ...(n.quiet ? { quiet: true } : {}),
      ...(n.ref ? { ref: n.ref } : {}),
      trusted: true,
    });
  }
  return { messages, rejected };
}
// A caixa só é lida quando uma ferramenta termina ou um turno começa. O que chega depois da última ferramenta fica nela sem ninguém saber.
export function rescue(role, { at = Date.now() } = {}) {
  if (!inboxCount(role)) {
    return 0;
  }
  let k = 0;
  for (const n of inboxDrain(role)) {
    if (
      add({
        to: role,
        from: SENDERS.includes(n.from) || AGENTS.includes(n.from) ? n.from : 'supervisor',
        text: n.text,
        at: at + k,
      }).ok
    ) {
      k++;
    }
  }
  return k;
}
