// test-env — carregado antes de cada teste (npm test e npm run test:coverage). Na sessão de um papel o ambiente traz FSD_STATE,
// FSD_RUNNER, FSD_AGENT… do time de verdade; os testes montam o próprio mundo e não podem ler nem gravar nele.
for (const k of Object.keys(process.env)) {
  if (/^FSD_/.test(k) || k === 'GIT_CONFIG_GLOBAL') {
    delete process.env[k];
  }
}
// Cada processo de teste ganha um TMPDIR próprio (0700): um arquivo fixo em /tmp criado pelo teste de outro usuário (fsd-mel,
// fsd-stop-guard, a entrega dos roteiros de eval) dava EACCES e derrubava o npm test do Bob. Os filhos herdam o TMPDIR.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const own = mkdtempSync(join(tmpdir(), 'fsd-test-'));
process.env.TMPDIR = own;
process.on('exit', () => rmSync(own, { recursive: true, force: true }));
