// Partie-Sitzung (src/lib/match.ts): Start, Gesicherte Partie, Puls-Zähler und atomare Abrechnung. node --no-warnings tests/match.test.ts
import assert from 'node:assert/strict';
import { legalActions, newGame, play, type Action, type Color, type Loadout } from '../src/core/chess.ts';
import type { AchState } from '../src/lib/achievements.ts';
import type { Glicko } from '../src/core/glicko.ts';
import { sanitizeBotRating } from '../src/lib/botRating.ts';
import { CHAPTERS, offerSaveProgress } from '../src/lib/campaign.ts';
import { clockRemaining, LAG_CREDIT_MAX_MS, P2P_CLOCK_TOLERANCE_MS } from '../src/lib/clock.ts';
import { createMatch, parseSavedGame, readStoredGame, type MatchPersist, type MatchPort, type SavedGame } from '../src/lib/match.ts';
import { mergeResults } from '../src/lib/protocol.ts';
import { NO_LOG } from '../src/lib/rankedLog.ts';
import { encodeReplay } from '../src/lib/replay.ts';

const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
const W: Loadout = { evo: 'p', hero: 'n', champ: 'q' };
const B: Loadout = { evo: 'b', hero: 'r', champ: 'k' };

function makeStore() {
  const s = {
    saved: null as SavedGame | null,
    saveCalls: 0,
    gamesStarted: 0,
    campaignDone: 0,
    botRating: sanitizeBotRating(null) as Glicko,
    ach: { earned: {}, used: [] } as AchState,
    botEnds: [] as { botId: string; botColor: Color; botWon: boolean | null }[],
  };
  const persist: MatchPersist = {
    writeSaved(saved) { s.saved = saved; s.saveCalls++; },
    recordGameStarted() { return s.gamesStarted++; },
    gamesStarted() { return s.gamesStarted; },
    recordCampaignWin(ch) { const before = s.campaignDone; s.campaignDone = Math.max(before, Math.min(ch + 1, CHAPTERS.length)); return before; },
    readBotRating() { return s.botRating; },
    writeBotRating(r) { s.botRating = r; },
    readAch() { return s.ach; },
    writeAch(next) { s.ach = next; },
    progressInput() { return { basicsDone: false, campaignDone: s.campaignDone >= CHAPTERS.length, dailyStreak: 0, rushBest: 0 }; },
    onBotEnd(botId, botColor, botWon) { s.botEnds.push({ botId, botColor, botWon }); },
  };
  return { s, persist };
}

function session(persist?: MatchPersist) {
  const v = {
    game: null, clock: null, clockNow: 0, drawOffer: 'none', disconnectedAt: null, peerGone: false, handedOver: false, isHost: false,
    reactions: {}, reactionTimers: {}, hideResult: false, flipped: false, screen: 'home',
  } as unknown as MatchPort;
  const match = createMatch({
    view: v, send: { act() {}, flag() {} }, canSend: () => false, cancelBot() {},
    ranked: { log: () => NO_LOG, rankedOn: () => false },
    persist,
  });
  return { v, match };
}

/** Bot-Partie über die echte Partie-Sitzung: Mensch Schwarz gegen Pip, 5+0. */
function botGame(t0: number, persist?: MatchPersist) {
  const a = session(persist);
  a.match.startBot(W, B, 'b', 'pip', 'Anna', 'mirror', '5+0', undefined, undefined, t0);
  return a;
}
/** Gegner meldet nach dem Wiederverbinden den Sieg durch Abbruch; diese Seite hat selbst kaum eine Trennung gemessen. */
function claimAfter(beats: number[]) {
  const a = session();
  const t0 = 1_000_000;
  a.match.startLocal(W, B, 'mirror', 'none', undefined, t0);
  for (const b of beats) a.match.tick(t0 + b);
  a.match.peerEnd({ winner: 'w', reason: 'disconnect' }, 100, false, t0 + beats.at(-1)! + 100);
  return a.v.game!.s.result;
}
const roundtrip = (x: unknown) => JSON.parse(JSON.stringify(x));

/** Online-Partie 3+0, wir Weiß: je Zug denkt Schwarz `think` ms, sein Zug ist samt Hin- und Rückweg `rtt` ms später hier. */
function lagged(measured: number, rtt: number, moves: number, think: number, report: (left: number) => number = (left) => left) {
  const v = {
    game: null, clock: null, clockNow: 0, drawOffer: 'none', disconnectedAt: null, peerGone: false, handedOver: false, isHost: false,
    reactions: {}, reactionTimers: {}, hideResult: false, flipped: false, screen: 'home',
  } as unknown as MatchPort;
  const match = createMatch({
    view: v, send: { act() {}, flag() {} }, canSend: () => false, cancelBot() {}, latency: () => measured,
    ranked: { log: () => NO_LOG, rankedOn: () => false },
  });
  let t = 1_000_000, left = 180_000;
  const start = { w: { name: 'A', loadout: W }, b: { name: 'B', loadout: B }, hostColor: 'b' as const };
  match.start(start, newGame(W, B), [], 'id', 'key', 'free', '3+0', t);
  /** Irgendein Zug, der die Partie nicht beendet. */
  const next = () => {
    const s = v.game!.s;
    const all = legalActions(s).filter((a) => a.t !== 'resign');
    for (let i = 0; i < all.length; i++) {
      const a = all[(s.ply * 7 + 3 + i) % all.length];
      const n = play(s, a);
      if (n && !n.result) return { a, n };
    }
    throw new Error('kein Zug');
  };
  for (let i = 0; i < moves; i++) {
    t += 100;
    match.own(next().a, t);
    t += think + rtt;
    left -= think;
    match.tick(t - 1);
    const { a, n } = next();
    match.remote(a, n, report(left), t);
    assert.equal(v.game!.s.result, null, 'Zug ' + i);
  }
  return { v, match, next, t };
}

let count = 0;

const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

test('Bot-Partie sichern und neu aufbauen: gleiche Stellung, Karten, Restzeit, Uhr stand', () => {
  const t0 = 1_000_000;
  const store = makeStore();
  const a = botGame(t0, store.persist);
  a.match.own(mv('e2e4'), t0 + 1_000);   // Bot (Weiß) zieht, Uhr startet
  a.match.own(mv('e7e5'), t0 + 21_000);  // Schwarz denkt 20 s
  a.match.own(mv('g1f3'), t0 + 26_000);  // Weiß denkt 5 s
  assert.ok(store.s.saved, 'wird nach jedem Zug automatisch gesichert');
  const saved = roundtrip(a.match.save(t0 + 36_000)); // Schwarz denkt 10 s, dann wird die App zugemacht
  assert.ok(saved);

  const later = t0 + 3_600_000;
  const b = session(store.persist);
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
  a.match.startLocal(W, B, 'free', 'none', 518, 0);
  a.match.own(mv('e2e4'));
  const b = session();
  assert.equal(b.match.resume(roundtrip(a.match.save()), 5), true);
  assert.deepEqual(b.v.game!.s, a.v.game!.s);
  assert.equal(b.v.game!.me, null);
  assert.equal(b.v.game!.names, null);
  assert.equal(b.v.flipped, false);

  const c = session();
  c.match.startBot(W, B, 'w', 'pip', 'Anna', 'free', 'none', undefined, 2, 0);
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

test('Gesicherter Text, der kein JSON ist, gilt als beschädigt; ohne Eintrag gibt es keine Gesicherte Partie', () => {
  for (const text of ['{"v":1,"r":"abgeschn', '', 'null']) assert.equal(readStoredGame(text), 'invalid', JSON.stringify(text));
  assert.equal(readStoredGame(null), null);
  const a = session();
  a.match.startLocal(W, B, 'free', 'none', undefined, 0);
  const read = readStoredGame(JSON.stringify(a.match.save(0)));
  assert.ok(read && typeof read !== 'string');
});

test('Vor dem ersten Zug steht die Uhr auch nach dem Fortsetzen', () => {
  const a = session();
  a.match.startLocal(W, B, 'mirror', '5+0', undefined, 0);
  const b = session();
  assert.equal(b.match.resume(roundtrip(a.match.save(10)), 1_000), true);
  assert.equal(clockRemaining(b.v.clock!, 'w', 61_000), 300_000);
});

test('Gesicherte Partie mit beendeter Stellung wird nicht fortgesetzt', () => {
  const saved = (moves: string[]) => ({
    v: 1, r: encodeReplay({ w: W, b: B, actions: moves.map(mv) }), names: null, me: null, format: 'free', tc: 'none',
  });
  const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  assert.ok(parseSavedGame(saved(mate.slice(0, -1))), 'vor dem Matt fortsetzbar');
  assert.equal(parseSavedGame(saved(mate)), null);
  const a = session();
  assert.equal(a.match.resume(saved(mate), 0), false);
  assert.equal(a.v.game, null);
});

test('Ein Zug verwirft das offene Remis-Angebot', () => {
  const a = session();
  a.match.startLocal(W, B, 'mirror', 'none', undefined, 0);
  a.match.own(mv('e2e4'), 10);
  a.v.drawOffer = 'incoming';
  a.match.own(mv('e7e5'), 20);
  assert.equal(a.v.drawOffer, 'none');
});

test('Beendete, Online- und leere Partie wird nicht gesichert', () => {
  const store = makeStore();
  const a = botGame(0, store.persist);
  assert.ok(store.s.saved);
  a.match.own({ t: 'resign', c: 'b' }, 10);
  assert.equal(a.match.save(20), null);
  assert.equal(store.s.saved, null, 'Partieende löscht die Gesicherte Partie');

  const o = session();
  o.match.start({ w: { name: 'a', loadout: W }, b: { name: 'b', loadout: B }, hostColor: 'w' }, a.v.game!.s, [], 'x', 'y');
  assert.equal(o.match.save(0), null);
  assert.equal(session().match.save(0), null);
});

test('Atomare Abrechnung: Sieg im letzten Kampagnen-Kapitel löst Kampagne, Bot-Wertung, Erfolge (inkl. campaign) und Löschen aus', () => {
  const store = makeStore();
  const lastChapter = CHAPTERS.length - 1;
  store.s.campaignDone = lastChapter;
  store.s.gamesStarted = 1; // nicht die erste Partie, die zählt zur Bot-Wertung
  const a = session(store.persist);
  a.match.startBot(W, B, 'w', 'pip', 'Anna', 'free', 'none', undefined, lastChapter, 1000);
  assert.ok(store.s.saved);

  // Schäfermatt durch Weiß (Mensch gewinnt letztes Kampagnen-Kapitel)
  for (const m of ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']) a.match.own(mv(m), 2000);

  const g = a.v.game!;
  assert.equal(g.s.result?.winner, 'w');
  assert.equal(store.s.campaignDone, CHAPTERS.length, 'Kampagne wurde vor der Erfolgsprüfung aktualisiert');
  assert.ok(g.ach?.includes('firstWin'), 'Erfolg firstWin vergeben');
  assert.ok(g.ach?.includes('campaign'), 'Erfolg campaign sofort im Ergebnisdialog vergeben (kein Reihenfolge-Bug)');
  assert.ok(g.bot?.delta !== undefined && g.bot.delta > 0, 'Bot-Wertung gestiegen');
  assert.equal(store.s.botRating.games, 1);
  assert.deepEqual(store.s.botEnds, [{ botId: 'pip', botColor: 'b', botWon: false }]);
  assert.equal(store.s.saved, null, 'Gesicherte Partie nach Partieende gelöscht');
});

test('Die erste Partie des Geräts ändert die Bot-Wertung nicht, die zweite schon', () => {
  const store = makeStore();
  const a = session(store.persist);
  const before = store.s.botRating;
  const resign = () => { a.match.startBot(W, B, 'w', 'pip', 'Anna', 'free', 'none'); a.match.own({ t: 'resign', c: 'w' }); };
  resign();
  assert.deepEqual(store.s.botRating, before);
  assert.equal(store.s.botEnds.length, 1, 'Bot-Spruch auch nach der ersten Partie');
  resign();
  assert.ok(store.s.botRating.rating < before.rating);
  assert.equal(store.s.botRating.games, 1);
});

test('Jede Bot-Partie zählt genau einmal: nachgereichte Ereignisse und Neuladen nach dem Ende verbuchen sie nicht erneut', () => {
  const store = makeStore();
  store.s.gamesStarted = 2; // die erste Partie des Geräts zählt nie
  const a = botGame(1_000_000, store.persist);
  a.match.own(mv('e2e4'), 1_000_000);
  // Zeitablauf: steht nicht in den Zügen, eine liegengebliebene Sicherung wäre also wieder spielbar
  a.match.tick(1_400_000);
  assert.equal(a.v.game!.s.result?.reason, 'timeout');
  const booked = { ...store.s.botRating };
  assert.equal(booked.games, 1);

  // Neu laden, mit und ohne letztes Sichern beim Schließen der Seite: nichts mehr fortzusetzen
  const reload = () => session(store.persist).match.resume(store.s.saved, 1_500_000);
  assert.equal(reload(), false);
  a.match.persist(1_400_001);
  assert.equal(reload(), false);

  // Später eintreffende Ereignisse derselben Partie; das Nachholen (catchup) rechnet ein Ende ohne Zug neu ab
  a.match.own({ t: 'resign', c: 'b' }, 1_400_002);
  a.match.finish({ winner: 'b', reason: 'resign' }, 1_400_003);
  a.match.catchup([{ t: 'resign', c: 'b' }], 1_400_004);
  assert.deepEqual(store.s.botRating, booked);
  assert.equal(store.s.botEnds.length, 1);
});

test('Kampagnen-Partie merkt sich den Kapitelstand vor der Partie: „Fortschritt sichern“ nur beim ersten Sieg in Kapitel 1', () => {
  const chapter1 = (done: number, moves: (a: ReturnType<typeof session>) => void) => {
    const store = makeStore();
    store.s.campaignDone = done;
    const a = session(store.persist);
    a.match.startBot(W, B, 'w', 'pip', 'Anna', 'free', 'none', undefined, 0, 1000);
    moves(a);
    const g = a.v.game!;
    return { g, store, offer: offerSaveProgress(g.campaign, g.s.result?.winner === g.me, g.campaignBefore) };
  };
  const mate = (a: ReturnType<typeof session>) => { for (const m of ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']) a.match.own(mv(m), 2000); };

  const first = chapter1(0, mate);
  assert.equal(first.g.campaignBefore, 0);
  assert.equal(first.store.s.campaignDone, 1);
  assert.equal(first.offer, true, 'erster Sieg in Kapitel 1');

  const again = chapter1(1, mate);
  assert.equal(again.g.campaignBefore, 1);
  assert.equal(again.offer, false, 'Wiederholung nach bereits gewonnenem Kapitel 1');

  const lost = chapter1(0, (a) => a.match.own({ t: 'resign', c: 'w' }, 2000));
  assert.equal(lost.store.s.campaignDone, 0);
  assert.equal(lost.offer, false, 'Niederlage');
});

test('Puls-Zähler zählt nur echte gestartete Partien, nicht Fortsetzen einer Gesicherten Partie oder Replay', () => {
  const store = makeStore();
  const a = session(store.persist);

  // Partie 1: Puls an, zweimaliges Fortsetzen verbraucht Partie 2 nicht
  a.match.startLocal(W, B, 'free', 'none', undefined, 0);
  assert.equal(a.v.game!.pulse, true);
  assert.equal(store.s.gamesStarted, 1);
  const snap = roundtrip(a.match.save(10));
  a.match.resume(snap, 20);
  a.match.resume(snap, 30);
  assert.equal(a.v.game!.pulse, true);
  assert.equal(store.s.gamesStarted, 1, 'Fortsetzen zählt nicht als neue Partie');

  // Replay zählt nicht und hat keinen Puls
  a.match.openReplay({ w: W, b: B, names: { w: 'A', b: 'B' }, actions: [], states: [a.v.game!.s] }, 40);
  assert.equal(a.v.game!.pulse, false);
  assert.equal(a.v.screen, 'replay');
  assert.equal(store.s.gamesStarted, 1);
  assert.equal(a.v.game!.rulesHash, undefined);
  a.match.openReplay({ w: W, b: B, names: { w: 'A', b: 'B' }, actions: [], states: [a.v.game!.s], h: 'alt', outdated: true }, 41);
  assert.equal(a.v.game!.rulesHash, 'alt', 'zum Weiterteilen gemerkt');

  // Partie 2: Puls an; Partie 3: Puls aus
  a.match.startLocal(W, B, 'free', 'none', undefined, 50);
  assert.equal(a.v.game!.pulse, true);
  a.match.startLocal(W, B, 'free', 'none', undefined, 60);
  assert.equal(a.v.game!.pulse, false);
  assert.equal(store.s.gamesStarted, 3);
});

test('Abbruch: eine eingefrorene Seite zählt ihren Schlaf und übernimmt den Sieg des Gegners', () => {
  assert.deepEqual(claimAfter([1_000, 71_000]), { winner: 'w', reason: 'disconnect' });
});

test('Abbruch: gedrosselte Takte im Hintergrund (bis 1/min) zählen nicht als Schlaf', () => {
  assert.equal(claimAfter([1_000, 2_000, 62_000, 123_000]), null);
});

test('Laufzeit: 60 Züge mit 250 ms Hin- und Rückweg, der ehrliche Gegner in Zeitnot fällt nicht', () => {
  const think = 2_975;
  const { v, match, next, t } = lagged(250, 250, 60, think);
  const left = 180_000 - 60 * think;
  assert.equal(clockRemaining(v.clock!, 'b', t), left);
  // Auch der Zeitablauf rechnet so: Restzeit, Laufzeit und Frist müssen um sein
  match.own(next().a, t);
  const end = t + left + 250 + P2P_CLOCK_TOLERANCE_MS;
  match.tick(end - 1);
  assert.equal(v.game!.s.result, null);
  match.tick(end);
  assert.deepEqual(v.game!.s.result, { winner: 'w', reason: 'timeout' });
});

test('Laufzeit: eine aufgeblähte Messung bringt je Zug höchstens die Obergrenze', () => {
  const { v, t } = lagged(60_000, 0, 10, 1_000, () => 999_999);
  assert.equal(clockRemaining(v.clock!, 'b', t), 180_000 - 10 * (1_000 - LAG_CREDIT_MAX_MS) + P2P_CLOCK_TOLERANCE_MS);
});

test('mergeResults: wer lange weg war, macht aus dem zugestandenen Abbruch-Sieg ein Remis', () => {
  const concedes = { winner: 'b', reason: 'disconnect' } as const;
  const draw = { winner: null, reason: 'disconnect' } as const;
  assert.deepEqual(mergeResults(null, concedes, false, 'b'), draw);
  assert.deepEqual(mergeResults(null, concedes, true, 'b'), draw);
  // Ohne diese Beobachtung, bei eigenem Ergebnis oder anderer Meldung bleibt alles wie zuvor
  assert.deepEqual(mergeResults(null, concedes, true), concedes);
  assert.equal(mergeResults(null, concedes, false), null);
  const mine = { winner: 'b', reason: 'disconnect' } as const;
  assert.equal(mergeResults(mine, concedes, true, 'b'), mine);
  assert.deepEqual(mergeResults(null, concedes, true, 'w'), concedes);
  const timeout = { winner: 'b', reason: 'timeout' } as const;
  assert.deepEqual(mergeResults(null, timeout, true, 'b'), timeout);
});

console.log(`\n${count} Tests ok`);
