// Regeln einer laufenden Partie (src/lib/matchRules.ts). node --no-warnings tests/matchRules.test.ts
import assert from 'node:assert/strict';
import { forfeitPending, mayHandover, resolveHostColor, mayOfferDraw, type MatchView } from '../src/lib/matchRules.ts';

const base: MatchView = { over: false, online: true, bot: false, ranked: false, myTurn: false, peerGone: false, disconnectedAt: null, canSend: true, offline: false, handedOver: false, drawPending: false };
const m = (x: Partial<MatchView>): MatchView => ({ ...base, ...x });
let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

test('Abbruchsieg: Frist läuft nur online, ungewertet oder gewertet mit Gegner am Zug', () => {
  const gone = { peerGone: true, disconnectedAt: 1000 };
  assert.equal(forfeitPending(m(gone)), true);
  assert.equal(forfeitPending(m({ ...gone, ranked: true, myTurn: false })), false, 'gewertet: über Abwesenheit entscheidet der Server');
  assert.equal(forfeitPending(m({ ...gone, ranked: true, myTurn: true })), false);
  assert.equal(forfeitPending(m({ ...gone, myTurn: true })), true, 'ungewertet zählt der Zug nicht');
  assert.equal(forfeitPending(m({ ...gone, over: true })), false);
  assert.equal(forfeitPending(m({ ...gone, offline: true })), false, 'ohne eigene Verbindung keine Frist');
  assert.equal(forfeitPending(m({ ...gone, online: false })), false);
  assert.equal(forfeitPending(m({ peerGone: true })), false, 'ohne Zeitpunkt keine Frist');
  assert.equal(forfeitPending(m({ disconnectedAt: 1000 })), false, 'Gegner wieder da');
});

test('Übergabe: nur online, ungewertet, einmal, solange die Partie läuft', () => {
  assert.equal(mayHandover(base), true);
  assert.equal(mayHandover(m({ ranked: true })), false);
  assert.equal(mayHandover(m({ handedOver: true })), false);
  assert.equal(mayHandover(m({ over: true })), false);
  assert.equal(mayHandover(m({ online: false })), false);
});

test('Remis anbieten: lokal immer, gegen den Bot nie, online nur verbunden und ohne offenes Angebot', () => {
  assert.equal(mayOfferDraw(base), true);
  assert.equal(mayOfferDraw(m({ online: false, canSend: false, peerGone: true })), true, 'lokal am selben Gerät');
  assert.equal(mayOfferDraw(m({ online: false, bot: true })), false);
  assert.equal(mayOfferDraw(m({ canSend: false })), false);
  assert.equal(mayOfferDraw(m({ peerGone: true })), false);
  assert.equal(mayOfferDraw(m({ drawPending: true })), false);
  assert.equal(mayOfferDraw(m({ over: true })), false);
});

test('Farbwahl des Gastgebers: feste Farbe bleibt, Zufall würfelt nach dem Wurf', () => {
  assert.equal(resolveHostColor('w', 0.99), 'w');
  assert.equal(resolveHostColor('b', 0), 'b');
  assert.equal(resolveHostColor('random', 0.1), 'w');
  assert.equal(resolveHostColor('random', 0.5), 'b');
});

console.log(`\n${count} Partie-Regeln bestanden.`);
