// fsd-pid.mjs — pid file with identity (F1.8). No I/O on import.
// Content: {"pid":N,"start":<starttime from /proc/N/stat, in ticks since boot>,"boot":"<boot_id>"}. Alive = same boot, same
// starttime and kill -0 (EPERM counts as alive). So a pid reused by another process (or after a reboot) does not count.
// Old file (only the number): kill -0 decides, as before; it goes away on the next start of the loop. Without /proc (macOS): only kill -0.
import { readFileSync, writeFileSync, linkSync, openSync, writeSync, closeSync, unlinkSync } from 'node:fs';

const readOr = (f, d = null) => {
  try {
    return readFileSync(f, 'utf8');
  } catch {
    return d;
  }
};
export const bootId = () => (readOr('/proc/sys/kernel/random/boot_id') || '').trim() || null;
/**
 * Field 22 of /proc/<pid>/stat. The name (field 2) may have spaces and parentheses: cuts after the last ")".
 *
 * @param {number} pid The process.
 * @returns {string | null} The start time in ticks since boot, or null without /proc.
 */
export function startTime(pid) {
  const s = readOr(`/proc/${pid}/stat`);
  if (!s) {
    return null;
  }
  const f = s.slice(s.lastIndexOf(')') + 2).split(' ');
  return f[19] || null; // fields 3.. → index 0 = field 3; field 22 is index 19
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
/**
 * Whether the pid record is alive: same boot, same start time and kill -0.
 *
 * @param {any} rec The record (parsePid(...)).
 * @param {any} [now] The identity of the pid now (tests replace it).
 * @returns {boolean} True when the same process is still running.
 */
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
// The record is born complete: written to a temp file and linked to the name, which fails with EEXIST like wx. With
// open+write, whoever read the file between the two would see it empty, take it as dead and delete it (two owners).
// A file system without link: falls back to wx.
function create(file) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(identity())); // inside the try: a write that fails midway does not leave the temp file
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
 * Takes the pid file in a single loop: creates without overwriting; one from a dead process (or from another owner of the same
 * number) is taken over.
 * @param {string} file The pid file path.
 * @returns {{ ok: boolean, pid?: number, retry?: boolean }} `{ ok: true }`, `{ ok: false, pid }` (another one alive) or
 *   `{ ok: false, retry: true }` (gave up after 3 attempts).
 * @throws {Error} A file system error other than EEXIST (for example EACCES on the folder).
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
