// test-env — loaded before each test (npm test and npm run test:coverage). In a role session the environment carries FSD_STATE,
// FSD_RUNNER, FSD_AGENT… of the real team; the tests build their own world and must not read or write it.
for (const k of Object.keys(process.env)) {
  if (/^FSD_/.test(k) || k === 'GIT_CONFIG_GLOBAL') {
    delete process.env[k];
  }
}
