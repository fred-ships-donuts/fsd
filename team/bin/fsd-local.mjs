// fsd-local.mjs — this installation's tuning, outside git: agents.local.json ($FSD_STATE; in the container, /etc/fsd, owned by root: a
// role that wrote it in its own folder would change its own context limit), with the same paths as
// agents.json, on top of it. A single read for whoever reads agents.json (fsd-context, fsd-timing): the next section that
// needs local tuning uses the same merge, without reinventing it.
//   import { localConfig, merge } from './fsd-local.mjs'     merge(agentsJson.timing, localConfig().timing)
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/**
 * Field-by-field merge, also inside objects (bands.normal.urgentAt alone does not erase the rest of bands). Arrays and
 * scalars replace; a b that is not an object changes nothing.
 *
 * @param {any} a The base.
 * @param {any} b What goes on top.
 * @returns {any} The merged object (a itself when b is not an object).
 */
export function merge(a, b) {
  if (!isObj(b)) {
    return a;
  }
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v;
  }
  return out;
}

/**
 * The content of agents.local.json ({} without the file). Invalid JSON is a configuration error, with the file name.
 *
 * @returns {any} The parsed file.
 * @throws {Error} `agents.local.json is invalid: <reason>` when the JSON does not parse.
 */
export function localConfig() {
  const f = join(
    process.env.FSD_STATE_ROOT
      ? process.env.FSD_ETC || '/etc/fsd'
      : process.env.FSD_STATE || join(homedir(), '.config', 'fsd-agents'),
    'agents.local.json',
  );
  if (!existsSync(f)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch (e) {
    throw new Error(`agents.local.json is invalid: ${e.message}`);
  }
}
