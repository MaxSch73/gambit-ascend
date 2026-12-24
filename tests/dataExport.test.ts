// Datenexport: Karten und gewechselte Schlüssel kommen zu dem dazu, was export_my_data liefert: node --no-warnings tests/dataExport.test.ts
import assert from 'node:assert/strict';
import type { Loadout } from '../src/core/chess.ts';
import { withMyCardsAndKeys } from '../src/lib/dataExport.ts';

const mine: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
const theirs: Loadout = { evo: 'p', hero: 'r', champ: 'q' };
const data = { email: 'a@example.org', matches: [{ id: '1', color: 'w' as const }, { id: '2', color: 'b' as const }, { id: '3', color: 'w' as const }] };
const none = { loadout_w: null, loadout_b: null, setup_w: null, setup_b: null };

const out = withMyCardsAndKeys(data, [
  // gewertet: beide Meldungen stimmen überein
  { ...none, id: '1', loadout_w: mine, loadout_b: theirs },
  // nie gewertet: nur die eigene Meldung liegt vor
  { ...none, id: '2', setup_b: { w: theirs, b: mine } },
  // eigene Meldung in heutiger Form, ohne Nonce ausgegeben
  { ...none, id: '3', setup_w: { ...mine, nonce: 'a'.repeat(32) } },
]);

const game = { my_cards: mine, my_key_changes: [] };
assert.deepEqual(out, { email: 'a@example.org', matches: [{ id: '1', color: 'w', ...game }, { id: '2', color: 'b', ...game }, { id: '3', color: 'w', ...game }] });
console.log('ok Datenexport enthält die eigenen Karten je Partie');

// Gerätewechsel: die späteren Schlüssel stehen in keys_*, die Zeile trägt auch die des Gegners
const later = (side: string) => [{ from: 4, key: `${side}-second` }, { from: 9, key: `${side}-third` }];
const switched = withMyCardsAndKeys(
  { matches: [{ id: '1', color: 'w' as const, my_key: 'w-first' }, { id: '2', color: 'b' as const, my_key: 'b-first' }, { id: '3', color: 'w' as const, my_key: null }] },
  [
    { ...none, id: '1', keys_w: later('w'), keys_b: later('their') },
    { ...none, id: '2', keys_w: later('their'), keys_b: later('b') },
  ],
);
assert.deepEqual(switched.matches.map((m) => m.my_key_changes), [later('w'), later('b'), []]);
assert.deepEqual(switched.matches.map((m) => m.my_key), ['w-first', 'b-first', null]);
assert.doesNotMatch(JSON.stringify(switched), /their/, 'keine Schlüssel des Gegners in der Datei');
console.log('ok Datenexport enthält alle eigenen Schlüssel, keine fremden');
