// Tastatur der Radiogruppen und Tablisten (src/lib/roving.ts). Aufruf: node --no-warnings tests/roving.test.ts
import assert from 'node:assert/strict';
import { rovingIndex } from '../src/lib/roving.ts';

assert.equal(rovingIndex('ArrowRight', 0, 3), 1);
assert.equal(rovingIndex('ArrowDown', 2, 3), 0, 'am Ende vorne weiter');
assert.equal(rovingIndex('ArrowLeft', 0, 3), 2, 'am Anfang hinten weiter');
assert.equal(rovingIndex('ArrowUp', 1, 3), 0);
assert.equal(rovingIndex('Home', 2, 3), 0);
assert.equal(rovingIndex('End', 0, 3), 2);
assert.equal(rovingIndex('Enter', 0, 3), null, 'andere Tasten gehören nicht der Gruppe');
assert.equal(rovingIndex('ArrowRight', 0, 0), null, 'leere Gruppe');
console.log('roving ok');
