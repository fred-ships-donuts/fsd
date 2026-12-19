// fsd-timing.mjs — the team's timings: the only reader of agents.json → timing, with this install's agents.local.json
// timing on top (field-by-field merge, fsd-local.mjs). No defaults: a missing field is a configuration error,
// not a hidden number. An environment variable, when set, overrides everything (see ENV).
//   import { timing } from './fsd-timing.mjs'     timing().turn.silentMin
//   node fsd-timing.mjs <field…>                                one value per line (for the bash scripts), e.g. stop.waitSeconds
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { localConfig, merge } from './fsd-local.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REQUIRED = [
  'waits.expireMin',
  'deadlock.cycleMin',
  'deadlock.stallMin',
  'judge.timeoutMin',
  'readyGraceMin',
  'stop.pollSeconds',
  'stop.waitSeconds',
  'cleanup.loopSeconds',
  'cleanup.mergedMin',
  'turn.silentMin',
  'turn.toolGraceMin',
  'turn.toolDefaultMin',
  'turn.maxUnstick',
  'turn.watchSeconds',
  'turn.idleMin',
  'turn.maxNudges',
  'progress.everyMin',
  'progress.cardMin',
  'progress.repeatMin',
  'progress.stallMin',
  'progress.pauseMin',
  'progress.inboxMin',
  // New flow (maquinas.md §8; turn.maxRetries comes from §4.4).
  'turn.maxRetries',
  'query.answerMin',
  'query.judgeMin',
  'query.adversaryMin',
  'query.adversaryRetryMin',
  'gate.timeoutMin',
  'gate.maxRounds',
  'step.maxMin',
  'step.normalMin',
  'step.mergeHintMin',
  'step.splitHintMin',
  'stepReview.maxMin',
  'fix.maxMin',
  'call.fireMin',
  'tray.maxItems',
  'tray.recommendedItems',
];
// Old shortcuts, for a single test or session: they win over agents.json.
const ENV = { readyGraceMin: 'FSD_READY_GRACE', 'stop.waitSeconds': 'FSD_STOP_WAIT' };
// Required = a real number greater than zero: "5", null or text count as missing.
const isPositive = (v) => typeof v === 'number' && v > 0;
const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
const set = (o, path, v) => {
  const ks = path.split('.');
  const last = ks.pop();
  ks.reduce((x, k) => (x[k] ??= {}), o)[last] = v;
};

// Sign of life: fsd-context-guard writes one file here per tool in progress; the supervisor reads it.
// In the native team it lives in the role's state folder: the session's /tmp is 0700 for the role, and the supervisor can't read it.
export const liveDir = (agent) =>
  process.env.FSD_STATE_ROOT
    ? join(process.env.FSD_STATE_ROOT, String(agent), 'live')
    : join(tmpdir(), 'fsd-live', String(agent));

let cache,
  localError = null;
// The timing is read by always-on processes (the supervisor): a broken agents.local.json
// must not take them down. A local override that is not valid JSON, or that leaves a required field invalid, is
// ignored with a warning (stderr, and timingLocalError() for fsd-watch to show): agents.json, the team config, applies.
// A field missing from agents.json itself is still an error.
export const timingLocalError = () => (timing(), localError);
/**
 * The team's timings: agents.json → timing with agents.local.json on top and the ENV variables over everything.
 * Read once per process (cache).
 * @returns {Record<string, any>} the merged timing; every REQUIRED field is a number greater than zero.
 * @throws {Error} `agents.json → timing is missing <fields>` when agents.json itself leaves a required field missing
 *   or not a number greater than zero.
 */
export function timing() {
  if (cache) {
    return cache;
  }
  const base = JSON.parse(readFileSync(join(HERE, '..', 'agents.json'), 'utf8')).timing || {};
  const build = (loc) => {
    const t = structuredClone(merge(base, loc));
    for (const [k, e] of Object.entries(ENV)) {
      if (Number(process.env[e]) > 0) {
        set(t, k, Number(process.env[e]));
      }
    }
    return [t, REQUIRED.filter((k) => !isPositive(get(t, k)))];
  };
  let loc;
  try {
    loc = localConfig().timing;
  } catch (e) {
    localError = e.message;
  }
  let [t, missing] = build(loc);
  if (missing.length && loc !== undefined) {
    const [t0, m0] = build(undefined);
    if (!m0.length) {
      localError = `agents.local.json → timing leaves invalid: ${missing.join(', ')}`;
      [t, missing] = [t0, m0];
    }
  }
  if (missing.length) {
    throw new Error(`agents.json → timing is missing ${missing.join(', ')}`);
  }
  if (localError) {
    process.stderr.write(`fsd-timing: ${localError}; using agents.json\n`);
  }
  return (cache = t);
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const t = timing();
    for (const k of process.argv.slice(2)) {
      const v = get(t, k);
      if (v === undefined) {
        throw new Error(`timing is missing ${k}`);
      }
      console.log(v);
    }
  } catch (e) {
    console.error(`fsd-timing: ${e.message}`);
    process.exit(2);
  }
}
