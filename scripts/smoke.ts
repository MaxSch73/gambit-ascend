// Smoke-Test im echten Browser gegen den fertigen Build: jede Datei in scripts/smoke/ ist ein eigenständiger Abschnitt und läuft ohne Eintrag mit.
// Aufruf nach `npm run build`: `npm run smoke`, einzeln `npm run smoke -- online` (Teil des Dateinamens), anderer Build-Ordner `--dist=.claude/dist-x`.
// Screenshots: `--shots=<Ordner>` speichert, was die Abschnitte mit `shot(page, name)` aufnehmen. Einmalige Ansichten gehören in
// scripts/smoke/tmp-<name>.ts: git übergeht die Datei, und sie läuft nur, wenn man sie nennt (`npm run smoke -- tmp-<name>`).
// Nutzt das installierte Chrome (auf GitHub-Runnern vorhanden), lädt also keinen Browser herunter.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { browser, errors, server } from './smoke-lib.ts';

try {
  const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const dir = new URL('./smoke/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && (wanted.length ? wanted.some((w) => f.includes(w)) : !f.startsWith('tmp-'))).sort();
  assert.ok(files.length, 'Kein Abschnitt in scripts/smoke/ passt zu: ' + wanted.join(', '));
  for (const f of files) await import(new URL(f, dir).href);
  assert.deepEqual(errors, [], 'Fehler in der Seite');
  console.log('\nSmoke-Test ok');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  // Ein hängender Browser darf das Ende nicht aufhalten
  await Promise.race([browser.close().then(() => server.close()), new Promise((done) => setTimeout(done, 5000))]);
  process.exit();
}