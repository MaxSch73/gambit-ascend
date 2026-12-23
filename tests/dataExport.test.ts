// Datenexport: die gewählten Karten kommen zu dem dazu, was export_my_data liefert: node --no-warnings tests/dataExport.test.ts
import assert from 'node:assert/strict';
import type { Loadout } from '../src/core/chess.ts';
import { withMyCards } from '../src/lib/dataExport.ts';

const mine: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
const theirs: Loadout = { evo: 'p', hero: 'r', champ: 'q' };
const data = { email: 'a@example.org', matches: [{ id: '1', color: 'w' as const }, { id: '2', color: 'b' as const }, { id: '3', color: 'w' as const }] };
const none = { loadout_w: null, loadout_b: null, setup_w: null, setup_b: null };

const out = withMyCards(data, [
  // gewertet: beide Meldungen stimmen überein
  { ...none, id: '1', loadout_w: mine, loadout_b: theirs },
  // nie gewertet: nur die eigene Meldung liegt vor
  { ...none, id: '2', setup_b: { w: theirs, b: mine } },
  // eigene Meldung in heutiger Form, ohne Nonce ausgegeben
  { ...none, id: '3', setup_w: { ...mine, nonce: 'a'.repeat(32) } },
]);

assert.deepEqual(out, { email: 'a@example.org', matches: [{ id: '1', color: 'w', my_cards: mine }, { id: '2', color: 'b', my_cards: mine }, { id: '3', color: 'w', my_cards: mine }] });
console.log('ok Datenexport enthält die eigenen Karten je Partie');
