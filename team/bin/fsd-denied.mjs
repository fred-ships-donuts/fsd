// fsd-denied.mjs — classifier denial (#160). The PermissionDenied hook only RECORDS (id of the redirects.json row + tool_use_id,
// never the tool_input); the next PreToolUse/PostToolUse READS and consumes it (single use, TTL). The tool_use_id avoids counting twice. One file per session in <state>/denied/, 0600, atomic write.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** Row id recorded for a denial that matches no row in redirects.json. */
export const UNMATCHED = '_unmatched'; // denial with no row in redirects.json
/** How long a recorded denial stays pending before {@link consume} ignores it: 10 minutes. */
export const TTL_MS = 10 * 60 * 1000;
const SEEN_MAX = 20;
export const deniedDir = () =>
  join(process.env.FSD_STATE || join(process.env.HOME || '', '.config', 'fsd-agents'), 'denied');
const fileOf = (dir, session) => join(dir, `${String(session).replace(/[^A-Za-z0-9_-]/g, '_')}.json`);
function read(f) {
  try {
    const j = JSON.parse(readFileSync(f, 'utf8'));
    return { pending: j.pending ?? null, seen: Array.isArray(j.seen) ? j.seen : [] };
  } catch {
    return { pending: null, seen: [] };
  }
}
function write(dir, f, st) {
  mkdirSync(dir, { recursive: true });
  const t = `${f}.${process.pid}.tmp`;
  writeFileSync(t, JSON.stringify(st), { mode: 0o600 });
  renameSync(t, f);
}

/**
 * Records a classifier denial for the session (one pending at a time: a new denial overwrites the unconsumed one). Called
 * by the PermissionDenied hook; never stores the tool input. Writes `<dir>/<session>.json` atomically, mode 0600.
 * @param {{ dir?: string, session: string, toolUseId: string, id: string, now?: number }} denial `dir`: the folder (default
 *   {@link deniedDir}) · `session`: the session id · `toolUseId`: the denied call, for dedup · `id`: the redirects.json row
 *   (or {@link UNMATCHED}) · `now`: the time in milliseconds.
 * @returns {boolean} `true` when recorded; `false` if the tool_use_id was already seen (dedup) or data is missing.
 */
export function record({ dir = deniedDir(), session, toolUseId, id, now = Date.now() }) {
  if (!session || !toolUseId || !id) {
    return false;
  }
  const f = fileOf(dir, session);
  const st = read(f);
  if (st.seen.includes(toolUseId)) {
    return false;
  }
  write(dir, f, { pending: { id, toolUseId, at: now }, seen: [...st.seen, toolUseId].slice(-SEEN_MAX) });
  return true;
}
/**
 * Reads and consumes the session's pending denial (single use), as the next PreToolUse/PostToolUse hook does.
 * @param {{ dir?: string, session: string, now?: number, ttl?: number }} query `dir`: the folder (default {@link deniedDir})
 *   · `session`: the session id · `now`: the time in milliseconds · `ttl`: maximum age (default {@link TTL_MS}).
 * @returns {string | null} The row id, or `null` when nothing is pending or it expired by the TTL.
 */
export function consume({ dir = deniedDir(), session, now = Date.now(), ttl = TTL_MS }) {
  if (!session) {
    return null;
  }
  const f = fileOf(dir, session);
  const st = read(f);
  if (!st.pending) {
    return null;
  }
  write(dir, f, { pending: null, seen: st.seen });
  return now - st.pending.at <= ttl ? st.pending.id : null;
}
