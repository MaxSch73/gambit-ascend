// Tests warten auf Zustände (tests/wait.ts), nie eine feste Zeit: unter Last ist die zu kurz.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
const waits = readdirSync(dir).filter((f) => f.endsWith('.ts')).flatMap((f) =>
  readFileSync(new URL(f, dir), 'utf8').split('\n').flatMap((line, i) => (/setTimeout\(.*,\s*[1-9][\d_]*\s*\)/.test(line) ? [`${f}:${i + 1}`] : [])));
assert.deepEqual(waits, [], 'feste Wartezeit statt until() oder drain()');
console.log('keine festen Wartezeiten ok');
