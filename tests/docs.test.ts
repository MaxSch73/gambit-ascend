// Die lebende Doku nennt nur Dateien, die es gibt, und keine im Glossar vermiedenen Wörter.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const DOCS = [
  'README.md', 'STAND.md', 'PRODUCT.md', 'DESIGN.md', 'docs/ONLINE.md', 'docs/PGN.md',
  'docs/adr/0001-kein-eigener-server.md', 'docs/adr/0002-app-als-sammelobjekt.md',
];
// Nur Wörter, die keine zweite Bedeutung haben; der Rest von „_Avoid_“ bleibt dem Review.
const AVOID = /(?<![\w-])(Elo|Bot-Elo|Server-Elo|Ranked|Loadouts?|Draft(-\w+)?|Tutorial|Kampfladung|Onboarding)(?![\w])/g;
// Wird beim Deploy erzeugt und ist nicht eingecheckt.
const GENERATED = new Set(['supabase/functions/_shared']);

for (const doc of DOCS) {
  const text = readFileSync(new URL(doc, root), 'utf8');
  const prose = text.replace(/`[^`\n]*`/g, '');
  assert.deepEqual([...prose.matchAll(AVOID)].map((m) => m[0]), [], doc + ': vermiedene Begriffe');
  const gone = [...text.matchAll(/`((?:src|scripts|tests|supabase|docs)\/[\w./-]*\w)\/?`/g)]
    .map((m) => m[1])
    .filter((p) => !GENERATED.has(p) && !existsSync(new URL(p, root)));
  assert.deepEqual(gone, [], doc + ': Datei fehlt');
}
console.log('docs ok');
