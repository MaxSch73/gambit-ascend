// Alle Prüfungen vor „fertig“, dieselben wie in der CI (.github/workflows/deploy.yml): npm run check
// Beginn und Ergebnis je Schritt, volle Ausgabe nur bei Fehlern. Läuft nach einem Fehler weiter; nur der Smoke-Test braucht den Build.
import { spawnSync } from 'node:child_process';

const STEPS = [
  'npx tsc --noEmit -p .',
  'npx tsc --noEmit -p tsconfig.node.json', // tests/ und scripts/ mit Node-Typen
  'npx --yes svelte-check@4.7.9 --fail-on-warnings', // per npx, weil svelte-check als Peer noch TypeScript < 7 verlangt
  'npm test',
  'npm run fn:check', // Edge Function mit dem aktuellen src/core
  'npm run schema-check', // Live-Schema aktuell? Ohne VITE_SUPABASE_* übersprungen
  'npm run build',
  'npm run smoke',
];
const failed: string[] = [];
for (const step of STEPS) {
  if (step === 'npm run smoke' && failed.includes('npm run build')) {
    console.log('ausgelassen  ' + step + ' (kein Build)');
    continue;
  }
  console.log('läuft   ' + step);
  const started = Date.now();
  const r = spawnSync(step, { shell: true, encoding: 'utf8', maxBuffer: 2 ** 28, env: { ...process.env, CI: '1' } });
  const seconds = Math.round((Date.now() - started) / 1000);
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  if (r.status !== 0) {
    failed.push(step);
    console.log(out);
  }
  const note = /schema-check übersprungen/.test(out) ? ' (übersprungen: keine Zugangsdaten)'
    : /nach dem Merge einspielen/.test(out) ? ' (Schema nach dem Merge einspielen)' : '';
  console.log(`${r.status === 0 ? 'ok    ' : 'FEHLER'}  ${step}  ${seconds} s${note}`);
}
if (failed.length) {
  console.log('\nFehlgeschlagen: ' + failed.join(', '));
  process.exitCode = 1;
}
