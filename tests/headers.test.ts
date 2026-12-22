// CLAUDE.md verweist für die Übersicht der Module auf ihre erste Zeile: Sie muss ein Kommentar sein, der den Zweck nennt.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const missing = readdirSync('src/lib').filter((f) => f.endsWith('.ts') && !/^\/\/ \S.{20,}/.test(readFileSync('src/lib/' + f, 'utf8')));
assert.deepEqual(missing, [], 'erste Zeile ohne Kommentar zum Zweck des Moduls');
console.log('Kopfkommentare: jedes Modul in src/lib nennt seinen Zweck');
