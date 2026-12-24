// test-env — loaded before each test (npm test and npm run test:coverage). In a role session the environment carries FSD_STATE,
// FSD_RUNNER, FSD_AGENT… of the real team; the tests build their own world and must not read or write it.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

for (const k of Object.keys(process.env)) {
  if (/^FSD_/.test(k) || k === 'GIT_CONFIG_GLOBAL') {
    delete process.env[k];
  }
}

// Each test file runs in its own process and gets its own temporary folder, removed when the process ends: most tests never
// remove what they create, and millions of leftovers used every inode of the disk. The name is short because socket paths
// have a length limit.
const machine = tmpdir(),
  own = mkdtempSync(join(machine, 't-'));
process.env.TMPDIR = own;

// tsx keeps its compiled files in the temporary folder: a link to the shared ones, or every process compiles them again.
if (process.geteuid) {
  const cache = `tsx-${process.geteuid()}`;
  mkdirSync(join(machine, cache), { recursive: true });
  symlinkSync(join(machine, cache), join(own, cache));
}

const clean = () => {
  try {
    rmSync(own, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // A process the test left running can still write here: what is left must not fail the test.
  }
};
process.on('exit', clean);
// A signal ends the process with no exit event, and that is how an interrupted run stops its test files.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  const stop = () => {
    if (process.listenerCount(signal) > 1) {
      return; // the code under test handles this signal itself
    }
    clean();
    process.off(signal, stop);
    process.kill(process.pid, signal);
  };
  process.on(signal, stop);
}
