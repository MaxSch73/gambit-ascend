// Lizenzdatei des Builds gegen den Bestand: node --no-warnings tests/licenses.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { build } from 'vite';
import { REPO_URL } from '../src/lib/feedback.ts';

const read = (path: string): string => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const result = await build({ root: new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), logLevel: 'silent', build: { write: false } });
const output = [result].flat().flatMap((r) => ('output' in r ? r.output : []));
const asset = output.find((o) => o.type === 'asset' && o.fileName === 'lizenzen.txt');
assert.ok(asset?.type === 'asset', 'Der Build enthält lizenzen.txt');
const text = String(asset.source);
const contains = (part: string, what: string) => assert.ok(text.includes(part.trim()), what + ' fehlt in lizenzen.txt');

// Figurensets: jeder Ordner mit seinem Lizenztext
for (const set of readdirSync(new URL('../src/assets/pieces', import.meta.url))) contains(read(`src/assets/pieces/${set}/LICENSE`), 'Figurenset ' + set);
// merida steht unter GPL: der volle Lizenztext liegt bei
contains('GNU GENERAL PUBLIC LICENSE', 'GPL-Text');

// Schriften: jede Datei ist genannt, jeder Lizenztext enthalten
for (const file of readdirSync(new URL('../src/assets/fonts', import.meta.url)))
  contains(file.endsWith('.woff2') ? file : read('src/assets/fonts/' + file), 'Schrift ' + file);

// Bibliotheken: alles aus package.json "dependencies", Svelte und jedes Paket, von dem Code im Build steckt
const shipped = new Set<string>([...Object.keys(JSON.parse(read('package.json')).dependencies), 'svelte']);
for (const o of output) {
  if (o.type !== 'chunk') continue;
  for (const id of o.moduleIds) {
    const name = id.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)\//)?.[1];
    if (name) shipped.add(name);
  }
}
for (const name of shipped) assert.match(text, new RegExp(`^${name} \\d`, 'm'), 'Bibliothek ' + name + ' fehlt in lizenzen.txt');

// Impressum (DE, EN) verlinkt die Datei
for (const page of ['impressum.html', 'imprint.html']) assert.ok(read(page).includes('href="lizenzen.txt"'), page + ' verlinkt lizenzen.txt nicht');

// README nennt die Schriften, die app.css lädt
const families = [...read('src/app.css').matchAll(/@font-face \{ font-family: '([^']+)';[^}]*url\(/g)].map((m) => m[1]!.replace(/ Variable$/, ''));
assert.ok(families.length > 0);
for (const family of families) assert.ok(read('README.md').includes(family), 'README nennt die Schrift ' + family + ' nicht');

// Eigene Lizenz: LICENSE, Paketangaben, README und Impressum nennen dieselbe; Impressum und Startseite verlinken den Quellcode
const OWN = 'AGPL-3.0-or-later';
assert.match(read('LICENSE'), /^\s*GNU AFFERO GENERAL PUBLIC LICENSE\n\s*Version 3,/, 'LICENSE enthält nicht den AGPL-Text');
assert.equal(JSON.parse(read('package.json')).license, OWN, 'package.json');
assert.equal(JSON.parse(read('package-lock.json')).packages[''].license, OWN, 'package-lock.json');
for (const page of ['README.md', 'impressum.html', 'imprint.html']) assert.ok(read(page).includes(OWN), page + ' nennt ' + OWN + ' nicht');
for (const page of ['impressum.html', 'imprint.html']) assert.ok(read(page).includes(`href="${REPO_URL}"`), page + ' verlinkt den Quellcode nicht');
assert.ok(read('src/screens/Home.svelte').includes('href={REPO_URL}'), 'Startseite verlinkt den Quellcode nicht');

console.log('Lizenzen: alle Prüfungen bestanden');
