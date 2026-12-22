// Tests für Netzwerk, Protokoll und Speicher: node --no-warnings tests/net.test.ts
import assert from 'node:assert/strict';
import { deliver, drain } from './wait.ts';
import { newGame, play, sanitizeLoadout, type Action, type Loadout } from '../src/core/chess.ts';
import { connect, newRoomCode, parseRoom } from '../src/net.ts';
import { base64UrlDecode, base64UrlEncode } from '../src/lib/replay.ts';
import { clockRemaining, createClock } from '../src/lib/clock.ts';
import { checkTakeover, decodeHandover, encodeHandover, HANDOVER_HASH_PREFIX, HANDOVER_TTL_MS, makeReplayGuard, makeTakeover, ownStandsFirst, TAKEOVER_SKEW_MS } from '../src/lib/handover.ts';
import {
  applyCatchup,
  checkSeatProof,
  cleanName,
  commitLoadout,
  compatTag,
  deriveMatchKey,
  isToken,
  makeNonce,
  matchStart,
  parseMatchRecord,
  PROTOCOL_VERSION,
  replaySync,
  seatProof,
  sha256Sync,
  validateRemoteAct,
  verifyCommit,
} from '../src/lib/protocol.ts';
import {
  keysWithPrefix,
  readJson,
  readSession,
  readText,
  removeKey,
  writeJson,
  writeSession,
  writeText,
} from '../src/lib/storage.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;

let count = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  count++;
  console.log('ok', name);
}

// ---------- parseRoom & newRoomCode ----------

await test('parseRoom akzeptiert Codes, URLs, Großbuchstaben, Leerzeichen und Slashes', () => {
  assert.equal(parseRoom('ab23cd'), 'ab23cd');
  assert.equal(parseRoom('  AB23CD  '), 'ab23cd');
  assert.equal(parseRoom('abcd'), 'abcd');
  assert.equal(parseRoom('abcdefgh1234'), 'abcdefgh1234');
  assert.equal(parseRoom('#room=ab23cd'), 'ab23cd');
  assert.equal(parseRoom('?room=AB23CD'), 'ab23cd');
  assert.equal(parseRoom('room=ab23cd'), 'ab23cd');
  assert.equal(parseRoom('https://example.com/schach/#room=AB23CD'), 'ab23cd');
  assert.equal(parseRoom('https://example.com/schach/#room=AB23CD/'), 'ab23cd');
  assert.equal(parseRoom('https://example.com/schach/?room=ab23cd///'), 'ab23cd');
  assert.equal(parseRoom('https://example.com/schach/?net=local&room=AbC123#top'), 'abc123');
  assert.equal(parseRoom('https://example.com/schach/?ROOM=Xy98Zw&foo=1'), 'xy98zw');
});

await test('parseRoom lehnt ungültige Eingaben ab', () => {
  for (const bad of [
    '',
    '   ',
    'abc', // zu kurz
    'abcdefgh12345', // zu lang
    'ab_cd', // Sonderzeichen
    'https://example.com/schach/',
    'https://example.com/schach/#room=ab',
    'https://example.com/schach/#room=ab23cd/extra',
    'https://example.com/schach/?room=ab!3cd',
  ]) {
    assert.equal(parseRoom(bad), null, 'sollte ungültig sein: ' + JSON.stringify(bad));
  }
  assert.equal(parseRoom(null as any), null);
});

await test('newRoomCode erzeugt gültige 6-stellige Codes ohne verwechselbare Zeichen', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const code = newRoomCode();
    assert.match(code, /^[abcdefghjkmnpqrstuvwxyz23456789]{6}$/);
    assert.equal(parseRoom(code), code);
    seen.add(code);
  }
  assert.ok(seen.size > 35, 'Codes sollten zufällig streuen');
});

// ---------- SHA-256 & Commit-Reveal ----------

await test('sha256Sync stimmt mit FIPS-Vektoren und Web Crypto überein', async () => {
  assert.equal(sha256Sync(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Sync('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  const samples = [
    '',
    'abc',
    'a'.repeat(55),
    'a'.repeat(56),
    'a'.repeat(64),
    'Schach 2027 — Schildträger & König ⚡',
    JSON.stringify({ evo: 'n', hero: 'b', champ: 'k', nonce: '0123456789abcdef0123456789abcdef' }),
  ];
  for (const sample of samples) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sample));
    const webHex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    assert.equal(sha256Sync(sample), webHex);
  }
});

await test('makeNonce, commitLoadout und verifyCommit', async () => {
  const n1 = makeNonce();
  const n2 = makeNonce();
  assert.match(n1, /^[0-9a-f]{32}$/);
  assert.notEqual(n1, n2);

  const lo: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
  const hash = await commitLoadout(lo, n1);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hash, sha256Sync(JSON.stringify({ evo: 'n', hero: 'b', champ: 'k', nonce: n1 })));

  // Gültige Prüfung auch bei anderer Schlüsselreihenfolge / Zusatzfeldern
  assert.equal(await verifyCommit(lo, n1, hash), true);
  assert.equal(await verifyCommit({ champ: 'k', hero: 'b', evo: 'n', extra: 1 } as any, n1, hash), true);

  // Geändertes Loadout oder Nonce schlägt fehl
  assert.equal(await verifyCommit({ ...lo, evo: 'p' }, n1, hash), false);
  assert.equal(await verifyCommit({ ...lo, hero: 'r' }, n1, hash), false);
  assert.equal(await verifyCommit({ ...lo, champ: 'q' }, n1, hash), false);
  assert.equal(await verifyCommit(lo, n2, hash), false);
  assert.equal(await verifyCommit(lo, '', hash), false);
  assert.equal(await verifyCommit(lo, n1, hash.slice(0, 63)), false);
  assert.equal(await verifyCommit(lo, n1, hash.toUpperCase()), false);

  // Fallback ohne crypto.subtle (z. B. http://192.168.x.x im LAN)
  const origSubtle = Object.getOwnPropertyDescriptor(crypto, 'subtle');
  try {
    Object.defineProperty(crypto, 'subtle', { value: undefined, configurable: true });
    assert.equal(await commitLoadout(lo, n1), hash);
    assert.equal(await verifyCommit(lo, n1, hash), true);
  } finally {
    if (origSubtle) Object.defineProperty(crypto, 'subtle', origSubtle);
  }
});

// ---------- validateRemoteAct ----------

await test('validateRemoteAct akzeptiert gültigen gegnerischen Zug und streift Zusatzfelder ab', () => {
  const s0 = newGame(NONE, NONE);
  const s1 = play(s0, { t: 'move', from: sq('e2'), to: sq('e4') })!; // ply = 1, Schwarz am Zug
  const res = validateRemoteAct(s1, 'w', { t: 'move', from: sq('e7'), to: sq('e5'), extra: 'evil' }, 1);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.next.ply, 2);
    assert.deepEqual(res.action, { t: 'move', from: sq('e7'), to: sq('e5') });
  }
});

await test('validateRemoteAct verhindert Zug im eigenen Zugrecht', () => {
  const s0 = newGame(NONE, NONE); // ply = 0, Weiß am Zug
  const res = validateRemoteAct(s0, 'w', { t: 'move', from: sq('e2'), to: sq('e4') }, 0);
  assert.deepEqual(res, { ok: false, reason: 'not-opponent-turn' });
});

await test('validateRemoteAct verhindert fremdes Aufgeben und erlaubt eigenes Aufgeben des Gegners', () => {
  const s0 = newGame(NONE, NONE);
  const s1 = play(s0, { t: 'move', from: sq('e2'), to: sq('e4') })!; // ply = 1

  // Gegner darf NIEMALS für mich aufgeben
  const spoofW = validateRemoteAct(s1, 'w', { t: 'resign', c: 'w' }, 1);
  assert.deepEqual(spoofW, { ok: false, reason: 'unauthorized-resign' });

  const spoofB = validateRemoteAct(s0, 'b', { t: 'resign', c: 'b' }, 0);
  assert.deepEqual(spoofB, { ok: false, reason: 'unauthorized-resign' });

  // Gegner darf selbst aufgeben, auch wenn remotePly wegen Race um 1 abweicht
  const resignOk = validateRemoteAct(s1, 'w', { t: 'resign', c: 'b' }, 0);
  assert.equal(resignOk.ok, true);
  if (resignOk.ok) {
    assert.deepEqual(resignOk.next.result, { winner: 'w', reason: 'resign' });
    assert.deepEqual(resignOk.action, { t: 'resign', c: 'b' });

    // Nach Partieende keine weitere Aufgabe mehr
    const afterEnd = validateRemoteAct(resignOk.next, 'w', { t: 'resign', c: 'b' }, 1);
    assert.deepEqual(afterEnd, { ok: false, reason: 'game-over' });
  }
});

await test('validateRemoteAct lehnt veralteten Ply, illegale Züge und Müll ab', () => {
  const s1 = play(newGame(NONE, NONE), { t: 'move', from: sq('e2'), to: sq('e4') })!;
  assert.deepEqual(validateRemoteAct(s1, 'w', { t: 'move', from: sq('e7'), to: sq('e5') }, 0), { ok: false, reason: 'ply-mismatch' });
  assert.deepEqual(validateRemoteAct(s1, 'w', { t: 'move', from: sq('e7'), to: sq('e5') }, '1'), { ok: false, reason: 'ply-mismatch' });
  assert.deepEqual(validateRemoteAct(s1, 'w', { t: 'move', from: sq('e7'), to: sq('e3') }, 1), { ok: false, reason: 'illegal-action' });
  assert.deepEqual(validateRemoteAct(s1, 'w', null, 1), { ok: false, reason: 'invalid-action' });
  assert.deepEqual(validateRemoteAct(s1, 'w', { t: 'move', from: -1, to: 10 }, 1), { ok: false, reason: 'invalid-action' });
  assert.deepEqual(validateRemoteAct(s1, 'w', { t: 'hero', from: 12, target: 'bad' }, 1), { ok: false, reason: 'invalid-action' });
});

// ---------- replaySync ----------

await test('replaySync rekonstruiert gültige Partie und bereinigt Namen/Loadouts', () => {
  const rawStart = {
    w: { name: '  Alice  ', loadout: { evo: 'p', hero: 'n', champ: 'k', bogus: 1 } },
    b: { name: '   ', loadout: { evo: 'x', hero: 'b', champ: 'q' } },
    hostColor: 'w',
  };
  const actions: Action[] = [
    { t: 'move', from: sq('e2'), to: sq('e4') },
    { t: 'move', from: sq('e7'), to: sq('e5') },
    { t: 'resign', c: 'b' },
  ];
  const synced = replaySync(rawStart, actions);
  assert.ok(synced);
  assert.equal(synced.w.name, 'Alice');
  assert.equal(synced.b.name, 'Gegner');
  assert.deepEqual(synced.w.loadout, { evo: 'p', hero: 'n', champ: 'k' });
  assert.deepEqual(synced.b.loadout, { evo: null, hero: 'b', champ: 'q' });
  assert.equal(synced.hostColor, 'w');
  assert.equal(synced.state.ply, 2);
  assert.deepEqual(synced.state.result, { winner: 'w', reason: 'resign' });
  assert.equal(synced.actions.length, 3);
  assert.equal(cleanName('A'.repeat(30)), 'A'.repeat(20));
});

await test('replaySync lehnt korrupte oder manipulierte Sync-Daten ab', () => {
  const validStart = {
    w: { name: 'A', loadout: NONE },
    b: { name: 'B', loadout: NONE },
    hostColor: 'w',
  };
  assert.equal(replaySync(null, []), null);
  assert.equal(replaySync({ ...validStart, hostColor: 'x' }, []), null);
  assert.equal(replaySync({ w: validStart.w, hostColor: 'w' }, []), null);
  assert.equal(replaySync({ w: { name: 'A' }, b: validStart.b, hostColor: 'w' }, []), null);
  assert.equal(replaySync(validStart, 'not-an-array'), null);
  assert.equal(replaySync(validStart, [{ t: 'move', from: sq('e2'), to: sq('e6') }]), null);
  assert.equal(replaySync(validStart, [{ t: 'resign', c: 'w' }, { t: 'move', from: sq('e2'), to: sq('e4') }]), null);
  assert.equal(replaySync(validStart, [{ bogus: true }]), null);
});

// ---------- Commitment einfrieren (Konter-Pick) ----------

await test('Eingefrorenes Commitment: ein nachgeschobenes Konter-Loadout fällt durch', async () => {
  // Gast committet A, Gastgeber friert dieses Commitment beim Klick ein.
  const loA: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
  const nonceA = makeNonce();
  const frozen = await commitLoadout(loA, nonceA);
  // Nach dem Aufdecken des Gastgebers schickt der Gast ein neues Commitment für ein Konter-Loadout.
  const loB: Loadout = { evo: 'p', hero: 'r', champ: 'q' };
  const nonceB = makeNonce();
  const later = await commitLoadout(loB, nonceB);
  // Prüfung gegen das neueste Commitment würde den Konter durchlassen ...
  assert.equal(await verifyCommit(loB, nonceB, later), true);
  // ... gegen das eingefrorene nicht.
  assert.equal(await verifyCommit(loB, nonceB, frozen), false);
  assert.equal(await verifyCommit(loA, nonceA, frozen), true);
});

// ---------- Version, Sitz-Nachweis, Nachholen, gespeicherte Partie ----------

await test('compatTag und isToken', () => {
  assert.equal(compatTag('abc123'), `p${PROTOCOL_VERSION}:abc123`);
  assert.notEqual(compatTag('abc123'), compatTag('abc124'));
  assert.equal(isToken(makeNonce(), 32), true);
  assert.equal(isToken(sha256Sync('x'), 64), true);
  assert.equal(isToken('A'.repeat(32), 32), false);
  assert.equal(isToken('g'.repeat(32), 32), false);
  assert.equal(isToken('a'.repeat(31), 32), false);
  assert.equal(isToken(42, 32), false);
});

await test('Sitz-Nachweis: nur mit Partieschlüssel, passender Herausforderung und Seite', () => {
  const id = makeNonce();
  const hostNonce = makeNonce();
  const guestNonce = makeNonce();
  const key = deriveMatchKey(id, hostNonce, guestNonce);
  assert.equal(key, deriveMatchKey(id, hostNonce, guestNonce));
  assert.equal(isToken(key, 64), true);
  assert.notEqual(key, deriveMatchKey(id, guestNonce, hostNonce));

  const chal = makeNonce();
  const proof = seatProof(key, chal, 'g');
  assert.equal(checkSeatProof(key, chal, 'g', proof), true);
  // Falsche Seite, alte Herausforderung (Replay), falscher Schlüssel, Müll
  assert.equal(checkSeatProof(key, chal, 'h', proof), false);
  assert.equal(checkSeatProof(key, makeNonce(), 'g', proof), false);
  assert.equal(checkSeatProof(deriveMatchKey(id, hostNonce, makeNonce()), chal, 'g', proof), false);
  assert.equal(checkSeatProof(key, '', 'g', seatProof(key, '', 'g')), false);
  assert.equal(checkSeatProof(key, chal, 'g', null), false);
  assert.equal(checkSeatProof(key, chal, 'g', proof.slice(1)), false);
});

await test('applyCatchup übernimmt nur legale Aktionen des Gegners', () => {
  const s0 = newGame(NONE, NONE);
  const e4: Action = { t: 'move', from: sq('e2'), to: sq('e4') };
  const e5: Action = { t: 'move', from: sq('e7'), to: sq('e5') };
  const nf3: Action = { t: 'move', from: sq('g1'), to: sq('f3') };

  // Schwarz holt Weiß' Zug nach
  const a = applyCatchup(s0, 'b', [e4]);
  assert.equal(a.actions.length, 1);
  assert.equal(a.state.ply, 1);

  // Eigene Züge kann der Gegner nicht unterschieben: Schluss beim ersten fremden Zug
  const b = applyCatchup(s0, 'b', [e4, e5, nf3]);
  assert.equal(b.actions.length, 1);
  assert.equal(b.state.ply, 1);

  // Zug und anschließende Aufgabe des Gegners
  const s1 = play(s0, e4)!;
  const c = applyCatchup(s1, 'w', [e5, { t: 'resign', c: 'b' }]);
  assert.equal(c.actions.length, 2);
  assert.deepEqual(c.state.result, { winner: 'w', reason: 'resign' });

  // Illegales, Müll und fremde Aufgabe: nichts passiert
  assert.equal(applyCatchup(s0, 'b', [{ t: 'move', from: sq('e2'), to: sq('e6') }]).actions.length, 0);
  assert.equal(applyCatchup(s0, 'b', 'nope').actions.length, 0);
  assert.equal(applyCatchup(s0, 'b', [{ t: 'resign', c: 'b' }]).actions.length, 0);
  assert.equal(applyCatchup(s0, 'b', new Array(2001).fill(e4)).actions.length, 0);
});

await test('parseMatchRecord prüft gespeicherte Partien vollständig', () => {
  const start = { w: { name: 'A', loadout: NONE }, b: { name: 'B', loadout: NONE }, hostColor: 'w' };
  const actions: Action[] = [
    { t: 'move', from: sq('e2'), to: sq('e4') },
    { t: 'move', from: sq('e7'), to: sq('e5') },
  ];
  const id = makeNonce();
  const key = sha256Sync('k');
  const rec = parseMatchRecord(JSON.parse(JSON.stringify({ id, key, start, actions, at: 123 })));
  assert.ok(rec);
  assert.equal(rec.id, id);
  assert.equal(rec.key, key);
  assert.equal(rec.at, 123);
  assert.equal(rec.state.ply, 2);
  assert.equal(rec.actions.length, 2);
  assert.equal(rec.start.hostColor, 'w');

  assert.equal(parseMatchRecord(null), null);
  assert.equal(parseMatchRecord({ id: 'kurz', key, start, actions }), null);
  assert.equal(parseMatchRecord({ id, key: 'x', start, actions }), null);
  assert.equal(parseMatchRecord({ id, key, start, actions: [{ t: 'move', from: sq('e2'), to: sq('e5') }] }), null);
  assert.equal(parseMatchRecord({ id, key, start: { ...start, hostColor: 'x' }, actions }), null);
  assert.equal(parseMatchRecord({ id, key, start, actions })?.at, 0);

  // Ende ohne Zug (Zeit, FIDE-Zeitremis gegen blanken König, Remis, Abbruch) bleibt nach Neuladen erhalten
  const end = { winner: 'b', reason: 'timeout' };
  assert.deepEqual(parseMatchRecord({ id, key, start, actions, end })?.state.result, end);
  const loneKingTimeout = { winner: null, reason: 'timeout-material' };
  assert.deepEqual(parseMatchRecord({ id, key, start, actions, end: loneKingTimeout })?.state.result, loneKingTimeout);
  assert.equal(parseMatchRecord({ id, key, start, actions, end: { winner: 'x', reason: 'r' } })?.state.result, null);
  assert.equal(parseMatchRecord({ id, key, start, actions, end: { winner: null, reason: 'x'.repeat(61) } })?.state.result, null);
  // Alte Partien (vor Protokoll 4) tragen deutsche Texte: werden auf Codes abgebildet
  assert.deepEqual(parseMatchRecord({ id, key, start, actions, end: { winner: 'w', reason: 'Zeit abgelaufen' } })?.state.result, { winner: 'w', reason: 'timeout' });
  assert.equal(parseMatchRecord({ id, key, start, actions, end: { winner: 'w', reason: 'toString' } })?.state.result, null);

  // Bedenkzeit (inkl. neue Modi & ruhende Uhr auf Ply 0), Format und Uhrenstand überstehen Neuladen
  const clock = { ms: { w: 250_000, b: 290_000 }, active: 'w', lastTick: 1_000, running: true };
  const timed = parseMatchRecord({ id, key, start, actions, format: 'mirror', tc: '5+3', clock });
  assert.equal(timed?.format, 'mirror');
  assert.equal(timed?.tc, '5+3');
  assert.deepEqual(timed?.clock, clock);
  const preMoveClock = { ms: { w: 120_000, b: 120_000 }, active: 'w', lastTick: 500, running: false };
  const preMove = parseMatchRecord({ id, key, start, actions: [], format: 'free', tc: '2+1', clock: preMoveClock });
  assert.equal(preMove?.tc, '2+1');
  assert.deepEqual(preMove?.clock, preMoveClock);
  assert.equal(parseMatchRecord({ id, key, start, actions, tc: '30+0', clock })?.tc, '30+0');
  // Die Abweichung zur eigenen Zählung übersteht Neuladen und Übergabe-Link; Unbrauchbares fällt weg, die Uhr bleibt
  const led = { ...clock, lead: { w: 0, b: 3_200 } };
  assert.deepEqual(parseMatchRecord({ id, key, start, actions, tc: '5+3', clock: led })?.clock, led);
  assert.deepEqual(parseMatchRecord({ id, key, start, actions, tc: '5+3', clock: { ...clock, lead: { w: 'x', b: 1 } } })?.clock, clock);
  const bad = parseMatchRecord({ id, key, start, actions, format: 'x', tc: '99+0', clock });
  assert.equal(bad?.format, undefined);
  assert.equal(bad?.tc, undefined);
  assert.equal(bad?.clock, undefined);
  assert.equal(parseMatchRecord({ id, key, start, actions, tc: '5+3', clock: { ...clock, ms: { w: -1, b: 0 } } })?.clock, undefined);
});

// ---------- local() Transport-Lebenszyklus & 3.-Peer-Isolation ----------

await test('local()-Transport: Idempotentes leave, pagehide-Aufräumen, Stale-Guard und 3.-Peer-Schutz', async () => {
  const channels = new Map<string, Set<MockBC>>();
  class MockBC {
    name: string;
    closed = false;
    onmessage: ((ev: { data: any }) => void) | null = null;
    constructor(name: string) {
      this.name = name;
      let set = channels.get(name);
      if (!set) channels.set(name, (set = new Set()));
      set.add(this);
    }
    postMessage(data: any) {
      if (this.closed) throw new Error('InvalidStateError: channel closed');
      const snapshot = JSON.parse(JSON.stringify(data));
      const peers = [...(channels.get(this.name) ?? [])];
      deliver(() => {
        for (const p of peers) {
          if (p !== this && !p.closed && p.onmessage) p.onmessage({ data: snapshot });
        }
      });
    }
    close() {
      this.closed = true;
      channels.get(this.name)?.delete(this);
    }
  }

  const pagehideListeners = new Set<EventListener>();
  const origBC = (globalThis as any).BroadcastChannel;
  const origLoc = (globalThis as any).location;
  const origAdd = (globalThis as any).addEventListener;
  const origRem = (globalThis as any).removeEventListener;

  (globalThis as any).BroadcastChannel = MockBC;
  (globalThis as any).location = { search: '?net=local' };
  (globalThis as any).addEventListener = (t: string, fn: EventListener) => { if (t === 'pagehide') pagehideListeners.add(fn); };
  (globalThis as any).removeEventListener = (t: string, fn: EventListener) => { if (t === 'pagehide') pagehideListeners.delete(fn); };

  try {
    let aJoins = 0, aLeaves = 0, bJoins = 0;
    const aMsgs: any[] = [];
    const a = await connect('room42');
    a.onJoin = () => aJoins++;
    a.onLeave = () => aLeaves++;
    a.on('ping', (d) => aMsgs.push(d));

    const b = await connect('room42');
    b.onJoin = () => bJoins++;

    await drain();
    assert.equal(a.peerCount, 1);
    assert.equal(b.peerCount, 1);
    assert.equal(aJoins, 1);
    assert.equal(bJoins, 1);
    assert.equal(pagehideListeners.size, 2);

    b.send('ping', { n: 1 });
    await drain();
    assert.deepEqual(aMsgs, [{ n: 1 }]);

    // 3. Peer tritt bei und verlässt wieder -> darf A & B nicht stören
    const c = await connect('room42');
    await drain();
    c.send('ping', { n: 999 });
    await drain();
    assert.deepEqual(aMsgs, [{ n: 1 }]);
    assert.equal(aJoins, 1);
    c.leave();
    await drain();
    assert.equal(aLeaves, 0);
    assert.equal(a.peerCount, 1);

    // Aktiver Peer B verlässt -> A bemerkt es
    b.leave();
    await drain();
    assert.equal(aLeaves, 1);
    assert.equal(a.peerCount, 0);
    assert.equal(pagehideListeners.size, 1);

    // skip(): A weist den aktiven Peer ab und nimmt den wartenden
    const d = await connect('room42');
    await drain();
    assert.equal(aJoins, 2);
    let eJoins = 0;
    const e = await connect('room42');
    e.onJoin = () => eJoins++;
    await drain();
    assert.equal(eJoins, 0); // A ist schon mit D verbunden
    d.send('ping', { n: 3 });
    await drain();
    assert.deepEqual(aMsgs, [{ n: 1 }, { n: 3 }]);
    a.skip();
    await drain();
    assert.equal(aJoins, 3);
    assert.equal(eJoins, 1);
    d.send('ping', { n: 4 }); // abgewiesen: wird ignoriert
    e.send('ping', { n: 5 });
    await drain();
    assert.deepEqual(aMsgs, [{ n: 1 }, { n: 3 }, { n: 5 }]);
    e.leave();
    await drain();
    assert.equal(a.peerCount, 0); // D bleibt gesperrt und rückt nicht nach
    d.leave();
    await drain();

    // Doppeltes leave() darf nicht werfen; Nachrichten danach werden ignoriert
    a.leave();
    a.leave();
    b.leave();
    assert.equal(a.closed, true);
    assert.equal(pagehideListeners.size, 0);
    assert.doesNotThrow(() => a.skip());
    assert.doesNotThrow(() => a.send('ping', { n: 2 }));
  } finally {
    (globalThis as any).BroadcastChannel = origBC;
    (globalThis as any).location = origLoc;
    (globalThis as any).addEventListener = origAdd;
    (globalThis as any).removeEventListener = origRem;
  }
});

// ---------- Übergabe-Link (handover.ts) ----------

const hoStart = { w: { name: 'A', loadout: NONE }, b: { name: 'B', loadout: NONE }, hostColor: 'w' as const };
const hoActions: Action[] = [{ t: 'move', from: sq('e2'), to: sq('e4') }, { t: 'move', from: sq('e7'), to: sq('e5') }];
const hoRec = () => {
  const r = parseMatchRecord(JSON.parse(JSON.stringify({ id: makeNonce(), key: sha256Sync('hk'), start: hoStart, actions: hoActions, format: 'free', tc: '5+3', clock: { ms: { w: 1000, b: 2000 }, active: 'w', lastTick: 5, running: true } })));
  assert.ok(r);
  return r;
};
const NOW = 1_700_000_000_000;

await test('Übergabe-Link: Kodieren und Dekodieren gibt Raum, Sitz und geprüften Spielstand zurück', () => {
  const rec = hoRec();
  const token = encodeHandover(rec, 'ab23cd', false, NOW);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  for (const input of [token, HANDOVER_HASH_PREFIX + token, 'https://x.test/?net=local' + HANDOVER_HASH_PREFIX + token + '&z=1']) {
    const r = decodeHandover(input, NOW + 60_000);
    assert.ok(r.ok);
    assert.equal(r.room, 'ab23cd');
    assert.equal(r.host, false);
    assert.equal(r.rec.id, rec.id);
    assert.equal(r.rec.key, rec.key);
    assert.deepEqual(r.rec.actions, hoActions);
    assert.equal(r.rec.state.ply, 2);
    assert.equal(r.rec.tc, '5+3');
    assert.deepEqual(r.rec.clock, { ...rec.clock!, lastTick: 60_005 });
  }
  const h = decodeHandover(encodeHandover(rec, 'ab23cd', true, NOW), NOW);
  assert.ok(h.ok && h.host);
});

await test('Übergabe-Link: falsche Geräteuhr ändert die Restzeit nicht', () => {
  // Weiß hatte 3:00 und denkt beim Erstellen des Links seit 20 s nach
  const rec = { ...hoRec(), tc: '3+0' as const, clock: { ms: { w: 180_000, b: 170_000 }, active: 'w' as const, lastTick: NOW - 20_000, running: true } };
  const link = encodeHandover(rec, 'ab23cd', true, NOW);
  for (const skew of [240_000, 0, -240_000]) {
    const r = decodeHandover(link, NOW + skew);
    assert.ok(r.ok);
    const clock = { ...createClock('3+0', 0), ...r.rec.clock! };
    assert.equal(clockRemaining(clock, 'w', NOW + skew), 160_000, 'Versatz ' + skew);
    assert.equal(clockRemaining(clock, 'b', NOW + skew), 170_000);
  }
});

await test('Übergabe-Link: ein längerer eigener Stand geht vor, bei gleichem Stand aber nicht vor Angebot oder Zusage', () => {
  const rec = hoRec();
  const shorter = { ...rec, actions: rec.actions.slice(0, 1) };
  assert.equal(ownStandsFirst(rec, rec), true);
  assert.equal(ownStandsFirst(rec, shorter), true);
  assert.equal(ownStandsFirst(shorter, rec), false);
  assert.equal(ownStandsFirst(null, rec), false);
  assert.equal(ownStandsFirst({ ...rec, id: makeNonce() }, rec), false);
  assert.equal(ownStandsFirst(rec, { ...rec, accepted: 2 }), false);
  assert.equal(ownStandsFirst(rec, { ...rec, offer: 2 }), false);
});

await test('Übergabe-Link: manipulierte, abgeschnittene und regelwidrige Links werden abgewiesen', () => {
  const rec = hoRec();
  const token = encodeHandover(rec, 'ab23cd', false, NOW);
  const err = (s: string) => { const r = decodeHandover(s, NOW); return r.ok ? 'ok' : r.error; };
  assert.equal(err(''), 'invalid');
  assert.equal(err('!!!'), 'invalid');
  assert.equal(err(token.slice(0, -5)), 'invalid');
  assert.equal(err(token.slice(0, 40) + (token[40] === 'A' ? 'B' : 'A') + token.slice(41)), 'invalid');
  // Prüfsumme passt nicht mehr zum geänderten Inhalt (Raum ausgetauscht)
  const json = new TextDecoder().decode(base64UrlDecode(token)!);
  const swapped = base64UrlEncode(new TextEncoder().encode(json.replace('"ab23cd"', '"zz99zz"')));
  assert.equal(err(swapped), 'invalid');
  // Regelwidriger Zug mit passender Prüfsumme: play() lehnt ab
  const illegal = { ...rec, actions: [{ t: 'move', from: sq('e2'), to: sq('e5') }] } as unknown as typeof rec;
  assert.equal(err(encodeHandover(illegal, 'ab23cd', false, NOW)), 'invalid');
  // Ungültiger Raumcode
  assert.equal(err(encodeHandover(rec, 'AB/..', false, NOW)), 'invalid');
});

await test('Übergabe-Link: fremde Protokollversion, veraltete und beendete Partien', () => {
  const rec = hoRec();
  const token = encodeHandover(rec, 'ab23cd', false, NOW);
  const err = (s: string, now = NOW) => { const r = decodeHandover(s, now); return r.ok ? 'ok' : r.error; };
  assert.equal(err(token, NOW + HANDOVER_TTL_MS + 1), 'stale');
  assert.equal(err(token, NOW + HANDOVER_TTL_MS - 1), 'ok');
  // Link einer anderen Protokollversion (Prüfsumme dafür neu gebildet)
  const parts = [PROTOCOL_VERSION + 1, 'ab23cd', 'g', NOW, { id: rec.id, key: rec.key, start: rec.start, actions: rec.actions, at: NOW }];
  const foreign = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ p: parts, c: sha256Sync('s27-handover|' + JSON.stringify(parts)).slice(0, 16) })));
  assert.equal(err(foreign), 'version');
  // Beendete Partie lässt sich nicht fortsetzen
  const over = { ...rec, end: { winner: 'w', reason: 'resign' } } as unknown as typeof rec;
  assert.equal(err(encodeHandover(over, 'ab23cd', false, NOW)), 'ended');
});

await test('Übernahme: nur wer den Sitz-Schlüssel kennt, beweist den Sitz (takeover)', () => {
  const key = sha256Sync('hk');
  const id = makeNonce();
  const t = makeTakeover(key, id, 'g');
  assert.equal(checkTakeover(key, id, t), 'g');
  assert.equal(checkTakeover(sha256Sync('other'), id, t), null);
  assert.equal(checkTakeover(key, makeNonce(), t), null);
  assert.equal(checkTakeover(key, id, { ...t, seat: 'h' }), null);
  assert.equal(checkTakeover(key, id, { ...t, nonce: makeNonce() }), null);
  assert.equal(checkTakeover(key, id, null), null);
  assert.equal(checkTakeover(key, id, { ...t, proof: 5 }), null);
  assert.equal(checkTakeover(key, id, { ...t, at: t.at + 1 }), null); // Zeitstempel ist Teil des Beweises
});

await test('Übernahme: Wiederholung und alte Nachrichten werden abgewiesen (Replay-Schutz)', () => {
  const key = sha256Sync('hk');
  const id = makeNonce();
  const now = 1_000_000_000_000;
  const t = makeTakeover(key, id, 'g', now);
  const guard = makeReplayGuard();
  assert.equal(guard(t.nonce, t.at, now + 1000), true);
  assert.equal(guard(t.nonce, t.at, now + 2000), false); // schon verbraucht
  const old = makeTakeover(key, id, 'g', now);
  assert.equal(makeReplayGuard()(old.nonce, old.at, now + TAKEOVER_SKEW_MS + 1), false); // zu alt
  const future = makeTakeover(key, id, 'g', now + TAKEOVER_SKEW_MS + 5);
  assert.equal(makeReplayGuard()(future.nonce, future.at, now), false); // aus der Zukunft
  assert.equal(makeReplayGuard()(t.nonce, 'x' as any, now), false);
  // Speicher bleibt begrenzt: nach vielen Nachrichten wird der älteste Merker vergessen, die Frische schützt weiter
  const g2 = makeReplayGuard(3);
  const ns = [1, 2, 3, 4].map((i) => 'n' + i);
  for (const n of ns) assert.equal(g2(n, now, now), true);
  assert.equal(g2('n4', now, now), false);
});

await test('Netz: neues Gerät übernimmt den Sitz, der Gegner wechselt, das alte Gerät wird abgelöst', async () => {
  const channels = new Map<string, Set<any>>();
  class MockBC {
    closed = false;
    onmessage: ((ev: { data: any }) => void) | null = null;
    name: string;
    constructor(name: string) { this.name = name; (channels.get(name) ?? channels.set(name, new Set()).get(name)!).add(this); }
    postMessage(data: any) {
      const snap = JSON.parse(JSON.stringify(data));
      for (const p of [...(channels.get(this.name) ?? [])]) if (p !== this) deliver(() => !p.closed && p.onmessage?.({ data: snap }));
    }
    close() { this.closed = true; channels.get(this.name)?.delete(this); }
  }
  const orig = { bc: (globalThis as any).BroadcastChannel, loc: (globalThis as any).location };
  (globalThis as any).BroadcastChannel = MockBC;
  (globalThis as any).location = { search: '?net=local' };  try {
    const key = sha256Sync('hk');
    const match = makeNonce();
    const gotB: string[] = [];
    const a = await connect('room9'); // altes Gerät (Gast)
    const b = await connect('room9'); // Gegner (Gastgeber)
    b.on('act', (d) => gotB.push('act:' + d.from));
    await drain();
    assert.equal(a.peerCount, 1);
    a.send('act', { from: 'A' });
    await drain();
    assert.deepEqual(gotB, ['act:A']);

    // Gegner übernimmt takeover nur mit gültigem Beweis und wechselt dann den aktiven Peer
    let aSilenced = false;
    a.onAny('takeover', (d) => { if (checkTakeover(key, match, d) === 'g') { aSilenced = true; a.leave(); } });
    let bJoins = 0;
    b.onJoin = () => bJoins++;
    b.onAny('takeover', (d, peerId) => { if (checkTakeover(key, match, d) === 'g') b.switchTo(peerId); });

    const c = await connect('room9'); // neues Gerät mit demselben Sitz
    let cJoins = 0;
    c.onJoin = () => cJoins++;
    const gotC: string[] = [];
    c.on('hello', (d) => gotC.push('hello:' + d.n));
    await drain();
    const forged = { match, seat: 'g', nonce: makeNonce(), proof: sha256Sync('x') };
    c.sendAll('takeover', forged);
    await drain();
    assert.equal(aSilenced, false);
    assert.equal(bJoins, 0);

    c.sendAll('takeover', makeTakeover(key, match, 'g'));
    await drain();
    assert.equal(aSilenced, true);
    assert.equal(a.closed, true);
    assert.equal(bJoins, 1);
    assert.equal(cJoins, 1);
    c.send('act', { from: 'C' });
    b.send('hello', { n: 7 });
    await drain();
    assert.deepEqual(gotB, ['act:A', 'act:C']);
    assert.deepEqual(gotC, ['hello:7']);
    c.leave();
    b.leave();
  } finally {
    (globalThis as any).BroadcastChannel = orig.bc;
    (globalThis as any).location = orig.loc;
  }
});

// ---------- storage.ts ----------

await test('storage-Wrapper lesen/schreiben sicher und fangen Speicherfehler ab', () => {
  const origLS = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const origSS = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

  const mkMem = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      setItem: (k: string, v: string) => void m.set(k, String(v)),
      removeItem: (k: string) => void m.delete(k),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() { return m.size; },
    };
  };

  try {
    Object.defineProperty(globalThis, 'localStorage', { value: mkMem(), configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: mkMem(), configurable: true });

    assert.equal(readText('k', 'def'), 'def');
    assert.equal(writeText('k', 'hello'), true);
    assert.equal(readText('k', 'def'), 'hello');

    assert.equal(writeJson('lo', { evo: 'n', hero: 'b', champ: 'k' }), true);
    assert.deepEqual(readJson('lo', NONE, sanitizeLoadout), { evo: 'n', hero: 'b', champ: 'k' });

    // Defektes JSON liefert Fallback
    writeText('bad', '{not-json');
    assert.deepEqual(readJson('bad', NONE, sanitizeLoadout), NONE);

    // Präfix-Suche und Entfernen
    writeText('s27:match:abc:h', '{}');
    writeText('s27:match:abc:g', '{}');
    assert.deepEqual(keysWithPrefix('s27:match:').sort(), ['s27:match:abc:g', 's27:match:abc:h']);
    removeKey('s27:match:abc:h');
    assert.deepEqual(keysWithPrefix('s27:match:'), ['s27:match:abc:g']);

    // sessionStorage
    assert.equal(readSession('host'), null);
    assert.equal(writeSession('host', '1'), true);
    assert.equal(readSession('host'), '1');

    // Safari-Privatmodus / SecurityError / QuotaExceededError
    const broken = {
      getItem() { throw new Error('SecurityError'); },
      setItem() { throw new Error('QuotaExceededError'); },
    };
    Object.defineProperty(globalThis, 'localStorage', { value: broken, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: broken, configurable: true });

    assert.equal(readText('k', 'fallback'), 'fallback');
    assert.equal(writeText('k', 'v'), false);
    assert.deepEqual(readJson('lo', NONE, sanitizeLoadout), NONE);
    assert.equal(writeJson('lo', NONE), false);
    assert.equal(readSession('host'), null);
    assert.equal(writeSession('host', '1'), false);
    assert.deepEqual(keysWithPrefix('s27:'), []);
    assert.doesNotThrow(() => removeKey('k'));
  } finally {
    if (origLS) Object.defineProperty(globalThis, 'localStorage', origLS);
    else delete (globalThis as any).localStorage;
    if (origSS) Object.defineProperty(globalThis, 'sessionStorage', origSS);
    else delete (globalThis as any).sessionStorage;
  }
});

await test('matchStart: Seiten nach Gastgeberfarbe, Spiegel aus beiden Nonces, Schlüssel und 960 hängen an der Nonce-Reihenfolge', () => {
  const hLo: Loadout = { evo: 'n', hero: 'b', champ: 'q' }, gLo: Loadout = { evo: 'r', hero: 'p', champ: 'k' };
  const h = { name: 'Hanna', loadout: hLo, nonce: 'a'.repeat(32) }, g = { name: 'Gus', loadout: gLo, nonce: 'b'.repeat(32) };
  const free = matchStart({ matchId: 'm1', hostColor: 'b', host: h, guest: g, mirror: false, c960: false });
  assert.deepEqual(free.start, { w: { name: 'Gus', loadout: gLo }, b: { name: 'Hanna', loadout: hLo }, hostColor: 'b' });
  assert.equal(free.key.length, 64);
  const swapped = matchStart({ matchId: 'm1', hostColor: 'b', host: { ...h, nonce: g.nonce }, guest: { ...g, nonce: h.nonce }, mirror: false, c960: false });
  assert.notEqual(swapped.key, free.key);
  const mir = matchStart({ matchId: 'm1', hostColor: 'w', host: h, guest: g, mirror: true, c960: true });
  assert.deepEqual(mir.start.w.loadout, mir.start.b.loadout);
  assert.equal(mir.start.w.name, 'Hanna');
  assert.equal(mir.key, free.key, 'Schlüssel hängt nicht an Format oder Farbe');
  assert.ok(Number.isInteger(mir.start.p960) && mir.start.p960! >= 0 && mir.start.p960! < 960);
  const many = new Set(Array.from({ length: 12 }, (_, i) => matchStart({ matchId: 'm', hostColor: 'w', host: { ...h, nonce: String(i).padStart(32, 'x') }, guest: g, mirror: true, c960: true }).start.p960));
  assert.ok(many.size > 1, '960 hängt an den Nonces');
  assert.equal(free.start.p960, undefined);
});

console.log(count + ' Net/Protocol-Tests bestanden');
