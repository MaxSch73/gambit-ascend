// Glicko-2: Referenzbeispiel aus Glickmans Papier, Startwerte, vorläufig, Übernahme der alten Bot-Wertung.
import assert from 'node:assert/strict';
import { PROVISIONAL_RD, START_VOL, startRd, isProvisional, update, fromLegacy, newPlayer, rateGame } from '../src/core/glicko.ts';
import { BOT_RD, sanitizeBotRating, rateVsBot } from '../src/lib/botRating.ts';

const near = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

{
  const p = { rating: 1500, rd: 200, vol: 0.06, games: 5 };
  const r = update(p, [
    { rating: 1400, rd: 30, score: 1 },
    { rating: 1550, rd: 100, score: 0 },
    { rating: 1700, rd: 300, score: 0 },
  ]);
  near(r.rating, 1464.06, 0.01);
  near(r.rd, 151.52, 0.01);
  near(r.vol, 0.05999, 0.00001);
  assert.equal(r.games, 8);
  console.log('ok Referenzbeispiel Glickman');
}

{
  assert.equal(START_VOL, 0.06);
  assert.equal(startRd(0), 350);
  assert.equal(startRd(20), 100);
  assert.equal(startRd(99), 100);
  assert.equal(startRd(10), 225);
  assert.equal(isProvisional(fromLegacy({ rating: 1300, games: 20 })), false); // Bestandsspieler mit vielen Partien sind nicht vorläufig
  assert.equal(PROVISIONAL_RD, 110);
  assert.equal(isProvisional({ rating: 1200, rd: 111, vol: 0.06, games: 0 }), true);
  assert.equal(isProvisional({ rating: 1200, rd: 110, vol: 0.06, games: 0 }), false);
  assert.deepEqual(fromLegacy({ rating: 1337, games: 10 }), { rating: 1337, rd: 225, vol: 0.06, games: 10 });
  console.log('ok Startwerte und vorläufig');
}

{
  // alter Wert {rating, games} wird übernommen, Müll wird zum Neustart
  assert.deepEqual(sanitizeBotRating({ rating: 1337, games: 25 }), { rating: 1337, rd: 100, vol: 0.06, games: 25 });
  assert.deepEqual(sanitizeBotRating({ rating: 1400, rd: 90, vol: 0.06, games: 40 }), { rating: 1400, rd: 90, vol: 0.06, games: 40 });
  assert.deepEqual(sanitizeBotRating({ rating: 'x' }), { rating: 1200, rd: 350, vol: 0.06, games: 0 });
  assert.deepEqual(sanitizeBotRating(null), { rating: 1200, rd: 350, vol: 0.06, games: 0 });
  // Sieg gegen Stärkeren bringt mehr als gegen Schwächeren; RD sinkt
  const p = sanitizeBotRating(null);
  const hi = rateVsBot(p, 1700, 1), lo = rateVsBot(p, 800, 1);
  assert.ok(hi.rating > lo.rating && hi.rd < p.rd && hi.games === 1);
  assert.ok(BOT_RD < 50);
  console.log('ok Bot-Wertung');
}

{
  // gewertete Partie: beide Seiten rechnen mit den Werten vor der Partie, Gewinner steigt, Verlierer fällt, beide werden sicherer
  const w = newPlayer(), b = newPlayer();
  const r = rateGame(w, b, 'w');
  near(r.w.rating + r.b.rating, 2400, 1e-6); // symmetrisch
  assert.ok(r.w.rating > 1200 && r.b.rating < 1200);
  assert.ok(r.w.rd < w.rd && r.b.rd < b.rd && r.w.games === 1 && r.b.games === 1);
  near(rateGame(w, b, 'd').w.rating, 1200, 1e-6);
  const strong = { rating: 1600, rd: 60, vol: 0.06, games: 50 };
  assert.ok(rateGame(strong, b, 'w').w.rating - 1600 < rateGame(b, strong, 'w').w.rating - 1200);
  console.log('ok gewertete Partie', r.w.rating, r.w.rd);
}
