// Smoke-Test im echten Browser gegen den fertigen Build: jede Datei in scripts/smoke/ ist ein eigenständiger Abschnitt und läuft ohne Eintrag mit.
// Aufruf nach `npm run build`: `npm run smoke`, einzeln `npm run smoke -- online` (Teil des Dateinamens), anderer Build-Ordner `--dist=.claude/dist-x`.
// Screenshots: `--shots=<Ordner>` speichert, was die Abschnitte mit `shot(page, name)` aufnehmen. Einmalige Ansichten gehören in
// scripts/smoke/tmp-<name>.ts: git übergeht die Datei, und sie läuft nur, wenn man sie nennt (`npm run smoke -- tmp-<name>`).
// Mehrere Abschnitte laufen nebeneinander, jeder in einem eigenen Prozess mit eigenem Server und Browser (AT_ONCE).
// Nutzt das installierte Chrome (auf GitHub-Runnern vorhanden), lädt also keinen Browser herunter.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const AT_ONCE = 3;
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dir = new URL('./smoke/', import.meta.url);
const all = readdirSync(dir).filter((f) => f.endsWith('.ts')).sort();
// Ganzer Dateiname (so rufen sich die Unterprozesse auf) meint genau diese Datei
const files = wanted.length === 1 && all.includes(wanted[0]) ? wanted : all.filter((f) => (wanted.length ? wanted.some((w) => f.includes(w)) : !f.startsWith('tmp-')));
assert.ok(files.length, 'Kein Abschnitt in scripts/smoke/ passt zu: ' + wanted.join(', '));

if (files.length > 1) {
  const failed: string[] = [];
  const queue = [...files];
  const runOne = (f: string) => new Promise<void>((done) => {
    const child = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), f, ...flags]);
    let out = '';
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (d: string) => { out += d; });
    child.on('close', (code) => {
      if (code !== 0) failed.push(f);
      console.log(out.replace(/\n+Smoke-Test ok\s*$/, '').trimEnd());
      done();
    });
  });
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let f = queue.shift(); f; f = queue.shift()) await runOne(f); }));
  console.log(failed.length ? '\nSmoke-Test fehlgeschlagen: ' + failed.join(', ') : '\nSmoke-Test ok');
  process.exit(failed.length ? 1 : 0);
}

const { browser, errors, server } = await import('./smoke-lib.ts');
try {
  await import(new URL(files[0], dir).href);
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