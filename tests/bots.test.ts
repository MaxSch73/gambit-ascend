// Bots mit Charakter: Steckbriefe, Stil über Bewertungsgewichte, Reaktionen. node --no-warnings tests/bots.test.ts
import assert from 'node:assert/strict';
import { newGame, play, legalActions, createPosition, type Action, type Loadout, type State } from '../src/core/chess.ts';
import { evaluate, pickBotMove, NEUTRAL_WEIGHTS } from '../src/lib/bot.ts';
import { BOTS, botById, defaultBot, botOptions, botReaction } from '../src/lib/bots.ts';
import { isValidEmoteId } from '../src/lib/emotes.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (s: State, ...ms: string[]) => ms.reduce((x, m) => play(x, { t: 'move', from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)) })!, s);
const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

let count = 0;
const test = (name: string, fn: () => void) => {
  fn();
  count++;
  console.log('ok', name);
};

test('Steckbriefe: 5–7 Bots, eindeutig, Elo steigt, jede Stufe vertreten', () => {
  assert.ok(BOTS.length >= 5 && BOTS.length <= 7);
  assert.equal(new Set(BOTS.map((b) => b.id)).size, BOTS.length);
  assert.equal(new Set(BOTS.map((b) => b.name)).size, BOTS.length);
  for (let i = 1; i < BOTS.length; i++) assert.ok(BOTS[i].elo > BOTS[i - 1].elo, `${BOTS[i].name} stärker als ${BOTS[i - 1].name}`);
  assert.equal(BOTS[0].id, 'pip', 'Pip ist der schwächste Bot');
  for (const lv of [1, 2, 3] as const) assert.ok(BOTS.some((b) => b.level === lv), `Stufe ${lv}`);
  for (const b of BOTS) {
    assert.ok(b.style.de && b.style.en, `${b.name}: Stil in beiden Sprachen`);
    for (const id of Object.values(b.lines)) assert.ok(isValidEmoteId(id), `${b.name}: Emote ${id}`);
    assert.equal(defaultBot(b.level).level, b.level);
  }
  assert.equal(botById('gibtsnicht').id, defaultBot(2).id, 'unbekannte ID fällt auf Verein zurück');
});

test('Gewichte: neutral ändert die Bewertung nicht, Angriff und Sicherheit wirken', () => {
  const s = mv(newGame(NONE, NONE), 'e2e4', 'e7e5', 'g1f3', 'b8c6');
  assert.equal(evaluate(s, NEUTRAL_WEIGHTS), evaluate(s));
  // Weißer Springer und Dame nahe am schwarzen König
  const att = createPosition({
    pieces: [
      { sq: sq('g1'), c: 'w', k: 'k' }, { sq: sq('g8'), c: 'b', k: 'k' },
      { sq: sq('f6'), c: 'w', k: 'n' }, { sq: sq('h6'), c: 'w', k: 'q' }, { sq: sq('a8'), c: 'b', k: 'r' },
    ],
  });
  assert.ok(evaluate(att, { ...NEUTRAL_WEIGHTS, attack: 20 }) > evaluate(att), 'Angriff zählt Figuren am König');
  const castled = mv(newGame(NONE, NONE), 'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6');
  const k = play(castled, { t: 'move', from: sq('e1'), to: sq('g1') })!;
  assert.ok(evaluate(k, { ...NEUTRAL_WEIGHTS, safety: 2 }) > evaluate(k), 'Bauernschild zählt doppelt');
  const hero = newGame({ evo: null, hero: 'r', champ: null }, NONE);
  assert.ok(evaluate(hero, { ...NEUTRAL_WEIGHTS, hero: 2 }) > evaluate(hero), 'unbenutzter Held mehr wert');
});

test('Jeder Bot spielt mit seinen Optionen legale Züge', () => {
  const s = mv(newGame({ evo: 'n', hero: 'b', champ: 'q' }, { evo: 'p', hero: 'n', champ: 'k' }), 'e2e4', 'e7e5');
  const legal = legalActions(s);
  for (const b of BOTS) {
    const r = pickBotMove(s, b.level, { ...botOptions(b), timeBudgetMs: 60, seed: 3 });
    assert.ok(r && legal.some((a) => same(a, r.action)), `${b.name}: legaler Zug`);
  }
});

test('Reaktionen: Start, grober Fehler des Gegners, eigener Verlust, Ende', () => {
  const b = BOTS[BOTS.length - 1];
  assert.equal(botReaction(b, { kind: 'start' }), b.lines.start ?? null);
  // Bewertung aus Sicht des Bots springt nach oben: Gegner hat gepatzt
  assert.equal(botReaction(b, { kind: 'move', before: 20, after: 420 }), b.lines.blunder ?? null);
  assert.equal(botReaction(b, { kind: 'move', before: 20, after: -400 }), b.lines.ouch ?? null);
  assert.equal(botReaction(b, { kind: 'move', before: 20, after: 60 }), null, 'ruhige Züge ohne Spruch');
  assert.equal(botReaction(b, { kind: 'move', before: 29000, after: 29500 }), null, 'Mattwerte sind kein Patzer');
  assert.equal(botReaction(b, { kind: 'end', won: true }), b.lines.win ?? null);
  assert.equal(botReaction(b, { kind: 'end', won: false }), b.lines.lose ?? null);
  assert.equal(botReaction(b, { kind: 'end', won: null }), b.lines.draw ?? null);
});

test('Beweglichkeit: freier Turm besser als eingesperrter (gleiches Material, gleiche Feldwerte)', () => {
  // Springer a2+b1 sperren den Turm ein, g1+h2 nicht; alle vier Felder haben denselben Springer-Feldwert.
  const pos = (n1: string, n2: string) => createPosition({
    pieces: [
      { sq: sq('d3'), c: 'w', k: 'k' }, { sq: sq('e8'), c: 'b', k: 'k' }, { sq: sq('a1'), c: 'w', k: 'r' },
      { sq: sq('c4'), c: 'w', k: 'p' }, { sq: sq(n1), c: 'w', k: 'n' }, { sq: sq(n2), c: 'w', k: 'n' },
    ],
  });
  assert.ok(evaluate(pos('g1', 'h2')) > evaluate(pos('a2', 'b1')));
});

test('Kundschafter: unbenutzt weniger wert als andere Helden, ohne eigenen Bonus für den Tausch', () => {
  const base = evaluate(newGame(NONE, NONE));
  const val = (hero: 'p' | 'n' | 'b' | 'r') => evaluate(newGame({ evo: null, hero, champ: null }, NONE)) - base;
  for (const h of ['p', 'b', 'r'] as const) assert.ok(val('n') < val(h), `Kundschafter < ${h}`);
  assert.equal(val('n'), 0, 'kein Haltewert: der Bot tauscht, sobald die Suche es für gut hält');
});

test('Kundschafter: Bot tauscht, wenn der Tausch nahezu so gut ist wie der beste Zug', () => {
  // Aus einer Bot-gegen-Bot-Partie (Tiefe 2): Schwarz tauscht Springer e5 mit Läufer g4.
  const lo: Loadout = { evo: 'p', hero: 'n', champ: 'k' };
  const s = mv(newGame(lo, lo), ...('e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 b1c3 f8b4 e1g1 e8g8 d2d4 e5d4 f3d4 b4c3 b2c3 f6e4 ' +
    'd1f3 f8e8 d4f5 d7d5 f5g7 g8g7 f1d1 c6e5 f3e3 c7c6 c3d3 e4f2 e3g3 c8g4 b5c6').split(' '));
  const r = pickBotMove(s, 2, { timeBudgetMs: 1e9, maxDepth: 2 });
  assert.deepEqual(r?.action, { t: 'hero', from: sq('e5'), target: sq('g4') });
});

console.log(`${count} Bot-Charakter-Tests bestanden`);
