// fsd-pid.mjs — pid file com identidade (F1.8). Sem E/S ao importar.
// Conteúdo: {"pid":N,"start":<starttime de /proc/N/stat, em ticks desde o boot>,"boot":"<boot_id>"}. Vivo = mesmo boot, mesmo
// starttime e kill -0 (EPERM conta como vivo). Assim um pid reaproveitado por outro processo (ou depois de um reboot) não conta.
// Arquivo antigo (só o número): vale o kill -0, como antes; some na próxima partida do laço. Sem /proc (macOS): só kill -0.
import { readFileSync, writeFileSync, linkSync, openSync, writeSync, closeSync, unlinkSync } from 'node:fs';

const readOr = (f, d = null) => {
  try {
    return readFileSync(f, 'utf8');
  } catch {
    return d;
  }
};
export const bootId = () => (readOr('/proc/sys/kernel/random/boot_id') || '').trim() || null;
// Campo 22 do /proc/<pid>/stat. O nome (campo 2) pode ter espaços e parênteses: corta depois do último ")".
export function startTime(pid) {
  const s = readOr(`/proc/${pid}/stat`);
  if (!s) {
    return null;
  }
  const f = s.slice(s.lastIndexOf(')') + 2).split(' ');
  return f[19] || null; // campos 3.. → índice 0 = campo 3; o 22 é o índice 19
}
export const identity = (pid = process.pid) => ({ pid, start: startTime(pid), boot: bootId() });
export function parsePid(text) {
  const t = String(text ?? '').trim();
  if (!t) {
    return null;
  }
  if (/^\d+$/.test(t)) {
    return { pid: Number(t) };
  }
  try {
    const j = JSON.parse(t);
    return Number.isInteger(j?.pid) && j.pid > 0 ? j : null;
  } catch {
    return null;
  }
}
const kill0 = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
// rec = parsePid(...). now = identity do pid agora (testes trocam).
export function recordAlive(rec, now = rec ? { start: startTime(rec.pid), boot: bootId() } : null) {
  if (!rec || !Number.isInteger(rec.pid) || rec.pid <= 0) {
    return false;
  }
  if (rec.boot && now.boot && rec.boot !== now.boot) {
    return false;
  }
  if (rec.start && now.boot !== null) {
    if (now.start === null || now.start !== rec.start) {
      return false;
    }
  }
  return kill0(rec.pid);
}
export const readPidFile = (file) => parsePid(readOr(file));
export const pidFileAlive = (file) => recordAlive(readPidFile(file));
export const ownsPidFile = (file, pid = process.pid) => readPidFile(file)?.pid === pid;
export function freePidFile(file, pid = process.pid) {
  try {
    if (ownsPidFile(file, pid)) {
      unlinkSync(file);
    }
  } catch {}
}
// O registro nasce completo: escrito num temporário e ligado (link) no nome, que falha com EEXIST como o wx. Com
// open+write, quem lesse o arquivo entre os dois o veria vazio, o tomaria por morto e o apagaria (dois donos).
// Sistema de arquivos sem link: cai no wx.
function create(file) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(identity())); // dentro do try: escrita que falha no meio não deixa o temporário
    linkSync(tmp, file);
  } catch (e) {
    if (e.code !== 'EPERM' && e.code !== 'ENOTSUP' && e.code !== 'EOPNOTSUPP') {
      throw e;
    }
    const fd = openSync(file, 'wx');
    writeSync(fd, JSON.stringify(identity()));
    closeSync(fd);
  } finally {
    try {
      unlinkSync(tmp);
    } catch {}
  }
}
/**
 * Toma o pid file num laço só: cria sem sobrescrever; o de processo morto (ou de outro dono do mesmo número) é assumido.
 * @param {string} file O caminho do pid file.
 * @returns {{ ok: boolean, pid?: number, retry?: boolean }} `{ ok: true }`, `{ ok: false, pid }` (outro vivo) ou
 *   `{ ok: false, retry: true }` (desistiu depois de 3 tentativas).
 * @throws {Error} Erro do sistema de arquivos que não seja EEXIST (por exemplo EACCES na pasta).
 */
export function takePidFile(file) {
  for (let i = 0; i < 3; i++) {
    try {
      create(file);
      return { ok: true };
    } catch (e) {
      if (e.code !== 'EEXIST') {
        throw e;
      }
      const rec = readPidFile(file);
      if (recordAlive(rec)) {
        return { ok: false, pid: rec.pid };
      }
      try {
        unlinkSync(file);
      } catch {}
    }
  }
  return { ok: false, retry: true };
}
