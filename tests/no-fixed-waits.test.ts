// Tests warten auf Zustände (tests/wait.ts), nie eine feste Zeit: unter Last ist die zu kurz.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
const WAITS = [
  /setTimeout\(.*,\s*(\d[\d_]*)\s*\)/g, // einzeilig
  /setTimeout\([^\n]*\{\s*\n[\s\S]*?\n\s*\},\s*(\d[\d_]*)\s*\)/g, // Rückruf über mehrere Zeilen
  /\b(?:setTimeout|sleep|waitForTimeout)\(\s*(\d[\d_]*)\s*[,)]/g, // node:timers/promises und Helfer
];
const waits = readdirSync(dir).filter((f) => f.endsWith('.ts')).flatMap((f) => {
  const code = readFileSync(new URL(f, dir), 'utf8');
  return WAITS.flatMap((re) => [...code.matchAll(re)]).filter((m) => Number(m[1].replaceAll('_', '')) > 0)
    .map((m) => `${f}:${code.slice(0, m.index).split('\n').length}`);
});
assert.deepEqual(waits, [], 'feste Wartezeit statt until() oder drain()');
console.log('keine festen Wartezeiten ok');
