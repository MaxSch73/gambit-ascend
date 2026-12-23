// Zuschauer: Stand senden und fremden Stand vollständig über play() prüfen (src/lib/watch.ts).
import assert from 'node:assert/strict';
import { newGame, play, type Action, type Loadout } from '../src/core/chess.ts';
import { liveView, makeWatchPayload, mergeView, readWatchPayload, STALE_MS } from '../src/lib/watch.ts';

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok', name); };
const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
const lo: Loadout = { evo: 'n', hero: 'b', champ: 'q' };

function game(acts: Action[]) {
  let s = newGame(lo, lo);
  for (const a of acts) s = play(s, a)!;
  return { s, actions: acts, names: { w: 'Ada', b: 'Bo' }, tc: '5+0' as const, format: 'mirror' as const };
}

test('Stand hin und zurück: gleiche Stellung, Namen, Uhr', () => {
  const g = game([mv('e2e4'), mv('e7e5')]);
  const v = readWatchPayload(JSON.parse(JSON.stringify(makeWatchPayload(g, { ms: { w: 1000, b: 2000 }, active: 'w', running: true }))))!;
  assert.ok(v);
  assert.equal(v.state.ply, 2);
  assert.deepEqual(v.state.board, g.s.board);
  assert.deepEqual(v.names, { w: 'Ada', b: 'Bo' });
  assert.deepEqual(v.clock, { ms: { w: 1000, b: 2000 }, active: 'w', running: true });
});

test('Fremde Stände: ein ungültiger Zug verwirft alles, Zusatzfelder fallen weg, Uhr wird geprüft', () => {
  const p = makeWatchPayload(game([mv('e2e4')]), null) as any;
  assert.equal(readWatchPayload({ ...p, actions: [mv('e2e4'), mv('e2e4')] }), null, 'zweimal derselbe Zug');
  assert.equal(readWatchPayload({ ...p, v: 99 }), null);
  assert.equal(readWatchPayload({ ...p, tc: 'x' }), null);
  assert.equal(readWatchPayload({ ...p, actions: Array(3000).fill(mv('e2e4')) }), null);
  assert.equal(readWatchPayload(null), null);
  const v = readWatchPayload({ ...p, actions: [{ ...mv('e2e4'), evil: 1 }], clock: { ms: { w: 'x', b: 1 }, active: 'w', running: true } })!;
  assert.deepEqual(v.actions, [mv('e2e4')]);
  assert.equal(v.clock, null);
  const bad = readWatchPayload({ ...p, lo: { w: { evo: 'k', hero: 'k', champ: 'p' }, b: lo } })!;
  assert.deepEqual(bad.state.loadout.w, { evo: null, hero: null, champ: null }, 'ungültige Karten werden bereinigt');
  assert.equal(readWatchPayload({ ...p, names: { w: '<b>x</b>'.repeat(20), b: 5 } })!.names.b, '');
});

test('Ohne Lebenszeichen gilt die Ansicht als unterbrochen und die Uhr steht', () => {
  const clock = { ms: { w: 60_000, b: 50_000 }, active: 'w' as const, running: true };
  const v = readWatchPayload(makeWatchPayload(game([mv('e2e4'), mv('e7e5')]), clock))!;
  const at = 1_000_000;
  assert.deepEqual(liveView(v, at, at + 4000), { stale: false, clock: { ...clock, ms: { w: 56_000, b: 50_000 } } });
  const lost = liveView(v, at, at + STALE_MS + 60_000);
  assert.deepEqual(lost, { stale: true, clock: { ms: { w: 60_000 - STALE_MS, b: 50_000 }, active: 'w', running: false } });
  // Der Gastgeber meldet sich wieder: neuer Stand, die Uhr läuft weiter
  assert.equal(liveView(v, at + 70_000, at + 71_000).clock!.running, true);
});

test('Nach der Partie fehlt nichts, wenn der Gastgeber geht', () => {
  const g = game([mv('f2f3'), mv('e7e5'), mv('g2g4'), mv('d8h4')]);
  const v = readWatchPayload(makeWatchPayload(g, null))!;
  assert.ok(v.state.result);
  assert.deepEqual(liveView(v, 0, STALE_MS * 10), { stale: false, clock: null });
});

test('Wiederholter Stand ändert nur die Uhr', () => {
  const g = game([mv('e2e4')]);
  const read = (ms: number, acts = g) => readWatchPayload(makeWatchPayload(acts, { ms: { w: ms, b: ms }, active: 'b', running: true }))!;
  const first = read(1000), again = read(900);
  const kept = mergeView(first, again);
  assert.equal(kept.state, first.state);
  assert.equal(kept.actions, first.actions);
  assert.equal(kept.clock!.ms.w, 900);
  const next = read(800, game([mv('e2e4'), mv('e7e5')]));
  assert.equal(mergeView(first, next), next);
});

console.log(`\n${count} Tests ok`);
