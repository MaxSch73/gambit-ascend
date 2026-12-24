// Aufstieg (Startseite für Neue): Ablauf der drei Runden über die echte Spiellogik: node --no-warnings tests/ascent.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inCheck, legalActions, play, sqName } from '../src/core/chess.ts';
import { ROUNDS, playCard, targets } from '../src/lib/ascent.ts';
import { ART, paintArt } from '../src/lib/iso.ts';

let count = 0;
const check = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };
const names = (i: number) => targets(i, playCard(i).at(-1)!).map((a) => sqName(a.to)).sort();

check('Je eine Runde für Champion, Held und Evolution', () => assert.deepEqual(ROUNDS.map((r) => r.slot), ['champ', 'hero', 'evo']));
check('Runde 1: Ohne den Monarch wäre es matt, er entwischt nach g3', () => {
  const s = ROUNDS[0]!.start;
  assert.ok(inCheck(s, 'w'));
  assert.deepEqual([...new Set(legalActions(s).map((a) => a.t))], ['champ'], 'Ein normaler Zug rettet den König');
  assert.deepEqual(names(0), ['g3']);
});
check('Runde 2: Das Bollwerk kommt aufs Brett, Schwarz antwortet, danach setzen zwei Züge matt', () => {
  const [hero, reply, ...rest] = playCard(1);
  assert.deepEqual(rest, []);
  assert.equal(hero!.turn, 'b');
  assert.equal(reply!.turn, 'w');
  assert.deepEqual(names(1), ['a8', 'h8']);
});
check('Runde 3: Der Rammbock zieht über den eigenen Bauern matt', () => assert.deepEqual(names(2), ['e8']));
check('Jedes angebotene Ziel in Runde 2 und 3 ist matt', () => {
  for (const i of [1, 2]) {
    const s = playCard(i).at(-1)!;
    for (const a of targets(i, s)) assert.equal(play(s, a)?.result?.reason, 'mate');
  }
});
check('Farben der Zeichnung stimmen mit den Tokens in app.css überein', () => {
  const css = readFileSync(new URL('../src/app.css', import.meta.url), 'utf8');
  for (const [name, hex] of Object.entries(ART)) assert.match(css, new RegExp('--art-' + name + ': ' + hex + ';'), name);
});
check('Dunkle Zeichnung stimmt mit den dunklen Tokens überein', () => {
  const css = readFileSync(new URL('../src/app.css', import.meta.url), 'utf8');
  const dark = css.slice(css.indexOf("\nhtml[data-scheme='dark'] {"));
  paintArt(true);
  try {
    for (const name of ['paper', 'ink', 'light', 'text'] as const) assert.match(dark.slice(0, dark.indexOf('}')), new RegExp('--art-' + name + ': ' + ART[name] + ';'), name);
  } finally { paintArt(false); }
  assert.equal(ART.paper, '#dde6e4');
});
console.log(count + ' Tests bestanden');
