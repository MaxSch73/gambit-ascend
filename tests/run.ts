// Führt jede tests/*.test.ts in einem eigenen Prozess aus, auch nach einem Fehler, und nennt am Ende alle fehlgeschlagenen.
// Neue Testdateien laufen ohne Eintrag mit. Einzeln: node --no-warnings tests/<name>.test.ts
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = new URL('.', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.test.ts')).sort();
const failed: string[] = [];
for (const f of files) {
  console.log(`\n=== ${f}`);
  const r = spawnSync(process.execPath, ['--no-warnings', fileURLToPath(new URL(f, dir))], { stdio: 'inherit' });
  if (r.status !== 0) failed.push(f);
}
console.log(`\n${files.length - failed.length} von ${files.length} Testdateien bestanden`);
if (failed.length) {
  console.log('Fehlgeschlagen: ' + failed.join(', '));
  process.exit(1);
}
