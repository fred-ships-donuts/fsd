// Sonda temporária da #347 (sai antes do merge): mede no CI se o utimes com segundos fracionários deixa o mtimeMs abaixo do carimbo.
import { test } from 'node:test';
import { writeFileSync, utimesSync, statSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
test('probe #347: utimes rounding', () => {
  const d = mkdtempSync(join(tmpdir(), 'probe-')),
    f = join(d, 'x');
  writeFileSync(f, 'x');
  let bad = 0;
  const ex = [];
  const base = Date.now();
  for (let i = 0; i < 5000; i++) {
    const ms = base + i * 60000 + (i % 1000);
    utimesSync(f, ms / 1000, ms / 1000);
    const m = statSync(f).mtimeMs;
    if (m < ms) {
      bad++;
      if (ex.length < 3) {
        ex.push([ms, m]);
      }
    }
  }
  console.log(`PROBE347 tmpdir=${tmpdir()} bad=${bad}/5000 ex=${JSON.stringify(ex)}`);
});
