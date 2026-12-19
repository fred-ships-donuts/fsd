import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localConfig } from './fsd-local.mjs';
test("fsd-local: in the container the local file is the root's; what a role writes in its own folder does not count", () => {
  const etc = mkdtempSync(join(tmpdir(), 'etc-')),
    st = mkdtempSync(join(tmpdir(), 'st-'));
  const keep = { ...process.env };
  try {
    writeFileSync(join(st, 'agents.local.json'), '{"claude_common":{"context":{"restartAbove":999999}}}');
    process.env.FSD_STATE = st;
    process.env.FSD_ETC = etc;
    assert.equal(localConfig().claude_common.context.restartAbove, 999999);
    process.env.FSD_STATE_ROOT = '/x';
    assert.deepEqual(localConfig(), {});
    writeFileSync(join(etc, 'agents.local.json'), '{"timing":{"a":1}}');
    assert.deepEqual(localConfig(), { timing: { a: 1 } });
    writeFileSync(join(etc, 'agents.local.json'), '{');
    assert.throws(localConfig, /agents\.local\.json is invalid/);
  } finally {
    for (const k of ['FSD_STATE', 'FSD_ETC', 'FSD_STATE_ROOT']) {
      if (keep[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = keep[k];
      }
    }
  }
});
