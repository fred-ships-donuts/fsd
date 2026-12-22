import { acquireLock, LockBusyError } from '../core/lock.js';
import { liveRun } from '../core/runJournal.js';
import { scopePaths, type Env } from '../core/scope.js';

// Checks shared by the commands that write outside the engine (donut new, fry): one place for the rule and its
// message (SPEC 5.5).

/**
 * Runs `body` (the check and the write of a donut command) holding `.fsd/cache/lock` (SPEC 5.5 "Gravação"). Throws
 * LockBusyError when another fsd run is in progress: the lock is held, or a run of an older fsd left a live run directory.
 *
 * @throws {LockBusyError} When another fsd run is in progress.
 */
export function withDonutLock<T>(env: Env, body: () => T): T {
  const cache = scopePaths('project', env).cache;
  const lock = acquireLock(cache);
  try {
    if (liveRun(cache)) {
      throw new LockBusyError();
    }
    return body();
  } finally {
    lock.release();
  }
}
