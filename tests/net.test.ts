// Tests für Netzwerk, Protokoll und Speicher: node --no-warnings tests/net.test.ts
import assert from 'node:assert/strict';
import { newGame, play, sanitizeLoadout, type Action, type Loadout } from '../src/core/chess.ts';
import { connect, newRoomCode, parseRoom } from '../src/net.ts';
import {
  cleanName,
  commitLoadout,
  makeNonce,
  replaySync,
  sha256Sync,
  validateRemoteAct,
  verifyCommit,
} from '../src/lib/protocol.ts';
import {
  readJson,
  readSession,
  readText,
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
    assert.deepEqual(resignOk.next.result, { winner: 'w', reason: 'Schwarz gibt auf' });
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
  assert.deepEqual(synced.state.result, { winner: 'w', reason: 'Schwarz gibt auf' });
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
      setTimeout(() => {
        for (const p of peers) {
          if (p !== this && !p.closed && p.onmessage) p.onmessage({ data: snapshot });
        }
      }, 0);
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

  const flush = () => new Promise<void>((r) => setTimeout(r, 20));

  try {
    let aJoins = 0, aLeaves = 0, bJoins = 0;
    const aMsgs: any[] = [];
    const a = await connect('room42');
    a.onJoin = () => aJoins++;
    a.onLeave = () => aLeaves++;
    a.on('ping', (d) => aMsgs.push(d));

    const b = await connect('room42');
    b.onJoin = () => bJoins++;

    await flush();
    assert.equal(a.peerCount, 1);
    assert.equal(b.peerCount, 1);
    assert.equal(aJoins, 1);
    assert.equal(bJoins, 1);
    assert.equal(pagehideListeners.size, 2);

    b.send('ping', { n: 1 });
    await flush();
    assert.deepEqual(aMsgs, [{ n: 1 }]);

    // 3. Peer tritt bei und verlässt wieder -> darf A & B nicht stören
    const c = await connect('room42');
    await flush();
    c.send('ping', { n: 999 });
    await flush();
    assert.deepEqual(aMsgs, [{ n: 1 }]);
    assert.equal(aJoins, 1);
    c.leave();
    await flush();
    assert.equal(aLeaves, 0);
    assert.equal(a.peerCount, 1);

    // Aktiver Peer B verlässt -> A bemerkt es
    b.leave();
    await flush();
    assert.equal(aLeaves, 1);
    assert.equal(a.peerCount, 0);
    assert.equal(pagehideListeners.size, 1);

    // Doppeltes leave() darf nicht werfen; Nachrichten danach werden ignoriert
    a.leave();
    a.leave();
    b.leave();
    assert.equal(a.closed, true);
    assert.equal(pagehideListeners.size, 0);
    assert.doesNotThrow(() => a.send('ping', { n: 2 }));
  } finally {
    (globalThis as any).BroadcastChannel = origBC;
    (globalThis as any).location = origLoc;
    (globalThis as any).addEventListener = origAdd;
    (globalThis as any).removeEventListener = origRem;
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
  } finally {
    if (origLS) Object.defineProperty(globalThis, 'localStorage', origLS);
    else delete (globalThis as any).localStorage;
    if (origSS) Object.defineProperty(globalThis, 'sessionStorage', origSS);
    else delete (globalThis as any).sessionStorage;
  }
});

console.log(count + ' Net/Protocol-Tests bestanden');
