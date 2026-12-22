// Tests für Modi, Schachuhr, Replay-Links/PGN und Emotes: node --no-warnings tests/features.test.ts
import assert from 'node:assert/strict';
import {
  createPosition,
  legalActions,
  newGame,
  play,
  type Action,
  type Color,
  type Kind,
  type Loadout,
} from '../src/core/chess.ts';
import {
  combineMirrorSeed,
  createDraft,
  draftBan,
  draftLoadouts,
  draftPick,
  draftProgress,
  isCardBanned,
  isDraftComplete,
  canDraftBan,
  canDraftPick,
  applyDraftMove,
  draftOptions,
  draftSeat,
  pairNames,
  seatColor,
  botDraftMove,
  rollMirrorLoadout,
  restartPlan,
  FORMATS,
  isGameFormat,
  type GameFormat,
  type DraftSlot,
} from '../src/lib/modes.ts';
import {
  ABANDON_TIMEOUT_MS,
  P2P_CLOCK_TOLERANCE_MS,
  TIME_CONTROLS,
  abandonRemaining,
  clockAdvanceMove,
  clockCheckFlag,
  clockRemaining,
  clockStop,
  createClock,
  formatClock,
  getTimeControl,
  isAbandoned,
  isTimeControlId,
  timeoutResult,
  timedAction,
  flagSide,
} from '../src/lib/clock.ts';
import {
  REPLAY_HASH_PREFIX,
  encodeReplay,
  readReplay,
  extractReplayToken,
  formatS27Pgn,
} from '../src/lib/replay.ts';
import {
  EMOTES,
  EMOTE_COOLDOWN_MS,
  canSendEmote,
  emoteLabel,
  isValidEmoteId,
} from '../src/lib/emotes.ts';

/** Wie `readReplay`, aber `null` statt des Grundes. */
const decodeReplay = (input: string) => { const r = readReplay(input); return typeof r === 'string' ? null : r; };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;

let count = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  count++;
  console.log('ok', name);
}

// ============================================================
// 1. modes.ts — Spiegel-Match & Offener Draft
// ============================================================

await test('modes: GameFormat & combineMirrorSeed kommutativ und kollisionsfrei', () => {
  const formats: GameFormat[] = ['mirror', 'draft', 'free'];
  assert.equal(formats.length, 3);

  const pairs: [string, string][] = [
    ['nonce-alpha', 'nonce-beta'],
    ['0123456789abcdef', 'fedcba9876543210'],
    ['same', 'same'],
    ['a|b', 'c'],
    ['a', 'b|c'],
  ];
  for (const [a, b] of pairs) {
    assert.equal(combineMirrorSeed(a, b), combineMirrorSeed(b, a));
  }
  // Längenpräfix verhindert Kollision zwischen ("a|b","c") und ("a","b|c")
  assert.notEqual(combineMirrorSeed('a|b', 'c'), combineMirrorSeed('a', 'b|c'));
});

await test('modes: Sitz und Namen (Gastgeber, Gast, Bot, lokal)', () => {
  assert.equal(seatColor('b', true), 'b');
  assert.equal(seatColor('b', false), 'w');
  const online = { mode: 'online' as const, hostColor: 'b' as Color, hostName: 'Anna', guestName: 'Ben' };
  assert.equal(draftSeat(online, true), 'b');
  assert.equal(draftSeat(online, false), 'w');
  assert.equal(draftSeat({ mode: 'bot', myColor: 'b' }, false), 'b');
  assert.equal(draftSeat({ mode: 'local' }, true), null);
  assert.deepEqual(pairNames(online.hostColor, online.hostName, online.guestName), { w: 'Ben', b: 'Anna' });
  assert.deepEqual(pairNames('w', 'Ich', 'Bot'), { w: 'Ich', b: 'Bot' });
});

await test('modes: rollMirrorLoadout deterministisch, valide und evo !== hero über 50+ Seeds', () => {
  const pieceSet = new Set<Kind>(['p', 'n', 'b', 'r']);
  const champSet = new Set(['k', 'q']);
  const seenCombos = new Set<string>();

  for (let i = 0; i < 60; i++) {
    const seed = `mirror-seed-${i}`;
    const lo1 = rollMirrorLoadout(seed);
    const lo2 = rollMirrorLoadout(seed);
    assert.deepEqual(lo1, lo2, 'gleicher Seed muss gleiches Loadout ergeben');
    assert.ok(lo1.evo !== null && pieceSet.has(lo1.evo), `gültige Evo erwartet: ${lo1.evo}`);
    assert.ok(lo1.hero !== null && pieceSet.has(lo1.hero), `gültiger Held erwartet: ${lo1.hero}`);
    assert.notEqual(lo1.evo, lo1.hero, 'Eine Karte pro Figur: evo !== hero');
    assert.ok(lo1.champ !== null && champSet.has(lo1.champ), `gültiger Champion erwartet: ${lo1.champ}`);
    seenCombos.add(`${lo1.evo}-${lo1.hero}-${lo1.champ}`);
  }
  assert.ok(seenCombos.size >= 15, `ausreichende Streuung erwartet, erhalten: ${seenCombos.size}`);

  // Kommutativ mit combineMirrorSeed
  const sHost = combineMirrorSeed('host-999', 'guest-111');
  const sGuest = combineMirrorSeed('guest-111', 'host-999');
  assert.deepEqual(rollMirrorLoadout(sHost), rollMirrorLoadout(sGuest));
});

await test('modes: Offener Draft — voller Ablauf (2 Bans + W1→B2→W2→B1) & Regeln', () => {
  const d0 = createDraft();
  assert.equal(isDraftComplete(d0), false);
  assert.deepEqual(draftProgress(d0), {
    phase: 'ban',
    actor: 'w',
    step: 0,
    total: 8,
    remainingForActor: 1,
  });

  // In Ban-Phase ist Pick unzulässig, ungültiger Slot/Kind-Mix unzulässig
  assert.equal(canDraftPick(d0, 'evo', 'n'), false);
  assert.equal(draftPick(d0, 'evo', 'n'), null);
  assert.equal(canDraftBan(d0, 'evo', 'k'), false);
  assert.equal(canDraftBan(d0, 'champ', 'p'), false);

  // Ban 1 (Weiß): Evolution Springer
  assert.equal(canDraftBan(d0, 'evo', 'n'), true);
  const d1 = draftBan(d0, 'evo', 'n');
  assert.ok(d1);
  // Unveränderlichkeit prüfen
  assert.equal(d0.bans.length, 0);
  assert.equal(d1.bans.length, 1);
  assert.equal(isCardBanned(d1, 'evo', 'n'), true);
  assert.equal(isCardBanned(d1, 'hero', 'n'), false);

  // Schwarz darf nicht dieselbe Karte erneut bannen
  assert.equal(canDraftBan(d1, 'evo', 'n'), false);
  assert.equal(draftBan(d1, 'evo', 'n'), null);

  // Ban 2 (Schwarz): Champion Kaiserin
  assert.deepEqual(draftProgress(d1), {
    phase: 'ban',
    actor: 'b',
    step: 1,
    total: 8,
    remainingForActor: 1,
  });
  const d2 = draftBan(d1, 'champ', 'q');
  assert.ok(d2);
  assert.equal(canDraftBan(d2, 'hero', 'p'), false);

  // Pick-Phase: W1 → B2 → W2 → B1
  // Step 2: W1 (1 Pick)
  assert.deepEqual(draftProgress(d2), {
    phase: 'pick',
    actor: 'w',
    step: 2,
    total: 8,
    remainingForActor: 1,
  });
  // Gebannte Karten bleiben gesperrt
  assert.equal(canDraftPick(d2, 'evo', 'n'), false);
  assert.equal(canDraftPick(d2, 'champ', 'q'), false);
  // Held Springer ist NICHT gebannt (nur Evo Springer war gebannt)
  assert.equal(canDraftPick(d2, 'hero', 'n'), true);
  const d3 = draftPick(d2, 'evo', 'b'); // Weiß: Evo Läufer
  assert.ok(d3);

  // Step 3: B2 (erste von 2 Wahlen)
  assert.deepEqual(draftProgress(d3), {
    phase: 'pick',
    actor: 'b',
    step: 3,
    total: 8,
    remainingForActor: 2,
  });
  // Nicht-exklusiv: Schwarz darf ebenfalls Evo Läufer wählen!
  assert.equal(canDraftPick(d3, 'evo', 'b'), true);
  const d4 = draftPick(d3, 'evo', 'b');
  assert.ok(d4);

  // Step 4: B2 (zweite von 2 Wahlen)
  assert.deepEqual(draftProgress(d4), {
    phase: 'pick',
    actor: 'b',
    step: 4,
    total: 8,
    remainingForActor: 1,
  });
  // Doppelter Slot für Schwarz verboten; evo !== hero verboten (Schwarz hat Evo Läufer)
  assert.equal(canDraftPick(d4, 'evo', 'r'), false);
  assert.equal(canDraftPick(d4, 'hero', 'b'), false);
  assert.equal(draftPick(d4, 'hero', 'b'), null);
  assert.equal(canDraftPick(d4, 'hero', 'p'), true);
  const d5 = draftPick(d4, 'hero', 'p');
  assert.ok(d5);

  // Step 5: W2 (erste von 2 Wahlen)
  assert.deepEqual(draftProgress(d5), {
    phase: 'pick',
    actor: 'w',
    step: 5,
    total: 8,
    remainingForActor: 2,
  });
  // Weiß hat Evo Läufer -> Held Läufer verboten
  assert.equal(canDraftPick(d5, 'hero', 'b'), false);
  const d6 = draftPick(d5, 'hero', 'r');
  assert.ok(d6);

  // Step 6: W2 (zweite von 2 Wahlen) — Weiß wählt explizit `null` (Leer lassen) für Champion!
  assert.deepEqual(draftProgress(d6), {
    phase: 'pick',
    actor: 'w',
    step: 6,
    total: 8,
    remainingForActor: 1,
  });
  assert.equal(canDraftPick(d6, 'champ', null), true);
  const d7 = draftPick(d6, 'champ', null);
  assert.ok(d7);

  // Step 7: B1 (letzte Wahl)
  assert.deepEqual(draftProgress(d7), {
    phase: 'pick',
    actor: 'b',
    step: 7,
    total: 8,
    remainingForActor: 1,
  });
  assert.equal(canDraftPick(d7, 'champ', 'q'), false); // gebannt
  assert.equal(canDraftPick(d7, 'champ', 'k'), true);
  const d8 = draftPick(d7, 'champ', 'k');
  assert.ok(d8);

  // Fertig!
  assert.equal(isDraftComplete(d8), true);
  assert.deepEqual(draftProgress(d8), {
    phase: 'done',
    actor: null,
    step: 8,
    total: 8,
    remainingForActor: 0,
  });
  assert.equal(draftPick(d8, 'evo', 'p'), null);
  assert.deepEqual(draftLoadouts(d8), {
    w: { evo: 'b', hero: 'r', champ: null },
    b: { evo: 'b', hero: 'p', champ: 'k' },
  });
});

await test('modes: Offener Draft — Doppel-Champion-Ban überspringt Champion-Slot sauber', () => {
  let d = createDraft();
  d = draftBan(d, 'champ', 'k')!;
  assert.ok(d);
  d = draftBan(d, 'champ', 'q')!;
  assert.ok(d);

  // Beide Champions automatisch auf null gesetzt und als gewählt markiert
  assert.equal(d.picked.w.champ, true);
  assert.equal(d.picked.b.champ, true);
  assert.equal(d.loadouts.w.champ, null);
  assert.equal(d.loadouts.b.champ, null);
  assert.equal(canDraftPick(d, 'champ', null), false);
  assert.equal(canDraftPick(d, 'champ', 'k'), false);

  // Gesamt nur 6 Schritte: 2 Bans + W1, B2, W1
  assert.deepEqual(draftProgress(d), {
    phase: 'pick',
    actor: 'w',
    step: 2,
    total: 6,
    remainingForActor: 1,
  });
  d = draftPick(d, 'evo', 'n')!;
  assert.deepEqual(draftProgress(d), {
    phase: 'pick',
    actor: 'b',
    step: 3,
    total: 6,
    remainingForActor: 2,
  });
  d = draftPick(d, 'hero', 'n')!;
  // Jetzt muss für Schwarz evo !== hero gelten (Held n gewählt -> Evo n gesperrt)
  assert.equal(canDraftPick(d, 'evo', 'n'), false);
  d = draftPick(d, 'evo', 'p')!;
  assert.deepEqual(draftProgress(d), {
    phase: 'pick',
    actor: 'w',
    step: 5,
    total: 6,
    remainingForActor: 1,
  });
  d = draftPick(d, 'hero', 'b')!;

  assert.equal(isDraftComplete(d), true);
  assert.deepEqual(draftProgress(d), {
    phase: 'done',
    actor: null,
    step: 6,
    total: 6,
    remainingForActor: 0,
  });
  assert.deepEqual(draftLoadouts(d), {
    w: { evo: 'n', hero: 'b', champ: null },
    b: { evo: 'p', hero: 'n', champ: null },
  });
});

// ============================================================
// 2. clock.ts — Schachuhr, Inkrement, P2P-Clamping & 60s-Abbruch
// ============================================================

await test('clock: Zeitkontrollen & Uhr startet erst nach Zug 1 (Ruhe auf Ply 0)', () => {
  assert.deepEqual(
    TIME_CONTROLS.map((t) => t.id),
    ['none', '2+1', '3+0', '3+2', '5+0', '5+3', '10+0', '10+5', '15+10', '30+0'],
  );
  assert.equal(isTimeControlId('2+1'), true);
  assert.equal(isTimeControlId('3+0'), true);
  assert.equal(isTimeControlId('30+0'), true);
  assert.equal(isTimeControlId('99+0'), false);
  assert.equal(getTimeControl('2+1').initialMs, 120_000);
  assert.equal(getTimeControl('2+1').incrementMs, 1_000);
  assert.equal(getTimeControl('10+5').initialMs, 600_000);
  assert.equal(getTimeControl('10+5').incrementMs, 5_000);
  assert.equal(getTimeControl('30+0').initialMs, 1_800_000);
  assert.equal(getTimeControl('30+0').incrementMs, 0);

  const cNone = createClock('none', 1_000);
  assert.equal(cNone.running, false);
  assert.equal(clockRemaining(cNone, 'w', 50_000), 0);
  assert.equal(clockCheckFlag(cNone, 50_000), null);

  // Vor Zug 1 (Ply 0) ruht die Uhr: Weiß verliert beim Kartenlesen keine Zeit und läuft nicht ab!
  const c5 = createClock('5+3', 1_000);
  assert.equal(c5.running, false);
  assert.equal(c5.stopped, false);
  assert.equal(c5.active, 'w');
  assert.equal(clockRemaining(c5, 'w', 1_000), 300_000);
  assert.equal(clockRemaining(c5, 'b', 1_000), 300_000);
  assert.equal(clockRemaining(c5, 'w', 65_000), 300_000);
  assert.equal(clockRemaining(c5, 'b', 65_000), 300_000);
  assert.equal(clockCheckFlag(c5, 999_000), null);

  // Aufgabe vor Zug 1: clockStop setzt stopped=true, danach startet kein verspäteter Zug die Uhr
  const stoppedEarly = clockStop(c5, 5_000);
  assert.equal(stoppedEarly.running, false);
  assert.equal(stoppedEarly.stopped, true);
  assert.deepEqual(clockAdvanceMove(stoppedEarly, 'w', 6_000), stoppedEarly);
});

await test('clock: Zug 1 startet Schwarz-Uhr ohne Abzug/Inkrement; ab Zug 2 normaler Zeitabzug & Inkrement', () => {
  let c = createClock('5+3', 1_000);
  // Weiß zieht nach 9 s Bedenkzeit auf Ply 0: volle 300_000 ms bleiben, KEIN +3000 ms Inkrement, Schwarz-Uhr startet!
  c = clockAdvanceMove(c, 'w', 10_000);
  assert.equal(c.running, true);
  assert.equal(c.stopped, false);
  assert.equal(c.active, 'b');
  assert.equal(c.flagged, null);
  assert.equal(c.ms.w, 300_000);
  assert.equal(c.ms.b, 300_000);

  // Falscher Spieler darf Uhr nicht verändern
  const same = clockAdvanceMove(c, 'w', 18_000);
  assert.deepEqual(same, c);

  // Schwarz zieht nach 12 s: 300_000 - 12_000 + 3_000 = 291_000
  c = clockAdvanceMove(c, 'b', 22_000);
  assert.equal(c.active, 'w');
  assert.equal(c.ms.b, 291_000);
  assert.equal(clockRemaining(c, 'w', 22_000), 300_000);

  // Weiß zieht (2. Zug) nach 5 s: 300_000 - 5_000 + 3_000 = 298_000
  c = clockAdvanceMove(c, 'w', 27_000);
  assert.equal(c.active, 'b');
  assert.equal(c.ms.w, 298_000);

  // Stop friert Restzeit ein und markiert stopped=true
  const stopped = clockStop(c, 30_000);
  assert.equal(stopped.running, false);
  assert.equal(stopped.stopped, true);
  assert.equal(stopped.ms.b, 288_000);
  assert.equal(clockRemaining(stopped, 'b', 99_000), 288_000);
  assert.equal(clockCheckFlag(stopped, 999_000), null);
});

await test('clock: Zeitüberschreitung wird VOR dem Inkrement erkannt', () => {
  // Zug 1 von Weiß und Schwarz abgeschlossen -> Weiß ist bei t=0 mit vollen 300_000 ms am Zug
  const c0 = clockAdvanceMove(clockAdvanceMove(createClock('5+3', 0), 'w', 0), 'b', 0);
  assert.equal(c0.running, true);
  assert.equal(c0.active, 'w');
  assert.equal(clockCheckFlag(c0, 299_999), null);
  assert.equal(clockCheckFlag(c0, 300_000), 'w');
  assert.equal(clockRemaining(c0, 'w', 350_000), 0);

  // Genau bei 0 ms fällt die Flagge — KEIN +3000 ms Inkrement!
  const flagged = clockAdvanceMove(c0, 'w', 300_000);
  assert.equal(flagged.flagged, 'w');
  assert.equal(flagged.running, false);
  assert.equal(flagged.stopped, true);
  assert.equal(flagged.ms.w, 0);
  assert.equal(clockCheckFlag(flagged, 301_000), 'w');

  // Auch ein Remote-Wert kann eine abgelaufene Uhr nicht retten
  const flaggedRemote = clockAdvanceMove(c0, 'w', 300_500, 10_000);
  assert.equal(flaggedRemote.flagged, 'w');
  assert.equal(flaggedRemote.ms.w, 0);

  // 1 ms vor Ablauf: noch rechtzeitig -> Inkrement wird gutgeschrieben
  const inTime = clockAdvanceMove(c0, 'w', 299_999);
  assert.equal(inTime.flagged, null);
  assert.equal(inTime.ms.w, 3_001);
  assert.equal(inTime.active, 'b');
});

await test('clock: P2P-Latenz-Toleranz (±4000 ms) fängt Netzverzögerung ab und verhindert Manipulation', () => {
  const c0 = clockAdvanceMove(clockAdvanceMove(createClock('5+3', 0), 'w', 0), 'b', 0);
  // Lokal nach 5 s: 300_000 - 5_000 + 3_000 = 298_000
  // Remote meldet 298_800 (800 ms Netzlatenz, innerhalb ±4000 ms) -> exakt übernommen
  const synced = clockAdvanceMove(c0, 'w', 5_000, 298_800);
  assert.equal(synced.ms.w, 298_800);

  // Remote versucht +50 s zu schummeln -> auf +4000 ms geklemmt
  const cheatHigh = clockAdvanceMove(c0, 'w', 5_000, 350_000);
  assert.equal(cheatHigh.ms.w, 298_000 + P2P_CLOCK_TOLERANCE_MS);

  // Remote meldet extrem niedrigen Wert -> auf -4000 ms geklemmt
  const cheatLow = clockAdvanceMove(c0, 'w', 5_000, 100_000);
  assert.equal(cheatLow.ms.w, 298_000 - P2P_CLOCK_TOLERANCE_MS);

  // NaN / Infinity wird sicher ignoriert
  assert.equal(clockAdvanceMove(c0, 'w', 5_000, Number.NaN).ms.w, 298_000);
  assert.equal(clockAdvanceMove(c0, 'w', 5_000, Number.POSITIVE_INFINITY).ms.w, 298_000);
});

await test('clock: die übernommene Restzeit liegt über die ganze Partie höchstens um die Toleranz über der eigenen Zählung', () => {
  let c = clockAdvanceMove(clockAdvanceMove(createClock('5+3', 0), 'w', 0), 'b', 0);
  // Weiß denkt je Zug 5 s und meldet jedes Mal 4 s mehr, als hier gerade gezählt wird
  for (let i = 0, t = 0; i < 10; i++, t += 6_000) {
    c = clockAdvanceMove(c, 'w', t + 5_000, c.ms.w - 2_000 + P2P_CLOCK_TOLERANCE_MS);
    c = clockAdvanceMove(c, 'b', t + 6_000);
  }
  assert.equal(c.ms.w, 300_000 - 10 * 2_000 + P2P_CLOCK_TOLERANCE_MS);
});

await test('clock: schwankende und gleichmäßig höhere Meldungen innerhalb der Toleranz werden übernommen', () => {
  let c = clockAdvanceMove(clockAdvanceMove(createClock('5+3', 0), 'w', 0), 'b', 0);
  let reported = 300_000; // Stand auf dem Gerät von Weiß
  // Laufzeit je Zug 100 bis 500 ms: hier wird mehr verbraucht gezählt, als Weiß wirklich gedacht hat
  for (const [i, lag] of [100, 500, 200, 300, 100, 400, 200, 500, 100, 300, 200, 100].entries()) {
    const t = i * 10_000;
    reported += 3_000 - 5_000;
    c = clockAdvanceMove(c, 'w', t + 5_000 + lag, reported);
    assert.equal(c.ms.w, reported, 'Zug ' + i);
    c = clockAdvanceMove(c, 'b', t + 10_000);
  }
  // Meldet Weiß danach weniger, zählt auch das, und eine einzelne Meldung hebt nie um mehr als die Toleranz
  const own = c.ms.w - 2_000;
  c = clockAdvanceMove(c, 'w', 125_000, own - 3_000);
  assert.equal(c.ms.w, own - 3_000);
  c = clockAdvanceMove(clockAdvanceMove(c, 'b', 130_000), 'w', 135_000, 999_999);
  assert.equal(c.ms.w, own - 3_000 - 2_000 + P2P_CLOCK_TOLERANCE_MS);
});

await test('clock: FIDE-Zeitüberschreitung gegen König allein oder mit einer Leichtfigur ergibt Remis (timeoutResult)', () => {
  // Weiß läuft die Zeit ab, aber Schwarz hat NUR noch den König -> Remis!
  const loneBlackKing = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('d1'), c: 'w', k: 'q' },
      { sq: sq('e8'), c: 'b', k: 'k' },
    ],
  });
  assert.deepEqual(timeoutResult(loneBlackKing, 'w'), {
    winner: null,
    reason: 'timeout-material',
  });
  // Umgekehrt: Läuft Schwarz die Zeit ab, hat Weiß noch eine Dame -> Weiß gewinnt!
  assert.deepEqual(timeoutResult(loneBlackKing, 'b'), {
    winner: 'w',
    reason: 'timeout',
  });
  // FIDE: König plus ein Läufer oder Springer kann nicht matt setzen -> Remis
  const withBlack = (...extra: { sq: number; k: 'n' | 'b' | 'p' | 'r' }[]) => createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      ...extra.map((p) => ({ ...p, c: 'b' as const })),
    ],
  });
  const draw = { winner: null, reason: 'timeout-material' };
  const blackWins = { winner: 'b', reason: 'timeout' };
  assert.deepEqual(timeoutResult(withBlack({ sq: sq('g8'), k: 'n' }), 'w'), draw);
  assert.deepEqual(timeoutResult(withBlack({ sq: sq('c8'), k: 'b' }), 'w'), draw);
  // Mit erreichbarem Wildem Sprung kann der Springer matt setzen
  const wild = withBlack({ sq: sq('g8'), k: 'n' });
  wild.loadout.b.evo = 'n';
  assert.deepEqual(timeoutResult(wild, 'w'), blackWins);
  // Mehr Material (zwei Leichtfiguren, Bauer, Turm) gewinnt auf Zeit
  assert.deepEqual(timeoutResult(withBlack({ sq: sq('g8'), k: 'n' }, { sq: sq('b8'), k: 'n' }), 'w'), blackWins);
  assert.deepEqual(timeoutResult(withBlack({ sq: sq('c8'), k: 'b' }, { sq: sq('g8'), k: 'n' }), 'w'), blackWins);
  assert.deepEqual(timeoutResult(withBlack({ sq: sq('a7'), k: 'p' }), 'w'), blackWins);
  assert.deepEqual(timeoutResult(withBlack({ sq: sq('a8'), k: 'r' }), 'w'), blackWins);
});

await test('clock: formatClock (MM:SS und Zehntelsekunden unter 10 s)', () => {
  assert.equal(formatClock(300_000), '05:00');
  assert.equal(formatClock(600_000), '10:00');
  assert.equal(formatClock(900_000), '15:00');
  assert.equal(formatClock(65_000), '01:05');
  assert.equal(formatClock(10_000), '00:10');
  assert.equal(formatClock(9_999), '0:09.9');
  assert.equal(formatClock(8_400), '0:08.4');
  assert.equal(formatClock(500), '0:00.5');
  assert.equal(formatClock(0), '0:00.0');
  assert.equal(formatClock(-500), '0:00.0');
  assert.equal(formatClock(Number.NaN), '0:00.0');
});

await test('clock: 60-Sekunden-Abbruchtimer bei Verbindungsverlust', () => {
  assert.equal(ABANDON_TIMEOUT_MS, 60_000);
  assert.equal(abandonRemaining(null, 50_000), 60_000);
  assert.equal(isAbandoned(null, 50_000), false);

  assert.equal(abandonRemaining(10_000, 10_000), 60_000);
  assert.equal(abandonRemaining(10_000, 40_000), 30_000);
  assert.equal(isAbandoned(10_000, 69_999), false);
  assert.equal(abandonRemaining(10_000, 70_000), 0);
  assert.equal(isAbandoned(10_000, 70_000), true);
  assert.equal(abandonRemaining(10_000, 99_999), 0);
});

// ============================================================
// 3. replay.ts — URL-Kodierung, Validierung & PGN-Export
// ============================================================

await test('replay: Round-Trip mit Zügen, Umwandlung, Helden, Champions und Aufgabe', () => {
  const w: Loadout = { evo: 'r', hero: 'p', champ: 'q' };
  const b: Loadout = { evo: 'p', hero: 'b', champ: 'k' };
  const names: Record<Color, string> = { w: 'Anna-Lena', b: 'Jürgen' };

  const actions: Action[] = [
    { t: 'move', from: sq('e2'), to: sq('e4') }, // 0
    { t: 'move', from: sq('d7'), to: sq('d5') }, // 1
    { t: 'move', from: sq('e4'), to: sq('d5') }, // 2
    { t: 'move', from: sq('c7'), to: sq('c6') }, // 3
    { t: 'move', from: sq('d5'), to: sq('c6') }, // 4
    { t: 'move', from: sq('e7'), to: sq('e5') }, // 5 (öffnet e7/e6 für Monarch-Zug)
    { t: 'move', from: sq('c6'), to: sq('c7') }, // 6
    { t: 'move', from: sq('a7'), to: sq('a6') }, // 7
    { t: 'move', from: sq('c7'), to: sq('b8'), promo: 'n' }, // 8: Umwandlung zum Springer
    { t: 'move', from: sq('a8'), to: sq('b8') }, // 9
    { t: 'move', from: sq('h2'), to: sq('h3') }, // 10
    { t: 'move', from: sq('h7'), to: sq('h6') }, // 11
    { t: 'move', from: sq('a2'), to: sq('a3') }, // 12
    { t: 'move', from: sq('b7'), to: sq('b6') }, // 13
    { t: 'move', from: sq('g2'), to: sq('g3') }, // 14
    { t: 'hero', from: sq('c8'), target: sq('h3') }, // 15: Seher mit Ziel
    { t: 'champ', from: sq('d1'), to: sq('e3') }, // 16: Kaiserin-Sprung (ply === 16)
    { t: 'champ', from: sq('e8'), to: sq('e6') }, // 17: Monarch-Gleitbewegung 2 Felder (ply === 17)
    { t: 'hero', from: sq('d2') }, // 18: Schildträger ohne Ziel
    { t: 'resign', c: 'b' }, // 19: Aufgabe Schwarz
  ];

  // Sicherstellen, dass die Partie tatsächlich legal ist
  let expectedState = newGame(w, b);
  for (const a of actions) {
    const next = play(expectedState, a);
    assert.ok(next, 'Testzug muss legal sein: ' + JSON.stringify(a));
    expectedState = next;
  }
  assert.deepEqual(expectedState.result, { winner: 'w', reason: 'resign' });

  const token = encodeReplay({ w, b, names, actions });
  assert.match(token, /^[A-Za-z0-9_-]+$/);

  // Akzeptiert reinen Token, Hash-Prefix und vollständige URLs
  for (const input of [
    token,
    `${REPLAY_HASH_PREFIX}${token}`,
    `https://gambit-ascend.example/#replay=${token}`,
    `https://gambit-ascend.example/?replay=${token}`,
  ]) {
    assert.equal(extractReplayToken(input), token);
    const decoded = decodeReplay(input);
    assert.ok(decoded, 'Dekodierung fehlgeschlagen für: ' + input);
    assert.deepEqual(decoded.w, w);
    assert.deepEqual(decoded.b, b);
    assert.deepEqual(decoded.names, names);
    assert.deepEqual(decoded.actions, actions);
    assert.equal(decoded.states.length, actions.length + 1);
    assert.deepEqual(decoded.states[decoded.states.length - 1], expectedState);
  }
});

await test('replay: Kompaktheit für 80-Halbzüge-Partie', () => {
  const w: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
  const b: Loadout = { evo: 'b', hero: 'r', champ: 'q' };
  let s = newGame(w, b);
  const actions: Action[] = [];

  // Deterministische 80-Halbzüge-Partie ohne frühzeitige Wiederholung
  for (let i = 0; i < 80 && !s.result; i++) {
    const legal = legalActions(s);
    assert.ok(legal.length > 0);
    const pick = legal[(i * 7 + 3) % legal.length];
    const next = play(s, pick);
    assert.ok(next);
    actions.push(pick);
    s = next;
  }
  assert.ok(actions.length >= 40, 'sollte ausreichend lange Partie erzeugen');

  const token = encodeReplay({ w, b, names: { w: 'Weiß', b: 'Schwarz' }, actions });
  assert.ok(token.length < 1800, `Replay-Token sollte kompakt sein, war ${token.length} Zeichen`);

  const decoded = decodeReplay(`#replay=${token}`);
  assert.ok(decoded);
  assert.equal(decoded.actions.length, actions.length);
  assert.deepEqual(decoded.states[decoded.states.length - 1], s);
});

await test('replay: lehnt manipulierte, korrupte und regelwidrige Tokens strikt ab', () => {
  // Ungültiges Format / Base64
  for (const bad of ['', '   ', '#replay=', '!!!invalid!!!', 'abcde', 'https://example.com/#room=abc123']) {
    assert.equal(decodeReplay(bad), null, 'sollte abgelehnt werden: ' + bad);
  }

  // Manipulierter Token: falscher Versionswert
  const badVer = Buffer.from(
    JSON.stringify({ v: 2, w: { evo: null, hero: null, champ: null }, b: { evo: null, hero: null, champ: null }, actions: [] }),
  ).toString('base64url');
  assert.equal(decodeReplay(badVer), null);

  // Manipulierter Token: illegale Loadout-Karte
  const badLo = Buffer.from(
    JSON.stringify({ v: 1, w: { evo: 'k', hero: null, champ: null }, b: { evo: null, hero: null, champ: null }, actions: [] }),
  ).toString('base64url');
  assert.equal(decodeReplay(badLo), null);

  // Manipulierter Token: illegaler Schachzug (e2 -> e5)
  const illegalMove = Buffer.from(
    JSON.stringify({
      v: 1,
      w: { evo: null, hero: null, champ: null },
      b: { evo: null, hero: null, champ: null },
      actions: [[0, sq('e2'), sq('e5')]],
    }),
  ).toString('base64url');
  assert.equal(decodeReplay(illegalMove), null);

  // Manipulierter Token: beschädigter Base64-Payload eines gültigen Replays
  const validToken = encodeReplay({
    w: { evo: null, hero: null, champ: null },
    b: { evo: null, hero: null, champ: null },
    actions: [{ t: 'move', from: sq('e2'), to: sq('e4') }],
  });
  const corrupted = validToken.slice(0, -4) + 'AAAA';
  assert.equal(decodeReplay(corrupted), null);
});

await test('replay: formatS27Pgn erzeugt sauberen DE- und EN-Export', () => {
  const w: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
  const b: Loadout = { evo: null, hero: null, champ: null };
  let s = newGame(w, b);
  const actions: Action[] = [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']].map(([f, t]) => ({ t: 'move', from: sq(f), to: sq(t) }));
  for (const a of actions) s = play(s, a)!; // Narrenmatt!
  assert.equal(s.result?.winner, 'b');

  const pgnDe = formatS27Pgn({ w, b, names: { w: 'Max "M"', b: 'Clara' }, finalState: s, actions, lang: 'de' });
  assert.ok(pgnDe.includes('[Event "Gambit Ascend"]'));
  assert.ok(pgnDe.includes('[White "Max \\"M\\""]'));
  assert.ok(pgnDe.includes('[Black "Clara"]'));
  assert.ok(pgnDe.includes('[WhiteLoadout "Evo: Wilder Sprung | Held: Seher | Champion: Monarch"]'));
  assert.ok(pgnDe.includes('[BlackLoadout "Klassisch"]'));
  assert.ok(pgnDe.includes('[Result "0-1"]'));
  assert.ok(pgnDe.includes('1. f3 e5 2. g4 Qh4# 0-1'));

  const pgnEn = formatS27Pgn({ w, b, names: { w: 'Max', b: 'Clara' }, finalState: s, actions, lang: 'en' });
  assert.ok(pgnEn.includes('[WhiteLoadout "Evo: Wild Leap | Hero: Seer | Champion: Monarch"]'));
  assert.ok(pgnEn.includes('[BlackLoadout "Classical"]'));
  assert.ok(pgnEn.includes('1. f3 e5 2. g4 Qh4# 0-1'));

  // Laufende Partie ohne Züge -> Result "*"
  const fresh = newGame(b, b);
  const pgnOpen = formatS27Pgn({ w: b, b, names: { w: 'A', b: 'B' }, finalState: fresh, actions: [] });
  assert.ok(pgnOpen.includes('[Result "*"]'));
  assert.ok(pgnOpen.endsWith('\n\n*'));
});

// ============================================================
// 4. emotes.ts — Kurzreaktionen & 3s-Ratenbegrenzung
// ============================================================

await test('emotes: 8 Schachclub-Reaktionen, strenge ID-Prüfung und 3s-Cooldown', () => {
  assert.equal(EMOTES.length, 8);
  assert.equal(EMOTE_COOLDOWN_MS, 3_000);

  const expectedIds = ['gl', 'nice', 'interesting', 'ouch', 'whoa', 'wp', 'thanks', 'gg'] as const;
  assert.deepEqual(
    EMOTES.map((e) => e.id),
    expectedIds,
  );
  for (const id of expectedIds) {
    assert.equal(isValidEmoteId(id), true);
    const e = EMOTES.find((x) => x.id === id)!;
    assert.ok(e.de.length > 0 && e.en.length > 0 && e.icon.length > 0);
    assert.equal(emoteLabel(id, 'de'), e.de);
    assert.equal(emoteLabel(id, 'en'), e.en);
  }

  for (const bad of ['', 'GL', 'lol', 'spam', null, undefined, 42, {}]) {
    assert.equal(isValidEmoteId(bad), false);
  }

  // Cooldown-Grenzen (3000 ms)
  assert.equal(canSendEmote(-Infinity, 0), true);
  assert.equal(canSendEmote(10_000, 10_000), false);
  assert.equal(canSendEmote(10_000, 12_999), false);
  assert.equal(canSendEmote(10_000, 13_000), true);
  assert.equal(canSendEmote(10_000, 9_000), false); // Rückwärtssprung blockiert
  assert.equal(canSendEmote(Number.NaN, 20_000), false);
  assert.equal(canSendEmote(10_000, Number.NaN), false);
});

await test('modes: eine Formatliste, fremde Werte sind kein Format', () => {
  assert.deepEqual(FORMATS, ['mirror', 'draft', 'free']);
  assert.ok(FORMATS.every(isGameFormat));
  for (const bad of ['', 'Mirror', 'constructor', null, undefined, 1, {}]) assert.equal(isGameFormat(bad), false);
});

await test('modes: restartPlan startet mit denselben Einstellungen neu, Revanche tauscht Farben', () => {
  const A: Loadout = { evo: 'n', hero: 'b', champ: 'q' };
  const B: Loadout = { evo: 'r', hero: 'p', champ: 'k' };
  const lo = { w: A, b: B };
  const bot = rollMirrorLoadout('x');
  // Bot, Freie Wahl: eigene Karten bleiben, Farbe bleibt bzw. tauscht
  assert.deepEqual(restartPlan({ format: 'free', me: 'w', loadout: lo }, false, 'x'), { kind: 'start', w: A, b: bot, me: 'w' });
  assert.deepEqual(restartPlan({ format: 'free', me: 'w', loadout: lo }, true, 'x'), { kind: 'start', w: bot, b: A, me: 'b' });
  // Lokal, Freie Wahl: gleiche Plätze oder Plätze samt Karten getauscht
  assert.deepEqual(restartPlan({ format: 'free', me: null, loadout: lo }, false, 'x'), { kind: 'start', w: A, b: B, me: null });
  assert.deepEqual(restartPlan({ format: 'free', me: null, loadout: lo }, true, 'x'), { kind: 'start', w: B, b: A, me: null });
  // Spiegel würfelt aus dem Seed neu, beide Seiten gleich
  const m = rollMirrorLoadout('seed');
  assert.deepEqual(restartPlan({ format: 'mirror', me: 'b', loadout: lo }, false, 'seed'), { kind: 'start', w: m, b: m, me: 'b' });
  // Draft beginnt neu
  assert.deepEqual(restartPlan({ format: 'draft', me: 'b', loadout: lo }, true, 'x'), { kind: 'draft', me: 'w' });
  assert.deepEqual(restartPlan({ format: 'draft', me: null, loadout: lo }, true, 'x'), { kind: 'draft', me: null });
});

await test('modes: Sperre mit fremdem Slot vom Netz wird abgelehnt (Regression)', () => {
  const d0 = createDraft();
  for (const slot of ['x', '', 'champions', null, undefined, 7] as unknown as DraftSlot[]) {
    assert.equal(canDraftBan(d0, slot, 'p'), false, String(slot));
    assert.equal(draftBan(d0, slot, 'p'), null, String(slot));
  }
});

await test('modes: applyDraftMove nur für den Sitz am Zug, in der richtigen Phase, mit gültiger Karte', () => {
  const d0 = createDraft();
  assert.equal(applyDraftMove(d0, 'b', { phase: 'ban', slot: 'evo', kind: 'p' }), null, 'Schwarz ist nicht am Zug');
  assert.equal(applyDraftMove(d0, 'w', { phase: 'pick', slot: 'evo', kind: 'p' }), null, 'falsche Phase');
  assert.equal(applyDraftMove(d0, 'w', { phase: 'ban', slot: 'evo', kind: null }), null, 'Sperren braucht eine Karte');
  assert.equal(applyDraftMove(d0, 'w', { phase: 'ban', slot: 'evo', kind: 'k' }), null, 'König ist keine Evolution');
  assert.equal(applyDraftMove(d0, 'w', { phase: 'ban', slot: 'x', kind: 'p' }), null, 'fremder Slot');
  const d1 = applyDraftMove(d0, 'w', { phase: 'ban', slot: 'evo', kind: 'p' });
  assert.deepEqual(d1, draftBan(d0, 'evo', 'p'));
  const d2 = applyDraftMove(d1!, 'b', { phase: 'ban', slot: 'hero', kind: 'n' })!;
  // Wählen: fehlende Karte vom Netz heißt „leer lassen“
  const d3 = applyDraftMove(d2, 'w', { phase: 'pick', slot: 'champ' });
  assert.deepEqual(d3, draftPick(d2, 'champ', null));
  assert.equal(applyDraftMove(d2, 'w', { phase: 'pick', slot: 'hero', kind: 'z' }), null);
});

await test('modes: draftOptions und botDraftMove führen jeden Draft zu Ende', () => {
  assert.deepEqual(draftOptions(createDraft()).length, 10, '4 Evolutionen + 4 Helden + 2 Champions sperrbar');
  for (let seed = 0; seed < 200; seed++) {
    let d = createDraft();
    let r = seed + 1;
    for (let i = 0; i < 20 && !isDraftComplete(d); i++) {
      r = (r * 16807) % 2147483647;
      const m = botDraftMove(d, r / 2147483647)!;
      assert.ok(m, 'Bot findet immer einen Schritt');
      for (const o of draftOptions(d)) assert.ok(applyDraftMove(d, draftProgress(d).actor!, o), 'jede Option ist anwendbar');
      d = applyDraftMove(d, draftProgress(d).actor!, m)!;
    }
    assert.ok(isDraftComplete(d));
    for (const c of ['w', 'b'] as const) {
      const l = d.loadouts[c];
      assert.ok(!(l.evo && l.evo === l.hero));
    }
  }
  assert.equal(botDraftMove(createDraft(), 0.9999999)!.kind, 'q');
});

await test('clock: timedAction wickelt Zug, Aufgabe, Partieende und Zeitablauf für beide Seiten gleich ab', () => {
  const lo: Loadout = { evo: null, hero: null, champ: null };
  const s0 = newGame(lo, lo);
  const e4 = { t: 'move', from: sq('e2'), to: sq('e4') } as const;
  const s1 = play(s0, e4)!;
  // Ohne Uhr: nur der Stand
  assert.deepEqual(timedAction(s0, s1, e4, null, 5), { state: s1, clock: null, flagged: null });
  // Erster Zug startet die Uhr, Restzeit des Ziehenden geht mit
  const c0 = createClock('3+2', 0);
  const r1 = timedAction(s0, s1, e4, c0, 10_000);
  assert.equal(r1.flagged, null);
  assert.equal(r1.clock!.running, true);
  assert.equal(r1.clock!.active, 'b');
  assert.equal(r1.ms, 180_000);
  // Zeit des Ziehenden vorbei: Partie auf Zeit, Zug zählt nicht
  const e5 = { t: 'move', from: sq('e7'), to: sq('e5') } as const;
  const s2 = play(s1, e5)!;
  const late = timedAction(s1, s2, e5, r1.clock, 10_000 + 181_000);
  assert.equal(late.flagged, 'b');
  assert.equal(late.state.ply, s1.ply, 'Zug zählt nicht');
  assert.deepEqual(late.state.result, { winner: 'w', reason: 'timeout' });
  assert.equal(late.clock!.running, false);
  assert.equal(late.ms, undefined);
  // Restzeit des Gegners wird auf die Toleranz geklemmt
  const remote = timedAction(s1, s2, e5, r1.clock, 20_000, 999_999);
  assert.equal(remote.ms, 170_000 + 2_000 + P2P_CLOCK_TOLERANCE_MS);
  // Aufgabe hält die Uhr an
  const res = { t: 'resign', c: 'b' } as const;
  const r3 = timedAction(s1, play(s1, res)!, res, r1.clock, 15_000);
  assert.equal(r3.clock!.running, false);
  assert.equal(r3.clock!.ms.b, 175_000);
  assert.equal(r3.flagged, null);
  // Matt hält die Uhr an
  let m = s0;
  let c = createClock('5+0', 0);
  for (const u of ['f2f3', 'e7e5', 'g2g4']) {
    const a = { t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2)) } as const;
    const r = timedAction(m, play(m, a)!, a, c, 1000);
    m = r.state; c = r.clock!;
  }
  const qh4 = { t: 'move', from: sq('d8'), to: sq('h4') } as const;
  const mate = timedAction(m, play(m, qh4)!, qh4, c, 2000);
  assert.equal(mate.state.result?.reason, 'mate');
  assert.equal(mate.clock!.running, false);
});

await test('clock: flagSide setzt die Seite auf 0, hält die Uhr an und wertet nach Material', () => {
  const lo: Loadout = { evo: null, hero: null, champ: null };
  const s0 = newGame(lo, lo);
  const c = { ...createClock('3+0', 0), running: true, lastTick: 0 };
  const f = flagSide(c, s0, 'w', 5000);
  assert.equal(f.clock.ms.w, 0);
  assert.equal(f.clock.flagged, 'w');
  assert.equal(f.clock.running, false);
  assert.deepEqual(f.result, { winner: 'b', reason: 'timeout' });
});

console.log(`\nAlle ${count} Feature-Tests bestanden.`);
