// Gesicherte Partie an der Partie-Sitzung (src/lib/match.ts): sichern, neu aufbauen, kaputte Daten. node --no-warnings tests/match.test.ts
import assert from 'node:assert/strict';
import { newGame, type Action, type Loadout } from '../src/core/chess.ts';
import { clockRemaining } from '../src/lib/clock.ts';
import { NO_LOG } from '../src/lib/rankedLog.ts';
import { createMatch, type MatchPort } from '../src/lib/match.ts';

const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
const W: Loadout = { evo: 'p', hero: 'n', champ: 'q' };
const B: Loadout = { evo: 'b', hero: 'r', champ: 'k' };

function session() {
  const v = {
    game: null, clock: null, clockNow: 0, drawOffer: 'none', disconnectedAt: null, peerGone: false, handedOver: false, isHost: false,
    reactions: {}, reactionTimers: {}, hideResult: false, flipped: false, screen: 'home',
  } as unknown as MatchPort;
  const match = createMatch({
    view: v, send: { act() {}, flag() {} }, canSend: () => false, cancelBot() {},
    ranked: { log: () => NO_LOG, rankedOn: () => false },
  });
  return { v, match };
}
/** Bot-Partie wie startBotGame (play.svelte.ts): Mensch Schwarz gegen Pip, 5+0. */
function botGame(t0: number) {
  const a = session();
  a.match.reset('5+0', t0);
  a.v.game = { s: newGame(W, B), names: { w: 'Pip', b: 'Anna' }, me: 'b', actions: [], format: 'mirror', tc: '5+0', bot: { level: 1, id: 'pip' } };
  return a;
}
const roundtrip = (x: unknown) => JSON.parse(JSON.stringify(x));

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

test('Bot-Partie sichern und neu aufbauen: gleiche Stellung, Karten, Restzeit, Uhr stand', () => {
  const t0 = 1_000_000;
  const a = botGame(t0);
  a.match.own(mv('e2e4'), t0 + 1_000);   // Bot (Weiß) zieht, Uhr startet
  a.match.own(mv('e7e5'), t0 + 21_000);  // Schwarz denkt 20 s
  a.match.own(mv('g1f3'), t0 + 26_000);  // Weiß denkt 5 s
  const saved = roundtrip(a.match.save(t0 + 36_000)); // Schwarz denkt 10 s, dann wird die App zugemacht
  assert.ok(saved);

  const later = t0 + 3_600_000;
  const b = session();
  assert.equal(b.match.resume(saved, later), true);
  const g = b.v.game!;
  assert.deepEqual(g.s, a.v.game!.s);
  assert.deepEqual(g.actions, a.v.game!.actions);
  assert.deepEqual(g.s.loadout, { w: W, b: B });
  assert.equal(g.me, 'b');
  assert.equal(g.bot?.id, 'pip');
  assert.deepEqual(g.names, { w: 'Pip', b: 'Anna' });
  assert.equal(g.format, 'mirror');
  assert.equal(g.tc, '5+0');
  assert.equal(b.v.screen, 'game');
  assert.equal(b.v.flipped, true);
  // Restzeit wie beim Zumachen, und die Uhr lief in der Stunde dazwischen nicht
  assert.equal(clockRemaining(b.v.clock!, 'b', later), 300_000 - 20_000 - 10_000);
  assert.equal(clockRemaining(b.v.clock!, 'w', later), 300_000 - 5_000);
  // ab dem Fortsetzen läuft sie für die Seite am Zug weiter
  assert.equal(clockRemaining(b.v.clock!, 'b', later + 2_000), 300_000 - 32_000);
});

test('Lokale Partie ohne Uhr (Chess960) und Kampagnen-Partie bleiben erhalten', () => {
  const a = session();
  a.match.reset('none', 0);
  a.v.game = { s: newGame(W, B, 518), names: null, me: null, actions: [], format: 'free', tc: 'none' };
  a.match.own(mv('e2e4'));
  const b = session();
  assert.equal(b.match.resume(roundtrip(a.match.save()), 5), true);
  assert.deepEqual(b.v.game!.s, a.v.game!.s);
  assert.equal(b.v.game!.me, null);
  assert.equal(b.v.game!.names, null);
  assert.equal(b.v.flipped, false);

  const c = botGame(0);
  c.v.game = { ...c.v.game!, campaign: 2 };
  const d = session();
  assert.equal(d.match.resume(roundtrip(c.match.save(0)), 0), true);
  assert.equal(d.v.game!.campaign, 2);
});

test('Kaputte oder fremde Daten ergeben keine gesicherte Partie', () => {
  const a = botGame(0);
  a.match.own(mv('e2e4'), 10);
  const good = roundtrip(a.match.save(20));
  const bad: unknown[] = [
    null, 42, 'x', [], {}, { ...good, v: 2 }, { ...good, r: 'kaputt!' }, { ...good, format: 'blitz' }, { ...good, tc: '1+0' },
    { ...good, me: 'x' }, { ...good, bot: { id: 'gibtsnicht' } }, { ...good, campaign: 999 }, { ...good, ms: { w: -1, b: 5 } },
    { ...good, ms: undefined }, { ...good, names: ['a'] }, { ...good, me: null }, { ...good, bot: undefined, campaign: 0 },
  ];
  for (const raw of bad) {
    const b = session();
    assert.equal(b.match.resume(raw, 0), false, JSON.stringify(raw));
    assert.equal(b.v.game, null);
  }
  // regelwidriger Zug im Replay: über play() abgewiesen
  const c = botGame(0);
  c.match.own(mv('e2e4'), 10);
  const forged = { ...c.v.game!, actions: [mv('e2e5')] };
  c.v.game = forged;
  assert.equal(session().match.resume(roundtrip(c.match.save(20)), 0), false);
});

test('Beendete, Online- und leere Partie wird nicht gesichert', () => {
  const a = botGame(0);
  a.match.own({ t: 'resign', c: 'b' }, 10);
  assert.equal(a.match.save(20), null);
  const o = botGame(0);
  o.v.game = { ...o.v.game!, id: 'x', key: 'y', start: { w: { name: 'a', loadout: W }, b: { name: 'b', loadout: B }, hostColor: 'w' } };
  assert.equal(o.match.save(0), null);
  assert.equal(session().match.save(0), null);
});

console.log(`\n${count} Tests ok`);
