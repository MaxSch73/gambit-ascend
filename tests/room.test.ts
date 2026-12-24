// Szenario-Tests für den Raum (src/lib/room.ts): zwei oder drei Instanzen über ein nachgebautes BroadcastChannel,
// Oberfläche als einfaches Objekt, Spielaktionen mit echter chess.ts. node --no-warnings tests/room.test.ts
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { newGame, type Action, type Color, type Kind, type Loadout } from '../src/core/chess.ts';
import { draftOptions, draftProgress, type DraftSlot } from '../src/lib/modes.ts';
import { createDraw } from '../src/lib/draw.ts';
import { onlineDraftStep } from '../src/lib/onlineDraft.ts';
import { commitLoadout, makeNonce, parseMatchRecord, seatProof, type MatchRecord } from '../src/lib/protocol.ts';
import { createRankedLog, NO_LOG, type RankedLog } from '../src/lib/rankedLog.ts';
import { newKeyPair, parseSeatKeys, recordText, signText } from '../src/core/ranked.ts';
import { submit } from '../src/core/rankedFlow.ts';
import { memoryDb } from './rankedMemory.ts';
import type { RankedDb } from '../src/core/rankedFlow.ts';
import { decodeHandover, encodeHandover, makeTakeover } from '../src/lib/handover.ts';
import { recKey, writeJson } from '../src/lib/storage.ts';
import { clockRemaining, createClock, P2P_CLOCK_TOLERANCE_MS } from '../src/lib/clock.ts';
import { connect, type Net } from '../src/net.ts';
import { leaveRoom, saveRecord, type LeaveView } from '../src/lib/onlineRecord.ts';
import { connErrorKey, createRoom, type RankedPort, type Room, type RoomOpts, type RoomView, type TakeoverClaim } from '../src/lib/room.ts';
import { forfeitPending, resolveHostColor } from '../src/lib/matchRules.ts';
import { createMatch, type MatchPort } from '../src/lib/match.ts';

// ---------- Umgebung: lokales Netz und Speicher wie im Browser mit ?net=local ----------
const channels = new Map<string, Set<MockBC>>();
/** Sieht jede Nachricht auf dem Weg: `undefined` lässt sie durch, eine Liste ersetzt sie (leer: geht verloren). */
let tap: ((msg: { from: string; to?: string; type: string; data?: any }) => any[] | void) | null = null;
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
    const out: any[] = tap?.(snapshot) ?? [snapshot];
    const peers = [...(channels.get(this.name) ?? [])];
    for (const msg of out) setTimeout(() => { for (const p of peers) if (p !== this && !p.closed && p.onmessage) p.onmessage({ data: msg }); }, 0);
  }
  close() { this.closed = true; channels.get(this.name)?.delete(this); }
}
const memStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
};
Object.assign(globalThis, {
  BroadcastChannel: MockBC, location: { search: '?net=local' }, localStorage: memStorage(), sessionStorage: memStorage(),
  addEventListener: () => {}, removeEventListener: () => {},
});

// ---------- Hilfen ----------
let count = 0;
const test = async (name: string, fn: () => Promise<void>) => { tap = null; await fn(); count++; console.log('ok ' + name); };
// Die Uhr (setTimeout, Date) ist gestellt: Zustellungen und Fristen laufen der Reihe nach, egal wie belastet der Rechner ist.
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
let hashing = 0; // Commitments rechnen echt asynchron, solange bleibt die Uhr stehen
const digest = crypto.subtle.digest.bind(crypto.subtle);
crypto.subtle.digest = async (...a) => { hashing++; try { return await digest(...a); } finally { hashing--; } };
for (const name of ['sign', 'verify', 'importKey'] as const) {
  const real = (crypto.subtle[name] as (...a: unknown[]) => Promise<unknown>).bind(crypto.subtle);
  (crypto.subtle as any)[name] = async (...a: unknown[]) => { hashing++; try { return await real(...a); } finally { hashing--; } };
}
/** Ein Schritt: offene Promises durchlassen, dann die Uhr um `ms` vorstellen, wenn nichts mehr rechnet. */
async function step(ms = 1) {
  await new Promise((r) => setImmediate(r));
  if (!hashing) mock.timers.tick(ms);
}
async function until(cond: () => unknown, what: string) {
  const end = Date.now() + 60_000; // gestellte Zeit, keine Laufzeitgrenze
  while (!cond()) {
    if (Date.now() > end) throw new Error('Zeitüberschreitung: ' + what);
    await step();
  }
}
/** `ms` gestellte Zeit vergehen lassen. */
async function pause(ms = 30) {
  for (const end = Date.now() + ms; Date.now() < end; ) await step();
}

const L1: Loadout = { evo: 'p', hero: 'n', champ: 'q' };
const L2: Loadout = { evo: 'b', hero: 'r', champ: 'k' };
const L3: Loadout = { evo: 'n', hero: 'b', champ: 'q' };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
let roomNo = 0;
const newCode = () => 'room-test-' + ++roomNo;

function makeView(name: string, loadout: Loadout): LeaveView & MatchPort {
  return {
    loadout, name, tr: { defaultPlayer: 'Spieler', defaultOpponent: 'Gegner' }, room: '', isHost: false, screen: 'home',
    onlineFormat: 'free', onlineTc: 'none', c960: false, hostColorPref: 'random', game: null, clock: null, drawOffer: 'none', draftSession: null,
    ranked: null, emotesMuted: false, watchers: 0, disconnectedAt: null, peerConnected: false, peerGone: false, peerName: null,
    peerCommit: null, starting: false, draftAborted: false, netErrorKey: null, netKind: null, handedOver: false,
    clockNow: 0, reactions: {}, reactionTimers: { w: undefined, b: undefined }, hideResult: false, flipped: false,
  } as unknown as LeaveView & MatchPort;
}
const unranked = { log: () => NO_LOG, rankedLog: () => null, rankedOn: () => false, makeRTake: async () => null, checkRTake: async () => null } as unknown as RankedPort;

/** Raum mit echter Partie-Sitzung (match.ts) wie in der App, nur ohne Bot und Svelte. */
function wire(v: ReturnType<typeof makeView>, ranked: RankedPort, opts: Omit<RoomOpts, 'view' | 'game' | 'ranked'>) {
  let room: Room;
  /** Eigene Verbindung dieses Geräts (in der App `navigator.onLine`). */
  const device = { offline: false };
  const match = createMatch({
    view: v, ranked, cancelBot() {}, canSend: () => room.canSend(), latency: () => room.latency(),
    offline: () => device.offline, alive: () => saveRecord(v),
    send: { act: (id, p) => room.send.act(id, p), flag: (id, c) => room.send.flag(id, c) },
  });
  const reactions: [Color, string][] = [];
  room = createRoom({ ...opts, view: v, game: { ...match, showReaction: (c, id) => { reactions.push([c, id]); } }, ranked });
  const draw = createDraw({ view: v, matchView: match.view, log: ranked.log, finish: match.finish, send: room.send });
  const draftStep = (phase: 'ban' | 'pick', slot: DraftSlot, kind: Kind | null) =>
    onlineDraftStep({ view: v, send: room.send, finish: room.finishDraft }, phase, slot, kind);
  // Speichern (in der App ein Effekt) und Verlassen: dieselben Funktionen wie in online.svelte.ts
  const save = () => saveRecord(v);
  const leave = () => leaveRoom(v, { room, match, cancelBot() {}, clearHash() {} });
  return { v, room, match, draw, draftStep, reactions, save, leave, device };
}
async function side(code: string, host: boolean, name: string, lo: Loadout, extra: Partial<RoomOpts> = {}, ranked = unranked) {
  const s = wire(makeView(name, lo), ranked, { code, host, compat: 'test', setHash() {}, reopen() {}, admitMs: 400, startMs: 400, busyMs: 150, ...extra });
  await s.room.ready;
  return s;
}
type Side = Awaited<ReturnType<typeof side>>;
/** Was für diese Seite gerade im Gerätespeicher steht. */
const stored = (p: Side): MatchRecord => JSON.parse(localStorage.getItem(recKey(p.v.room, p.v.isHost))!);

async function lobby(code = newCode(), ranked = unranked) {
  const A = await side(code, true, 'Anna', L1, {}, ranked);
  const B = await side(code, false, 'Ben', L2, {}, ranked);
  await until(() => A.v.peerConnected && B.v.peerConnected && A.v.peerCommit && B.v.peerCommit, 'Lobby verbunden');
  await pause();
  return { code, A, B };
}
async function started(format: 'free' | 'mirror' = 'free', tc: RoomView['onlineTc'] = 'none') {
  const r = await lobby();
  r.A.v.onlineFormat = format;
  r.A.v.onlineTc = tc;
  r.A.room.hostStart('w');
  await until(() => r.A.v.game && r.B.v.game, 'Partie begonnen');
  return r;
}
/** Eigener Zug über die Partie-Sitzung, wie Brett und Bot in der App. */
const move = (p: Side, a: Action) => p.match.own(a);

// ---------- Szenarien ----------
await test('Dritte Person: liest „Raum ist voll“, die beiden bleiben verbunden', async () => {
  const { code, A, B } = await lobby();
  const C = await side(code, false, 'Cem', L3);
  await until(() => C.v.netErrorKey === 'roomBusy', 'Raum voll');
  await pause();
  assert.equal(C.v.peerConnected, false);
  assert.ok(A.v.peerConnected && B.v.peerConnected);
  assert.equal(A.v.netErrorKey, null);
  assert.equal(B.v.netErrorKey, null);
  A.room.close(); B.room.close(); C.room.close();
});

await test('Volle-Raum-Meldung: wer schon eine Partie hat, ignoriert sie', async () => {
  const { code, A, B } = await started();
  B.room.close();
  await until(() => A.v.peerGone, 'Gast weg');
  const X: Net = await connect(code);
  await pause();
  X.send('busy', {});
  X.sendAll('busy', {});
  await pause(250);
  assert.notEqual(A.v.netErrorKey, 'roomBusy');
  X.leave(); A.room.close();
});

await test('Volle-Raum-Meldung: in der Lobby erst nach kurzer Frist, und gar nicht, wenn die Verbindung doch zustande kommt', async () => {
  const code = newCode();
  const G = await side(code, false, 'Ben', L2);
  const X: Net = await connect(code);
  await pause();
  X.sendAll('busy', {});
  await pause();
  assert.equal(G.v.netErrorKey, null, 'noch nicht');
  X.send('hello', { v: 'test', name: 'Anna', commit: 'c'.repeat(64), chal: makeNonce(), match: null, host: true });
  await until(() => G.v.peerConnected, 'verbunden');
  await pause(250);
  assert.equal(G.v.netErrorKey, null);
  X.leave(); G.room.close();
});

await test('Fehler beim Verbinden: eine gescheiterte Direktverbindung wird als solche benannt', async () => {
  assert.equal(connErrorKey({ code: 'peer-connect-failed' }), 'directFailed');
  assert.equal(connErrorKey({ code: 'handshake-failed' }), 'directFailed');
  assert.equal(connErrorKey({ code: 'relay-trying' }), 'relayTrying');
  assert.equal(connErrorKey({ code: 'relay-failed' }), 'connProblem');
  assert.equal(connErrorKey(new Error('x')), 'connProblem');
});

await test('Lobby: beide verbunden, Einstellungen des Gastgebers kommen beim Gast an', async () => {
  const { A, B } = await lobby();
  assert.equal(A.v.peerName, 'Ben');
  assert.equal(B.v.peerName, 'Anna');
  A.v.onlineFormat = 'mirror';
  A.v.c960 = true;
  A.room.lobbyCfg();
  await until(() => B.v.onlineFormat === 'mirror' && B.v.c960, 'lobby-cfg');
  A.room.close(); B.room.close();
});

await test('Freie Wahl: beide beginnen dieselbe Partie mit demselben Schlüssel und den gewählten Karten', async () => {
  const { A, B } = await started('free');
  assert.deepEqual(A.v.game!.start, B.v.game!.start);
  assert.equal(A.v.game!.key, B.v.game!.key);
  assert.equal(A.v.game!.me, 'w');
  assert.equal(B.v.game!.me, 'b');
  assert.deepEqual(A.v.game!.start!.w.loadout, L1);
  assert.deepEqual(A.v.game!.start!.b.loadout, L2);
  A.room.close(); B.room.close();
});

await test('Zufallsfarbe: der Gastgeber würfelt, der Gast bekommt die andere Farbe', async () => {
  for (const [rnd, host, guest] of [[0.1, 'w', 'b'], [0.9, 'b', 'w']] as const) {
    const { A, B } = await lobby();
    A.room.hostStart(resolveHostColor('random', rnd));
    await until(() => A.v.game && B.v.game, 'Partie begonnen');
    assert.equal(A.v.game!.me, host);
    assert.equal(B.v.game!.me, guest);
    assert.deepEqual(A.v.game!.start, B.v.game!.start);
    A.room.close(); B.room.close();
  }
});

await test('Freie Wahl: nach dem Klick geänderte Karten des Gasts zählen nicht (eingefrorenes Commitment)', async () => {
  const { A, B } = await lobby();
  B.v.loadout = L3;
  B.room.renewNonce();
  await B.room.hello(); // neues Commitment ist unterwegs, beim Gastgeber aber noch nicht verarbeitet
  A.room.hostStart('w');
  await until(() => A.v.game && B.v.game, 'Partie begonnen');
  assert.deepEqual(A.v.game!.start!.b.loadout, L2);
  assert.deepEqual(B.v.game!.start, A.v.game!.start);
  A.room.close(); B.room.close();
});

await test('Spiegelpartie: beide Seiten mit denselben gewürfelten Karten', async () => {
  const { A, B } = await started('mirror');
  assert.deepEqual(A.v.game!.start!.w.loadout, A.v.game!.start!.b.loadout);
  assert.deepEqual(A.v.game!.start, B.v.game!.start);
  A.room.close(); B.room.close();
});

await test('Gefälschtes Aufdecken: Karten passen nicht zum Commitment -> reveal-err, keine Partie', async () => {
  const code = newCode();
  const B = await side(code, false, 'Ben', L2);
  const X: Net = await connect(code);
  let bCommit = '';
  const errs: any[] = [];
  X.on('hello', (d) => { bCommit = d.commit; });
  X.on('reveal-err', (d) => errs.push(d));
  const nX = makeNonce();
  X.onJoin = () => {};
  await until(() => bCommit, 'hello vom Gast');
  X.send('hello', { v: 'test', name: 'X', commit: await commitLoadout(L1, nX), chal: makeNonce(), match: null });
  await until(() => B.v.peerConnected, 'Gast sieht X');
  X.send('reveal-req', { matchId: makeNonce(), hostColor: 'w', name: 'X', loadout: L3, nonce: nX, expect: bCommit, format: 'free', tc: 'none' });
  await until(() => errs.length, 'reveal-err');
  assert.equal(errs[0].reason, 'commit-mismatch');
  assert.equal(B.v.netErrorKey, 'hostCommitMismatch');
  assert.equal(B.v.game, null);
  X.leave(); B.room.close();
});

await test('Züge: Zug des Gastgebers kommt an, Zug außer der Reihe wird verworfen', async () => {
  const { A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  A.room.send.act(A.v.game!.id!, { ply: 1, a: mv('d2d4') }); // Weiß ist nicht am Zug
  await pause();
  assert.equal(B.v.game!.actions.length, 1);
  move(B, mv('e7e5'));
  await until(() => A.v.game!.actions.length === 2, 'Antwort beim Gastgeber');
  assert.deepEqual(A.v.game!.s, B.v.game!.s);
  A.room.close(); B.room.close();
});

await test('Uhr: Zug des Gegners nach Ablauf seiner Zeit beendet die Partie auf Zeit statt sie mit stehender Uhr hängen zu lassen (Regression)', async () => {
  const { A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  // Beim Gastgeber läuft die Uhr von Schwarz, und die Zeit ist schon vorbei
  const now = Date.now();
  A.v.clock = { ...createClock('3+0', now - 200_000), running: true, active: 'b', lastTick: now - 200_000 };
  move(B, mv('e7e5'));
  await until(() => A.v.game!.s.result, 'Partie beim Gastgeber entschieden');
  assert.deepEqual(A.v.game!.s.result, { winner: 'w', reason: 'timeout' });
  assert.equal(A.v.game!.actions.length, 1, 'Zug nach Ablauf zählt nicht');
  assert.equal(A.v.clock!.flagged, 'b');
  A.room.close(); B.room.close();
});

await test('Wiederaufnahme: Gast verbindet sich mit gespeicherter Partie neu und holt fehlende Züge nach', async () => {
  const { code, A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  move(B, mv('e7e5'));
  await until(() => A.v.game!.actions.length === 2, 'Antwort beim Gastgeber');
  B.save();
  B.room.close();
  await until(() => A.v.peerGone, 'Gastgeber merkt Abgang');
  assert.equal(A.room.canSend(), false);
  move(A, mv('g1f3')); // nur lokal beim Gastgeber: Gast ist weg
  assert.equal(A.v.game!.actions.length, 3);
  const B2 = await side(code, false, 'Ben', L2);
  assert.equal(B2.v.game!.actions.length, 2, 'gespeicherter Stand');
  await until(() => B2.v.game!.actions.length === 3 && A.v.peerConnected && B2.v.peerConnected, 'catchup nach resume');
  assert.equal(A.room.canSend(), true);
  assert.deepEqual(B2.v.game!.s, A.v.game!.s);
  A.room.close(); B2.room.close();
});

await test('Verlassen: Anzeige leer, der Gegner merkt den Abgang, der gespeicherte Stand bleibt', async () => {
  const { A, B } = await started('free', '5+0');
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  B.save();
  const key = recKey(B.v.room, false);
  B.leave();
  assert.deepEqual([B.v.screen, B.v.room, B.v.game, B.v.clock, B.v.peerConnected], ['home', '', null, null, false]);
  B.save();
  assert.equal(JSON.parse(localStorage.getItem(key)!).actions.length, 1);
  await until(() => A.v.peerGone && A.v.disconnectedAt !== null, 'Gastgeber merkt Abgang');
  A.room.close();
});

/** Gast geht mit gespeichertem Stand, Gastgeber zieht allein `solo`, Gast kommt wieder und holt nach. */
async function rejoinAfter(code: string, A: Side, B: Side, solo: string[]) {
  B.save();
  B.room.close();
  await until(() => A.v.peerGone, 'Gastgeber merkt Abgang');
  for (const u of solo) move(A, mv(u));
  const B2 = await side(code, false, 'Ben', L2);
  await until(() => B2.v.game!.actions.length === A.v.game!.actions.length && B2.v.peerConnected, 'catchup nach resume');
  return B2;
}

await test('Uhr nach dem Nachholen: die Uhr des Gasts läuft, nicht weiter die des Gastgebers (Regression)', async () => {
  const { code, A, B } = await started('free', '5+0');
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  move(B, mv('e7e5'));
  await until(() => A.v.game!.actions.length === 2, 'Antwort beim Gastgeber');
  const B2 = await rejoinAfter(code, A, B, ['g1f3']);
  assert.equal(B2.v.game!.s.turn, 'b');
  assert.equal(B2.v.clock!.active, 'b', 'Uhr folgt dem nachgeholten Zug');
  assert.equal(B2.v.clock!.running, true);
  A.room.close(); B2.room.close();
});

await test('Nachholen mit Matt: Gast sieht das Ergebnis, seine Uhr steht', async () => {
  const { code, A, B } = await started('free', '5+0');
  for (const [p, u] of [[A, 'e2e4'], [B, 'e7e5'], [A, 'f1c4'], [B, 'b8c6'], [A, 'd1h5'], [B, 'g8f6']] as const) {
    const n = A.v.game!.actions.length + 1;
    move(p, mv(u));
    await until(() => A.v.game!.actions.length === n && B.v.game!.actions.length === n, 'Zug ' + u);
  }
  const B2 = await rejoinAfter(code, A, B, ['h5f7']);
  assert.deepEqual(B2.v.game!.s.result, { winner: 'w', reason: 'mate' });
  assert.equal(B2.v.clock!.running, false);
  A.room.close(); B2.room.close();
});

await test('Flagge online: Takt beim Gastgeber beendet die Partie, der Gast nimmt die Flagge nur innerhalb der Toleranz an', async () => {
  for (const inTolerance of [true, false]) {
    const { A, B } = await started('free', '3+0');
    move(A, mv('e2e4'));
    await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
    const now = Date.now();
    const expired = { ...createClock('3+0', now - 200_000), running: true, active: 'b' as Color, lastTick: now - 200_000 };
    A.v.clock = expired;
    B.v.clock = inTolerance ? expired : { ...createClock('3+0', now), running: true, active: 'b' as Color, lastTick: now };
    A.match.tick(Date.now());
    assert.deepEqual(A.v.game!.s.result, { winner: 'w', reason: 'timeout' });
    if (inTolerance) await until(() => B.v.game!.s.result, 'Flagge beim Gast');
    else await pause(60);
    assert.deepEqual(B.v.game!.s.result, inTolerance ? { winner: 'w', reason: 'timeout' } : null);
    A.room.close(); B.room.close();
  }
});

/** Schwarz ist am Zug und hatte 1 s; beim Gast sind davon `onB` ms vergangen, beim Gastgeber (Laufzeit) `onA`. */
async function zeitnot(tc: RoomView['onlineTc'], onA: number, onB: number) {
  const r = await started('free', tc);
  move(r.A, mv('e2e4'));
  await until(() => r.B.v.game!.actions.length === 1, 'Zug beim Gast');
  const now = Date.now();
  for (const [p, ago] of [[r.A, onA], [r.B, onB]] as const) p.v.clock = { ...p.v.clock!, ms: { ...p.v.clock!.ms, b: 1_000 }, lastTick: now - ago };
  return r;
}

await test('Zeitnot: Zug in letzter Sekunde zählt auf beiden Seiten, auch wenn er nach Ablauf ankommt', async () => {
  for (const tc of ['3+0', '5+3', '10+5', '15+10'] as const) {
    for (const ticked of [true, false]) {
      const { A, B } = await zeitnot(tc, 1_500, 500);
      if (ticked) A.match.tick(Date.now());
      move(B, mv('e7e5'));
      await until(() => A.v.game!.actions.length === 2 || A.v.game!.s.result, 'Zug oder Ergebnis beim Gastgeber');
      await pause();
      assert.deepEqual([A.v.game!.s.result, B.v.game!.s.result], [null, null], tc);
      assert.deepEqual(A.v.game!.s, B.v.game!.s, tc);
      A.room.close(); B.room.close();
    }
  }
});

await test('Zeitnot: nachgeholter Zug in letzter Sekunde zählt ebenso', async () => {
  const { A, B } = await zeitnot('10+5', 1_500, 500);
  A.match.catchup([mv('e7e5')]);
  assert.equal(A.v.game!.s.result, null);
  assert.equal(A.v.game!.actions.length, 2);
  A.room.close(); B.room.close();
});

await test('Zeitablauf: wer am Zug ist, stellt ihn sofort fest, beide haben dasselbe Ergebnis', async () => {
  const { A, B } = await zeitnot('10+5', 1_100, 1_000);
  B.match.tick(Date.now());
  assert.deepEqual(B.v.game!.s.result, { winner: 'w', reason: 'timeout' });
  await until(() => A.v.game!.s.result, 'Flagge beim Gastgeber');
  assert.deepEqual(A.v.game!.s.result, B.v.game!.s.result);
  A.room.close(); B.room.close();
});

await test('Zeitablauf: wer nicht mehr antwortet, verliert nach der Frist trotzdem', async () => {
  const { A, B } = await zeitnot('15+10', 1_100, 1_100);
  B.room.close();
  const now = Date.now();
  A.match.tick(now);
  assert.equal(A.v.game!.s.result, null, 'Frist läuft noch');
  A.match.tick(now + P2P_CLOCK_TOLERANCE_MS);
  assert.deepEqual(A.v.game!.s.result, { winner: 'w', reason: 'timeout' });
  A.room.close();
});

await test('Remis: Angebot kommt an, Annahme beendet die Partie auf beiden Seiten', async () => {
  const { A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  A.draw.offer();
  assert.equal(A.v.drawOffer, 'outgoing');
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  B.draw.reply(true);
  assert.equal(B.v.drawOffer, 'accepted', 'der Anbietende bestätigt');
  await until(() => B.v.game!.s.result, 'Bestätigung beim Gast');
  assert.equal(B.v.drawOffer, 'none');
  assert.deepEqual(B.v.game!.s.result, { winner: null, reason: 'agreement' });
  await until(() => A.v.game!.s.result, 'Remis beim Gastgeber');
  assert.deepEqual(A.v.game!.s.result, { winner: null, reason: 'agreement' });
  assert.equal(A.v.drawOffer, 'none');
  A.room.close(); B.room.close();
});

await test('Remis: Ablehnung schließt das Angebot, die Partie läuft weiter', async () => {
  const { A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  A.draw.offer();
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  B.draw.reply(false);
  await until(() => A.v.drawOffer === 'none', 'Ablehnung beim Gastgeber');
  assert.equal(A.v.game!.s.result, null);
  assert.equal(B.v.game!.s.result, null);
  A.room.close(); B.room.close();
});

await test('Abgang: nach der Frist gewinnt, wer bleibt (ungewertet)', async () => {
  const { A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  B.room.close();
  await until(() => A.v.peerGone && A.v.disconnectedAt !== null, 'Gastgeber merkt Abgang');
  A.match.tick(A.v.disconnectedAt! + 59_000);
  assert.equal(A.v.game!.s.result, null, 'Frist läuft noch');
  A.match.tick(A.v.disconnectedAt! + 61_000);
  assert.deepEqual(A.v.game!.s.result, { winner: 'w', reason: 'disconnect' });
  A.room.close();
});

await test('Neuer Raum auf derselben Anzeige: keine alte Partie, kein Gegner, keine Übergabe', async () => {
  const { A, B } = await started('free', '5+0');
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  A.room.close(); B.room.close();
  A.v.handedOver = true;
  A.v.netErrorKey = 'handedOver';
  const again = wire(A.v, unranked, { code: newCode(), host: true, compat: 'test', setHash() {}, reopen() {} });
  await again.room.ready;
  assert.equal(A.v.game, null);
  assert.equal(A.v.clock, null);
  assert.equal(A.v.handedOver, false);
  assert.equal(A.v.netErrorKey, null);
  assert.equal(A.v.peerConnected, false);
  again.leave();
});

await test('Eindringling: Peer ohne Sitznachweis in laufender Partie wird nach der Frist mit busy abgewiesen', async () => {
  const { code, A, B } = await started();
  B.room.close();
  await until(() => A.v.peerGone, 'Gast weg');
  const C: Net = await connect(code);
  let busy = false;
  C.on('busy', () => (busy = true));
  C.onJoin = () => C.send('hello', { v: 'test', name: 'C', commit: 'c'.repeat(64), chal: makeNonce(), match: null });
  await until(() => busy, 'busy an den Eindringling');
  assert.equal(A.v.netErrorKey, 'intruder');
  assert.equal(A.v.peerConnected, false);
  C.leave(); A.room.close();
});

await test('Übergabe-Link: neues Gerät mit Partieschlüssel löst das alte ab, Gegner spielt mit dem neuen weiter', async () => {
  const { code, A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  A.save();
  const g = A.v.game!;
  const claim: TakeoverClaim = { key: g.key!, id: g.id!, seat: 'h', until: Date.now() + 30_000 };
  const A2 = await side(code, true, 'Anna', L1, { takeover: claim });
  await until(() => A.v.handedOver, 'altes Gerät abgelöst');
  assert.equal(A.v.netErrorKey, 'handedOver');
  await until(() => A2.v.peerConnected && B.v.peerConnected, 'Gast mit neuem Gerät verbunden');
  move(B, mv('e7e5'));
  await until(() => A2.v.game!.actions.length === 2, 'Zug kommt beim neuen Gerät an');
  assert.equal(A.v.game!.actions.length, 1, 'altes Gerät bekommt nichts mehr');
  localStorage.removeItem(recKey(code, true));
  A.save();
  assert.equal(localStorage.getItem(recKey(code, true)), null, 'altes Gerät speichert nicht mehr');
  A2.save();
  assert.equal(stored(A2).actions.length, 2, 'das neue schon');
  A2.room.close(); B.room.close();
});

// Gewertete Partie: Server-Schlüssel und Signaturen sind nachgebaut. Ein `rtake` gilt, wenn seine Signatur "ok:<Schlüssel>" lautet;
// die Signaturprüfung selbst testen tests/ranked.test.ts und tests/rankedLog.test.ts.
const MATCH = 'ranked-match';
function rankedPort(v: RoomView, trusted = true): RankedPort {
  return {
    log: () => NO_LOG,
    rankedLog: () => ({ ...NO_LOG, trusted: async () => trusted }),
    rankedOn: () => true,
    makeRTake: async () => v.ranked?.key
      ? { match: MATCH, seat: v.ranked.color, nonce: makeNonce(), at: Date.now(), sig: 'ok:' + v.ranked.key.pub, game: v.game?.id ?? null }
      : null,
    checkRTake: async (d: any) => (typeof d?.sig === 'string' && d.sig.startsWith('ok:') ? { seat: d.seat, key: d.sig.slice(3) } : null),
  } as unknown as RankedPort;
}
async function rankedSide(code: string, host: boolean, name: string, color: Color, pub: string,
  o: { resuming?: boolean; trusted?: boolean; rtakeUntil?: number; reopen?: () => void } = {}) {
  const v = makeView(name, host ? L1 : L2);
  v.ranked = { id: MATCH, color, key: { pub, priv: null }, resuming: !!o.resuming, gameId: o.resuming ? undefined : null } as unknown as RoomView['ranked'];
  const s = wire(v, rankedPort(v, o.trusted ?? true), {
    code, host, compat: 'test', setHash() {}, reopen: o.reopen ?? (() => {}), rtakeUntil: o.rtakeUntil, admitMs: 400, startMs: 400,
  });
  await s.room.ready;
  if (!o.resuming && v.game) v.ranked = { ...v.ranked!, gameId: v.game.id };
  return s;
}
/** Laufende gewertete Partie: Anna (Weiß, Gastgeberin) und Ben, beide mit einem gespeicherten Stand nach 1. e4 e5. */
async function rankedStarted() {
  const { code, A, B } = await started();
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  move(B, mv('e7e5'));
  await until(() => A.v.game!.actions.length === 2, 'Antwort beim Gastgeber');
  A.save();
  B.save();
  A.room.close(); B.room.close();
  const RA = await rankedSide(code, true, 'Anna', 'w', 'anna-alt');
  const RB = await rankedSide(code, false, 'Ben', 'b', 'ben');
  await until(() => RA.v.peerConnected && RB.v.peerConnected, 'gewertete Partie wieder verbunden');
  return { code, A: RA, B: RB };
}

await test('Gerätewechsel gewertet: neues Gerät holt den Stand per rrec, löst das alte ab und spielt weiter', async () => {
  const { code, A, B } = await rankedStarted();
  // Neues Gerät ohne gespeicherte Partie (anderer Browser): nur der beim Server registrierte neue Schlüssel
  localStorage.removeItem(recKey(code, true));
  let reopened = false;
  const N = await rankedSide(code, true, 'Anna', 'w', 'anna-neu', { resuming: true, reopen: () => { reopened = true; } });
  assert.equal(N.v.game, null);
  await until(() => reopened, 'rrec angenommen, Raum soll neu öffnen');
  assert.equal(N.v.ranked!.resuming, false);
  assert.equal(N.v.ranked!.gameId, A.v.game!.id);
  N.room.close();
  // Wie online.svelte.ts nach reopen: Raum mit dem gespeicherten Stand neu öffnen und den Sitz beweisen
  const N2 = await rankedSide(code, true, 'Anna', 'w', 'anna-neu', { rtakeUntil: Date.now() + 30_000 });
  assert.equal(N2.v.game!.actions.length, 2, 'Stand aus rrec');
  assert.deepEqual(N2.v.game!.s, B.v.game!.s);
  await until(() => A.v.handedOver, 'altes Gerät abgelöst');
  assert.equal(A.v.netErrorKey, 'handedOver');
  assert.equal(A.v.ranked!.key, undefined, 'altes Gerät signiert nichts mehr');
  await until(() => N2.v.peerConnected && B.v.peerConnected, 'Gegner mit neuem Gerät verbunden');
  move(N2, mv('g1f3'));
  await until(() => B.v.game!.actions.length === 3, 'Zug vom neuen Gerät kommt an');
  move(B, mv('b8c6'));
  await until(() => N2.v.game!.actions.length === 4, 'Antwort kommt beim neuen Gerät an');
  assert.equal(A.v.game!.actions.length, 2, 'altes Gerät bekommt nichts mehr');
  N2.room.close(); B.room.close();
});

await test('Gerätewechsel gewertet: rtake mit falscher Signatur bekommt keinen Stand, rrec ohne gültige Signaturen zählt nicht', async () => {
  const { code, A, B } = await rankedStarted();
  const X: Net = await connect(code);
  const recs: any[] = [];
  X.onAny('rrec', (d) => recs.push(d));
  X.sendAll('rtake', { match: MATCH, seat: 'w', nonce: makeNonce(), at: Date.now(), sig: 'gefälscht', game: null });
  await pause(150);
  assert.equal(recs.length, 0, 'kein Partiestand für fremde Signatur');
  assert.equal(A.v.handedOver, false);
  // Gültiger Sitznachweis, aber der Stand kommt ohne gültige Zugsignaturen an: nicht übernehmen
  localStorage.removeItem(recKey(code, true));
  let reopened = false;
  const N = await rankedSide(code, true, 'Anna', 'w', 'anna-neu', { resuming: true, trusted: false, reopen: () => { reopened = true; } });
  await pause(300);
  assert.equal(reopened, false);
  assert.equal(N.v.ranked!.resuming, true);
  assert.equal(localStorage.getItem(recKey(code, true)), null, 'nichts gespeichert');
  X.leave(); N.room.close(); A.room.close(); B.room.close();
});


// ---------- Gewertet mit Server: Ablauf der Edge Function auf dem Speicher-Adapter, echtes Zugprotokoll ----------
const signKeys = { w: await newKeyPair(), b: await newKeyPair() };
/** Solange gesetzt, erreicht niemand den Server. */
let offline = false;

/** Ein Gerät an der Partie: echter Raum, echtes Zugprotokoll, als Server der Ablauf der Edge Function auf dem
 *  Speicher-Adapter (Prüfsumme und Meldung wie die RPCs in schema.sql). */
async function serverSeat(db: RankedDb, data: ReturnType<typeof memoryDb>['data'], code: string, color: Color, ranked: Partial<NonNullable<RoomView['ranked']>> = {}, extra: Partial<RoomView> = {}) {
  const host = color === 'w';
  const v = Object.assign(makeView(host ? 'Anna' : 'Ben', host ? L1 : L2), extra);
  v.ranked = {
    id: MATCH, color, key: { pub: signKeys[color].pub, priv: signKeys[color].priv }, format: 'free', tc: 'none',
    opponent: { name: host ? 'Ben' : 'Anna', rating: 1200 }, ...ranked,
  } as unknown as RoomView['ranked'];
  const row = () => data.matches[0] as unknown as Record<string, unknown>;
  let s: ReturnType<typeof wire>;
  const log: RankedLog = createRankedLog({
    match: MATCH, color, priv: signKeys[color].priv, pub: signKeys[color].pub, setup: v.ranked!.setup, saved: v.ranked!,
    server: {
      submit: async (m, recs, have) => {
        if (offline) throw new Error('offline');
        data.now = Date.now();
        return (await submit(db, color, m, JSON.parse(JSON.stringify(recs)), Date.now(), have))!;
      },
      keys: async () => ({ w: parseSeatKeys(row().key_w, row().keys_w), b: parseSeatKeys(row().key_b, row().keys_b) }),
      register: async () => {},
      commit: async (_m, commit) => {
        if (row().setup_w || row().setup_b) throw new Error('karten schon gemeldet');
        row()['commit_' + color] = commit;
      },
      report: async (_m, lo, nonce, commit) => {
        if (!row().commit_w || !row().commit_b) throw new Error('prüfsummen fehlen');
        if (commit !== row()['commit_' + color]) throw new Error('andere prüfsumme hinterlegt');
        row()['setup_' + color] ??= { ...lo, nonce };
        row()['setup_at_' + color] ??= new Date().toISOString();
      },
      acts: async () => [], sleep: async () => {}, now: () => Date.now(),
    },
    onChange: (st) => { v.ranked = { ...v.ranked!, ...st }; },
    actions: () => (v.game && v.game.id === v.ranked!.gameId ? v.game.actions : []),
    have: () => (v.game && v.game.id === v.ranked!.gameId ? v.game.s.ply : -1),
    urgent: () => !v.ranked!.gameId || !v.peerConnected,
    deliver: (reply) => s.room.deliver(MATCH, reply),
  });
  const on = () => !v.ranked!.done && !!v.game?.id && v.game.id === v.ranked!.gameId;
  const port = {
    log: () => (on() ? log : NO_LOG), rankedLog: () => log, rankedOn: on,
    makeRTake: async () => null, checkRTake: async () => null,
  } as unknown as RankedPort;
  s = wire(v, port, { code, host, compat: 'test', setHash() {}, reopen() {}, admitMs: 400, startMs: 400 });
  await s.room.ready;
  const draftStep = (phase: 'ban' | 'pick', slot: DraftSlot, kind: Kind | null) =>
    onlineDraftStep({ view: v, send: s.room.send, finish: s.room.finishDraft, signed: log.draft }, phase, slot, kind);
  return Object.assign(s, { log, draftStep });
}

/** Laufende gewertete Partie ohne Züge: Anna (Weiß, Gastgeberin) und Ben, beide am selben Server. */
async function serverGame(tc: RoomView['onlineTc'] = 'none') {
  const { code, A, B } = await started('free', tc);
  const lo = A.v.game!.s.loadout;
  A.save();
  B.save();
  A.room.close(); B.room.close();
  const { db, data } = memoryDb({
    matches: [{
      id: MATCH, white: 'w', black: 'b', status: 'active', tc, format: 'free', created_at: new Date().toISOString(),
      key_w: signKeys.w.pub, key_b: signKeys.b.pub, keys_w: null, keys_b: null, loadout_w: lo.w, loadout_b: lo.b,
      seen_w: null, seen_b: null, equivocated: null,
    }],
    profiles: ['w', 'b'].map((id) => ({ id, rating: 1200, rd: 100, vol: 0.06, games: 20 })),
  });
  const join = async (color: Color) => {
    const s = await serverSeat(db, data, code, color);
    s.v.ranked = { ...s.v.ranked!, gameId: s.v.game!.id };
    return s;
  };
  const RA = await join('w');
  const RB = await join('b');
  await until(() => RA.v.peerConnected && RB.v.peerConnected, 'gewertete Partie verbunden');
  return { code, A: RA, B: RB, data };
}
type Ranked = Awaited<ReturnType<typeof serverGame>>['A'];

/** Zeit vergehen lassen wie in der App: Takt der Partie und des Zugprotokolls auf beiden Seiten. */
async function run(sides: Ranked[], ms: number, until_?: () => unknown) {
  for (const end = Date.now() + ms; Date.now() < end && !until_?.(); ) {
    for (const s of sides) { s.match.tick(Date.now()); s.log.beat(); }
    await pause(250);
  }
}
const moves = (p: Ranked) => p.v.game!.actions.length;

await test('Gewertet, P2P fällt in einer Richtung aus: die Züge kommen über den Server, doppelt Angekommenes wirkt einmal', async () => {
  const { A, B } = await serverGame();
  const held: any[] = [];
  let senderChannel = '';
  tap = (m) => {
    if (m.type !== 'act' || m.data.ply % 2) return;
    held.push(m);
    senderChannel = m.from;
    return [];
  };
  move(A, mv('e2e4'));
  await run([A, B], 25_000, () => moves(B) === 1);
  assert.equal(moves(B), 1, 'über den Server nachgeliefert');
  move(B, mv('e7e5'));
  await until(() => moves(A) === 2, 'Rückrichtung geht direkt');
  const start = Date.now();
  move(A, mv('g1f3'));
  await run([A, B], 25_000, () => moves(B) === 3);
  assert.ok(Date.now() - start <= 5000, 'fragt jetzt öfter');
  assert.ok(senderChannel && held.length === 2);
  tap = null;
  for (const ch of channels.values()) for (const p of ch) p.onmessage?.({ data: held[1] }); // der verspätete Zug kommt doch noch
  await pause(200);
  assert.equal(moves(B), 3);
  await A.room.deliver(MATCH, { status: 'active', ply: 4, records: [{ ply: 3, kind: 'act', by: 'b', action: mv('b8c6'), sig: 'gefälscht' }] });
  await pause(200);
  assert.equal(moves(A), 3, 'Nachgeliefertes ohne gültige Signatur zählt nicht');
  assert.deepEqual(A.v.game!.s, B.v.game!.s);
  A.room.close(); B.room.close();
});

await test('Gewertet: scheitert ein Schritt in der Reihe der Züge, laufen die folgenden trotzdem', async () => {
  const { A, B } = await serverGame();
  const bad = { get records(): never { throw new Error('kaputt'); }, status: 'active', ply: 0 };
  const errors = console.error;
  console.error = () => {}; // der Raum meldet den Fehler, hier ist er gewollt
  await assert.rejects(A.room.deliver(MATCH, bad));
  console.error = errors;
  move(A, mv('e2e4'));
  await until(() => moves(B) === 1, 'Zug beim Gast');
  move(B, mv('e7e5'));
  await until(() => moves(A) === 2, 'Antwort kommt an');
  A.room.close(); B.room.close();
});

await test('Gewertet, P2P fällt ganz aus: beide spielen über den Server weiter, kein Abbruch; dann kommt P2P zurück', async () => {
  const { code, A, B } = await serverGame();
  const ids: string[] = []; // Kennungen im lokalen Netz: Weiß, Schwarz
  for (const p of [A, B]) {
    let id = '';
    tap = (m) => { id ||= m.from; };
    p.room.send.emote(p.v.game!.id!, 'gg');
    await until(() => id, 'Kennung');
    ids.push(id);
  }
  const [idA, idB] = ids;
  const probe = new MockBC('schach-2027:' + code);
  const say = (from: string, type: string) => probe.postMessage({ from, type });
  tap = null;
  say(idA, '_leave');
  say(idB, '_leave');
  await until(() => A.v.peerGone && B.v.peerGone, 'beide ohne Gegner');
  move(A, mv('e2e4'));
  await run([A, B], 10_000, () => moves(B) === 1);
  assert.equal(moves(B), 1);
  move(B, mv('e7e5'));
  await run([A, B], 10_000, () => moves(A) === 2);
  move(A, mv('g1f3'));
  await run([A, B], 10_000, () => moves(B) === 3);
  await run([A, B], 3 * 60_000);
  assert.equal(A.v.game!.s.result, null, 'kein lokales Ende durch Abbruch');
  assert.equal(B.v.game!.s.result, null);
  assert.deepEqual(A.v.game!.s, B.v.game!.s);
  tap = null;
  say(idB, '_join');
  await run([A, B], 20_000, () => A.v.peerConnected && B.v.peerConnected);
  assert.ok(A.v.peerConnected && B.v.peerConnected, 'wieder direkt verbunden');
  move(B, mv('b8c6'));
  await until(() => moves(A) === 4, 'direkt angekommen');
  assert.deepEqual(A.v.game!.s, B.v.game!.s);
  probe.close();
  A.room.close(); B.room.close();
});

await test('Gewertet: eine abgelaufene Uhr beendet die Partie erst mit dem Urteil des Servers', async () => {
  const { A, B, data } = await serverGame('3+0');
  move(A, mv('e2e4'));
  await until(() => moves(B) === 1, 'Zug beim Gast');
  await run([A, B], 3 * 60_000 + 5000);
  assert.equal(A.v.game!.s.result, null);
  assert.equal(B.v.game!.s.result, null);
  assert.equal(clockRemaining(B.v.clock!, 'b', Date.now()), 0);
  await run([A, B], 30_000, () => A.v.game!.s.result && B.v.game!.s.result);
  assert.equal(data.matches[0].result, 'w');
  for (const p of [A, B]) assert.deepEqual(p.v.game!.s.result, { winner: 'w', reason: 'timeout' });
  A.room.close(); B.room.close();
});

await test('Gewertet: Zug nach der lokalen Null zählt, solange der Server die Partie als laufend führt', async () => {
  const { A, B, data } = await serverGame('3+0');
  move(A, mv('e2e4'));
  await until(() => moves(B) === 1, 'Zug beim Gast');
  await run([A, B], 3 * 60_000 + 5000);
  move(B, mv('e7e5'));
  await until(() => moves(A) === 2, 'Zug kommt an');
  await run([A, B], 10_000);
  assert.equal(data.matches[0].status, 'active');
  assert.equal(A.v.game!.s.result, null);
  A.room.close(); B.room.close();
});

await test('Abwechselnd wählen online: Sperre mit fremdem Slot vom Gegner bleibt wirkungslos (Regression)', async () => {
  const { A, B } = await lobby();
  A.v.onlineFormat = 'draft';
  A.room.hostStart('b'); // Gast ist Weiß und sperrt zuerst
  await until(() => B.v.draftSession?.mode === 'online' && A.v.draftSession?.mode === 'online' && A.v.draftSession.guestNonce, 'Draft begonnen');
  const ds = B.v.draftSession!;
  if (ds.mode !== 'online') throw new Error('kein Online-Draft');
  B.room.send.draftBan({ matchId: ds.matchId, step: 0, slot: 'x', kind: 'p' });
  await pause();
  assert.equal(A.v.draftSession!.state.step, 0, 'fremder Slot nicht übernommen');
  B.room.send.draftBan({ matchId: ds.matchId, step: 0, slot: 'evo', kind: 'p' });
  await until(() => A.v.draftSession!.state.step === 1, 'gültige Sperre kommt an');
  A.room.close(); B.room.close();
});

await test('Abwechselnd wählen online: Sperren und Wählen der Reihe nach, am Ende beginnen beide dieselbe Partie', async () => {
  const { A, B } = await lobby();
  A.v.onlineFormat = 'draft';
  A.room.hostStart('w');
  await until(() => B.v.draftSession && A.v.draftSession?.mode === 'online' && A.v.draftSession.guestNonce, 'Draft begonnen');
  for (let i = 0; i < 40 && !(A.v.game && B.v.game); i++) {
    const ds = A.v.draftSession ?? B.v.draftSession;
    if (!ds || ds.mode !== 'online') { await pause(10); continue; }
    const prog = draftProgress(ds.state);
    if (prog.phase === 'done' || !prog.actor) { await pause(10); continue; }
    const actor = prog.actor === ds.hostColor ? A : B;
    const mine = actor.v.draftSession!;
    if (mine.mode !== 'online' || mine.state.step !== ds.state.step) { await pause(10); continue; }
    const m = draftOptions(mine.state)[0];
    assert.ok(m, 'kein erlaubter Schritt gefunden');
    actor.draftStep(m.phase, m.slot, m.kind);
    const other = actor === A ? B : A;
    await until(() => other.v.game || (other.v.draftSession?.mode === 'online' && other.v.draftSession.state.step === mine.state.step + 1), 'Schritt beim Gegner');
  }
  await until(() => A.v.game && B.v.game, 'Partie nach dem Wählen');
  assert.deepEqual(A.v.game!.start, B.v.game!.start);
  assert.equal(A.v.game!.key, B.v.game!.key);
  assert.equal(A.v.game!.format, 'draft');
  assert.deepEqual(A.v.game!.s, newGame(A.v.game!.start!.w.loadout, A.v.game!.start!.b.loadout));
  A.room.close(); B.room.close();
});

await test('Zwei Gäste im selben Raum (Link ohne Gastgeber): genau einer wird Gastgeber und kann starten', async () => {
  const code = newCode();
  const A = await side(code, false, 'Anna', L1);
  const B = await side(code, false, 'Ben', L2);
  await until(() => A.v.peerConnected && B.v.peerConnected && A.v.peerCommit && B.v.peerCommit, 'Lobby verbunden');
  await until(() => A.v.isHost !== B.v.isHost, 'genau ein Gastgeber');
  const [H, G] = A.v.isHost ? [A, B] : [B, A];
  H.v.onlineFormat = 'mirror';
  H.room.lobbyCfg();
  await until(() => G.v.onlineFormat === 'mirror', 'Einstellungen beim Gast');
  H.room.hostStart('w');
  await until(() => A.v.game && B.v.game, 'Partie begonnen');
  assert.deepEqual(A.v.game!.start, B.v.game!.start);
  assert.equal(H.v.game!.me, 'w');
  assert.equal(G.v.game!.me, 'b');
  A.room.close(); B.room.close();
});

// ---------- Dasselbe Ergebnis nach dem Wiederverbinden ----------
/** Gesicherter Stand einer Seite, wahlweise mit anderem Ende, anderer Uhr oder früherer Trennung (`at`). */
const snapshot = (p: Side, patch: Partial<MatchRecord> = {}): MatchRecord => { p.save(); return { ...stored(p), ...patch }; };
/** Lange genug getrennt, dass der Gegner den Abbruch feststellen durfte. */
const longAgo = () => Date.now() - 70_000;
/** Beide Räume schließen und aus den gesicherten Ständen neu öffnen, in der angegebenen Reihenfolge. */
async function reopen(code: string, A: Side, B: Side, recA: MatchRecord, recB: MatchRecord, guestFirst = false) {
  A.room.close(); B.room.close();
  writeJson(recKey(code, true), recA);
  writeJson(recKey(code, false), recB);
  const first = await side(code, !guestFirst, guestFirst ? 'Ben' : 'Anna', guestFirst ? L2 : L1);
  const second = await side(code, guestFirst, guestFirst ? 'Anna' : 'Ben', guestFirst ? L1 : L2);
  const [A2, B2] = guestFirst ? [second, first] : [first, second];
  await until(() => A2.v.peerConnected && B2.v.peerConnected, 'wieder verbunden');
  await pause(60);
  return { A: A2, B: B2 };
}
/** Laufende Partie nach diesen Zügen, abwechselnd von Anna (Weiß) und Ben. */
async function played(moves: string[], tc: RoomView['onlineTc'] = 'none') {
  const r = await started('free', tc);
  for (const [i, u] of moves.entries()) {
    move(i % 2 ? r.B : r.A, mv(u));
    await until(() => r.A.v.game!.actions.length === i + 1 && r.B.v.game!.actions.length === i + 1, 'Zug ' + u);
  }
  return r;
}

await test('Ergebnis: Sieg durch Abbruch, der Gegner lädt neu und sieht dasselbe; die Revanche startet sauber', async () => {
  const { code, A, B } = await played(['e2e4']);
  const rec = snapshot(B, { at: longAgo() });
  B.room.close();
  await until(() => A.v.peerGone && A.v.disconnectedAt !== null, 'Gastgeber merkt Abgang');
  A.match.tick(A.v.disconnectedAt! + 61_000);
  assert.deepEqual(A.v.game!.s.result, { winner: 'w', reason: 'disconnect' });
  writeJson(recKey(code, false), rec);
  const B2 = await side(code, false, 'Ben', L2);
  await until(() => B2.v.game!.s.result, 'Ergebnis beim Gast');
  assert.deepEqual(B2.v.game!.s.result, A.v.game!.s.result);
  await until(() => A.v.peerConnected && A.v.peerCommit && B2.v.peerCommit, 'bereit für die Revanche');
  await pause();
  A.room.hostStart('b');
  await until(() => A.v.game!.me === 'b' && B2.v.game!.me === 'w', 'Revanche begonnen');
  assert.deepEqual(A.v.game!.s, B2.v.game!.s);
  assert.equal(A.v.game!.s.result, null);
  move(B2, mv('d2d4'));
  await until(() => A.v.game!.actions.length === 1, 'Zug in der Revanche');
  A.room.close(); B2.room.close();
});

await test('Uhr: nach dem Neuladen gilt für die Restzeit des Gegners weiter dieselbe Obergrenze', async () => {
  // Der Gast legt mit jedem seiner Züge weitere 4 s auf die gemeldete Restzeit (Halbzug 1: 4 s, Halbzug 3: 8 s)
  const generous = (m: any) => (m.type === 'act' && m.data.ply % 2
    ? [{ ...m, data: { ...m.data, ms: m.data.ms + P2P_CLOCK_TOLERANCE_MS * (m.data.ply + 1) / 2 } }] : undefined);
  const r = await started('free', '5+0');
  tap = generous;
  const turn = async (p: Side, q: Side, u: string, n: number) => {
    move(p, mv(u));
    await until(() => q.v.game!.actions.length === n, 'Zug ' + u);
  };
  await turn(r.A, r.B, 'e2e4', 1);
  await turn(r.B, r.A, 'e7e5', 2);
  const { A, B } = await reopen(r.code, r.A, r.B, snapshot(r.A), snapshot(r.B));
  await turn(A, B, 'g1f3', 3);
  await turn(B, A, 'b8c6', 4);
  assert.ok(A.v.clock!.ms.b <= 300_000 + P2P_CLOCK_TOLERANCE_MS, String(A.v.clock!.ms.b));
  A.room.close(); B.room.close();
});

await test('Ergebnis: beide getrennt und beide haben den Abbruch festgestellt -> bei beiden Remis', async () => {
  const { code, A, B } = await played(['e2e4']);
  const r = await reopen(code, A, B,
    snapshot(A, { at: longAgo(), end: { winner: 'w', reason: 'disconnect' } }),
    snapshot(B, { at: longAgo(), end: { winner: 'b', reason: 'disconnect' } }));
  assert.deepEqual(r.A.v.game!.s.result, { winner: null, reason: 'disconnect' });
  assert.deepEqual(r.B.v.game!.s.result, { winner: null, reason: 'disconnect' });
  r.A.room.close(); r.B.room.close();
});

await test('Ergebnis: Zeitablauf geht vor Abbruch, egal wer zuerst wieder da ist', async () => {
  for (const guestFirst of [false, true]) {
    const { code, A, B } = await played(['e2e4'], '3+0');
    const clock = { ms: { w: 180_000, b: 30_000 }, active: 'b' as Color, lastTick: longAgo(), running: false };
    const r = await reopen(code, A, B,
      snapshot(A, { at: longAgo(), end: { winner: 'w', reason: 'timeout' }, clock: { ...clock, ms: { w: 180_000, b: 0 } } }),
      snapshot(B, { at: longAgo(), end: { winner: 'b', reason: 'disconnect' }, clock }),
      guestFirst);
    assert.deepEqual(r.A.v.game!.s.result, { winner: 'w', reason: 'timeout' });
    assert.deepEqual(r.B.v.game!.s.result, { winner: 'w', reason: 'timeout' });
    r.A.room.close(); r.B.room.close();
  }
});

await test('Ergebnis: ein Matt durch Zug geht vor dem Abbruch', async () => {
  for (const guestFirst of [false, true]) {
    const { code, A, B } = await played(['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6']);
    const r = await reopen(code, A, B,
      snapshot(A, { actions: [...A.v.game!.actions, mv('h5f7')] }),
      snapshot(B, { at: longAgo(), end: { winner: 'b', reason: 'disconnect' } }),
      guestFirst);
    assert.deepEqual(r.A.v.game!.s.result, { winner: 'w', reason: 'mate' });
    assert.deepEqual(r.B.v.game!.s, r.A.v.game!.s);
    r.A.room.close(); r.B.room.close();
  }
});

await test('Ergebnis: zugesagtes Remis, das beim Anbieter nie ankam, kommt nach dem Wiederverbinden an', async () => {
  const { code, A, B } = await played(['e2e4']);
  A.draw.offer();
  const rec = snapshot(B, { end: { winner: null, reason: 'agreement' } });
  B.room.close();
  await until(() => A.v.peerGone, 'Gastgeber merkt Abgang');
  writeJson(recKey(code, false), rec);
  const B2 = await side(code, false, 'Ben', L2);
  await until(() => A.v.game!.s.result, 'Remis beim Gastgeber');
  assert.deepEqual(A.v.game!.s.result, { winner: null, reason: 'agreement' });
  A.room.close(); B2.room.close();
});

await test('Ergebnis: der Anbieter lädt neu, bevor die Remis-Zusage ankommt, und übernimmt das Remis trotzdem', async () => {
  const { code, A, B } = await played(['e2e4']);
  A.draw.offer();
  const r = await reopen(code, A, B, snapshot(A), snapshot(B, { end: { winner: null, reason: 'agreement' } }));
  assert.deepEqual(r.A.v.game!.s.result, { winner: null, reason: 'agreement' });
  r.A.room.close(); r.B.room.close();
});

await test('Ergebnis: ein Remis-Angebot, auf das schon ein Zug folgte, lebt nach dem Neuladen nicht auf', async () => {
  const { code, A, B } = await played(['e2e4']);
  const r = await reopen(code, A, B, snapshot(A, { offer: 0 }), snapshot(B, { end: { winner: null, reason: 'agreement' } }));
  assert.equal(r.A.v.game!.s.result, null);
  assert.equal(r.A.v.drawOffer, 'none');
  r.A.room.close(); r.B.room.close();
});

await test('Ergebnis: was nicht zur eigenen Beobachtung passt, wird nicht übernommen', async () => {
  const claims: MatchRecord['end'][] = [
    { winner: 'w', reason: 'disconnect' }, // Ben war nur kurz weg
    { winner: 'w', reason: 'timeout' }, // Bens Uhr hat noch Zeit
    { winner: null, reason: 'agreement' }, // Ben hat kein Remis angeboten
  ];
  for (const end of claims) {
    const { code, A, B } = await played(['e2e4'], '3+0');
    const r = await reopen(code, A, B, snapshot(A, { end }), snapshot(B));
    assert.equal(r.B.v.game!.s.result, null, end!.reason);
    r.A.room.close(); r.B.room.close();
  }
});

await test('Ergebnis: unbrauchbare oder erfundene Ergebnisnachrichten ändern nichts', async () => {
  const { code, A, B } = await played(['e2e4']);
  const { id, key } = A.v.game!;
  B.room.close();
  await until(() => A.v.peerGone, 'Gast weg');
  const X: Net = await connect(code);
  let chal = '';
  X.on('hello', (d) => { chal = d.chal; });
  await until(() => chal, 'hello vom Gastgeber');
  X.send('hello', { v: 'test', name: 'Ben', commit: 'c'.repeat(64), chal: makeNonce(), match: id, host: false });
  X.send('resume', { match: id, n: 1, proof: seatProof(key!, chal, 'g') });
  await until(() => A.v.peerConnected, 'Sitz bewiesen');
  for (const d of [null, 7, { match: id }, { match: id, end: { winner: 'x', reason: 'boom' } }, { match: id, end: { winner: 'b', reason: 'mate' } }]) X.send('end', d);
  await pause(60);
  assert.equal(A.v.game!.s.result, null);
  X.leave(); A.room.close();
});

// ---------- Remis-Angebot: nie verloren, auf beiden Seiten gleich ----------
const AGREED = { winner: null, reason: 'agreement' };
/** Gleiche Partie auf beiden Seiten: Ergebnis, Zugliste, kein offenes Angebot. */
function same(a: Side, b: Side) {
  assert.deepEqual(a.v.game!.s.result, b.v.game!.s.result);
  assert.deepEqual(a.v.game!.actions, b.v.game!.actions);
  assert.deepEqual([a.v.drawOffer, b.v.drawOffer], ['none', 'none']);
}
/** Anna bietet an, Ben hat das Angebot vor sich. */
async function offered(moves: string[] = ['e2e4', 'e7e5']) {
  const r = await played(moves);
  r.A.draw.offer();
  await until(() => r.B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  return r;
}

await test('Remis: der Empfänger lädt neu und sieht das offene Angebot wieder', async () => {
  const { code, A, B } = await offered();
  const rec = snapshot(B);
  B.room.close();
  await until(() => A.v.peerGone, 'Gast weg');
  writeJson(recKey(code, false), rec);
  const B2 = await side(code, false, 'Ben', L2);
  await until(() => B2.v.drawOffer === 'incoming', 'Angebot nach dem Neuladen');
  assert.equal(A.v.drawOffer, 'outgoing');
  B2.draw.reply(true);
  await until(() => B2.v.game!.s.result, 'Remis');
  assert.deepEqual(A.v.game!.s.result, AGREED);
  same(A, B2);
  A.room.close(); B2.room.close();
});

await test('Remis: beide laden neu, das Angebot liegt wieder beim Empfänger', async () => {
  for (const guestFirst of [false, true]) {
    const { code, A, B } = await offered();
    const r = await reopen(code, A, B, snapshot(A), snapshot(B), guestFirst);
    await until(() => r.B.v.drawOffer === 'incoming', 'Angebot nach dem Neuladen');
    assert.equal(r.A.v.drawOffer, 'outgoing');
    r.A.room.close(); r.B.room.close();
  }
});

await test('Remis: beide bieten gleichzeitig an -> bei beiden Remis', async () => {
  const { A, B } = await played(['e2e4']);
  A.draw.offer();
  B.draw.offer();
  await until(() => A.v.game!.s.result && B.v.game!.s.result, 'Remis auf beiden Seiten');
  assert.deepEqual(A.v.game!.s.result, AGREED);
  same(A, B);
  A.room.close(); B.room.close();
});

await test('Remis: Zusage kommt vor dem Zug des Anbieters an -> Remis, der Zug zählt nicht mehr', async () => {
  const { A, B } = await offered();
  B.draw.reply(true);
  await until(() => A.v.game!.s.result, 'Zusage beim Anbieter');
  move(A, mv('d2d4'));
  await until(() => B.v.game!.s.result, 'Bestätigung beim Gast');
  await pause();
  assert.deepEqual(B.v.game!.s.result, AGREED);
  assert.equal(A.v.game!.actions.length, 2);
  same(A, B);
  A.room.close(); B.room.close();
});

await test('Remis: der Anbieter zieht, bevor die Zusage ankommt -> der Zug zählt, bei beiden kein Remis', async () => {
  const { A, B } = await offered();
  B.draw.reply(true);
  move(A, mv('d2d4'));
  await until(() => B.v.game!.actions.length === 3, 'Zug beim Gast');
  await pause();
  assert.equal(A.v.game!.s.result, null);
  same(A, B);
  A.room.close(); B.room.close();
});

await test('Remis: wer zugesagt hat, zieht nicht, solange die Bestätigung fehlt', async () => {
  const { A, B } = await offered(['e2e4']);
  B.draw.reply(true);
  move(B, mv('e7e5'));
  await until(() => A.v.game!.s.result && B.v.game!.s.result, 'Remis auf beiden Seiten');
  await pause();
  assert.equal(B.v.game!.actions.length, 1);
  same(A, B);
  A.room.close(); B.room.close();
});

await test('Remis: läuft nach der Zusage die eigene Uhr ab, entscheidet der Anbieter', async () => {
  const { A, B } = await played(['e2e4'], '3+0');
  A.draw.offer();
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  B.draw.reply(true);
  B.match.tick(Date.now() + 200_000);
  assert.equal(B.v.game!.s.result, null);
  await until(() => A.v.game!.s.result && B.v.game!.s.result, 'Remis auf beiden Seiten');
  assert.deepEqual(B.v.game!.s.result, AGREED);
  same(A, B);
  A.room.close(); B.room.close();
});

await test('Remis: läuft nach der Zusage die Uhr des schweigenden Anbieters ab, verliert er erst nach langer Frist', async () => {
  const { A, B } = await played(['e2e4', 'e7e5'], '3+0');
  A.draw.offer();
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  A.room.close();
  await until(() => B.v.peerGone, 'Anbieter weg');
  B.draw.reply(true);
  const now = Date.now();
  B.v.clock = { ...B.v.clock!, ms: { ...B.v.clock!.ms, w: 1_000 }, lastTick: now - 1_000 };
  B.match.tick(now + 5 * P2P_CLOCK_TOLERANCE_MS - 1);
  assert.equal(B.v.game!.s.result, null, 'der Anbieter entscheidet noch zuerst');
  B.match.tick(now + 5 * P2P_CLOCK_TOLERANCE_MS);
  assert.deepEqual(B.v.game!.s.result, { winner: 'b', reason: 'timeout' });
  // Die Zusage bleibt gemerkt, auch über ein Neuladen: hat er doch rechtzeitig bestätigt, gilt das Remis
  assert.equal(parseMatchRecord(snapshot(B))!.accepted, 2);
  B.match.peerEnd({ winner: null, reason: 'agreement' }, 0);
  assert.deepEqual(B.v.game!.s.result, AGREED);
  B.room.close();
});

await test('Remis: Sieg durch Abbruch nach der Zusage weicht dem Remis, das der Anbieter schon gewertet hatte', async () => {
  const { A, B } = await played(['e2e4', 'e7e5'], '3+0');
  A.draw.offer();
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  A.room.close();
  await until(() => B.v.peerGone && B.v.disconnectedAt !== null, 'Anbieter weg');
  B.draw.reply(true);
  B.match.tick(B.v.disconnectedAt! + 61_000);
  assert.equal(B.v.game!.s.result?.reason, 'disconnect');
  assert.equal(parseMatchRecord(snapshot(B))!.accepted, 2, 'übersteht das Neuladen');
  B.match.peerEnd({ winner: null, reason: 'agreement' }, 0);
  assert.deepEqual(B.v.game!.s.result, AGREED);
  B.room.close();
});

await test('Remis: Übergabe-Link nimmt Angebot und Zusage mit, auf beiden Seiten', async () => {
  for (const mover of ['offerer', 'accepter'] as const) {
    const { code, A, B } = await offered();
    const recA = snapshot(A);
    A.room.close();
    await until(() => B.v.peerGone, 'Anbieter weg');
    B.draw.reply(true);
    const recB = snapshot(B);
    B.room.close();
    const host = mover === 'offerer';
    // Der Raumcode der Testräume passt nicht ins Linkformat; für den Inhalt spielt er keine Rolle
    const link = decodeHandover(encodeHandover(host ? recA : recB, 'abc234', host, Date.now()), Date.now());
    assert.ok(link.ok);
    const { state: _state, ...moved } = link.rec;
    const r = await reopen(code, A, B, host ? moved : recA, host ? recB : moved, false);
    await until(() => r.A.v.game!.s.result && r.B.v.game!.s.result, 'Remis nach der Übergabe (' + mover + ')');
    assert.deepEqual(r.A.v.game!.s.result, AGREED);
    same(r.A, r.B);
    r.A.room.close(); r.B.room.close();
  }
});

await test('Remis: Zusage geht verloren (Anbieter lädt neu) und kommt nach dem Neuladen an', async () => {
  for (const guestFirst of [false, true]) {
    const { code, A, B } = await offered();
    const recA = snapshot(A);
    A.room.close();
    await until(() => B.v.peerGone, 'Anbieter weg');
    B.draw.reply(true);
    const r = await reopen(code, A, B, recA, snapshot(B), guestFirst);
    await until(() => r.A.v.game!.s.result && r.B.v.game!.s.result, 'Remis auf beiden Seiten');
    assert.deepEqual(r.A.v.game!.s.result, AGREED);
    same(r.A, r.B);
    r.A.room.close(); r.B.room.close();
  }
});

await test('Remis: Zusage nach einem Zug, der die Zusagende nie erreicht hat -> nach dem Neuladen zählt der Zug', async () => {
  for (const guestFirst of [false, true]) {
    const { code, A, B } = await offered();
    B.draw.reply(true);
    const recB = snapshot(B);
    B.room.close();
    move(A, mv('d2d4'));
    const r = await reopen(code, A, B, snapshot(A), recB, guestFirst);
    await until(() => r.B.v.game!.actions.length === 3, 'Zug nachgeholt');
    await pause();
    assert.equal(r.A.v.game!.s.result, null);
    same(r.A, r.B);
    r.A.room.close(); r.B.room.close();
  }
});

await test('Remis: ein Angebot oder eine Zusage für einen früheren Halbzug zählt nicht', async () => {
  const { A, B } = await played(['e2e4']);
  B.room.send.drawOffer({ match: B.v.game!.id, ply: 0 });
  await pause();
  assert.equal(A.v.drawOffer, 'none');
  A.draw.offer();
  B.room.send.drawReply({ match: B.v.game!.id, ply: 0, accept: true });
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  await pause();
  assert.equal(A.v.game!.s.result, null);
  assert.equal(A.v.drawOffer, 'outgoing');
  A.room.close(); B.room.close();
});

await test('Kartenwahl: lädt eine Seite neu, steht bei beiden, dass sie abgebrochen wurde', async () => {
  for (const reloads of ['host', 'guest'] as const) {
    const { code, A, B } = await lobby();
    A.v.onlineFormat = 'draft';
    A.room.hostStart('w');
    await until(() => B.v.draftSession && A.v.draftSession?.mode === 'online' && A.v.draftSession.guestNonce, 'Wahl begonnen');
    const [gone, stays] = reloads === 'host' ? [A, B] : [B, A];
    // Neuladen: die Seite stirbt ohne Verlassen, nur der Tab-Speicher bleibt
    const tab = [...Array(sessionStorage.length)].map((_, i) => sessionStorage.key(i)!).map((k) => [k, sessionStorage.getItem(k)!] as const);
    gone.room.close();
    for (const [k, val] of tab) sessionStorage.setItem(k, val);
    await until(() => stays.v.draftAborted, 'Meldung bei dem, der bleibt');
    const back = await side(code, reloads === 'host', gone.v.name, gone.v.loadout);
    await until(() => back.v.peerConnected && stays.v.peerConnected, 'wieder verbunden');
    await pause();
    assert.ok(back.v.draftAborted, 'Meldung nach dem Neuladen');
    assert.ok(stays.v.draftAborted, 'Meldung bleibt nach dem Wiederverbinden');
    const host = reloads === 'host' ? back : stays;
    host.v.onlineFormat = 'draft';
    host.room.hostStart('w');
    await until(() => back.v.draftSession && stays.v.draftSession, 'neue Wahl');
    assert.ok(!back.v.draftAborted && !stays.v.draftAborted);
    back.room.close(); stays.room.close();
  }
});

await test('Kartenwahl: nach dem Neuladen hat der Gastgeber dieselben Einstellungen, und der Gast sieht sie', async () => {
  const { code, A, B } = await lobby();
  // Neuladen: Die Seite stirbt ohne Verlassen, nur der Tab-Speicher bleibt; die neue beginnt mit den Vorgaben
  const reload = async (host: Side) => {
    const tab = [...Array(sessionStorage.length)].map((_, i) => sessionStorage.key(i)!).map((k) => [k, sessionStorage.getItem(k)!] as const);
    host.room.close();
    for (const [k, val] of tab) sessionStorage.setItem(k, val);
    await until(() => B.v.peerGone, 'Gastgeber weg');
    B.v.onlineFormat = 'free'; B.v.onlineTc = 'none'; B.v.c960 = false; // zeigt: die Werte kommen neu vom Gastgeber
    const back = await side(code, true, 'Anna', L1);
    await until(() => back.v.peerConnected && B.v.peerConnected, 'wieder verbunden');
    await pause();
    return back;
  };
  const cfg = (s: Side) => [s.v.onlineFormat, s.v.onlineTc, s.v.c960];
  A.v.onlineFormat = 'draft';
  A.v.onlineTc = '5+0';
  A.v.c960 = true;
  A.v.hostColorPref = 'w';
  A.room.hostStart('w');
  await until(() => B.v.draftSession && A.v.draftSession?.mode === 'online' && A.v.draftSession.guestNonce, 'Wahl begonnen');
  const back = await reload(A);
  assert.deepEqual(cfg(back), ['draft', '5+0', true]);
  assert.deepEqual(cfg(B), ['draft', '5+0', true]);
  // Die Farbwahl behält nur der Gastgeber, der Gast erfährt sie nicht
  assert.equal(back.v.hostColorPref, 'w');
  assert.equal(B.v.hostColorPref, 'random');
  // Was er danach umstellt, gilt: kein Zurückfallen auf die abgebrochene Wahl
  back.v.onlineFormat = 'mirror';
  back.room.lobbyCfg(); // in der App ein Effekt
  const again = await reload(back);
  assert.deepEqual(cfg(again), ['mirror', '5+0', true]);
  assert.deepEqual(cfg(B), ['mirror', '5+0', true]);
  // Nur die Farbwahl umgestellt, ohne Start
  again.v.hostColorPref = 'b';
  again.room.lobbyCfg();
  let last = await reload(again);
  assert.equal(last.v.hostColorPref, 'b');
  // Kein JSON, fremde oder fehlende Werte ergeben die Vorgaben und werfen nie
  for (const stored of ['', 'mirror 5+0 960 w', 'null', '7', '[]', '{}', '{"format":"x","tc":5,"c960":"960","color":"x"}']) {
    sessionStorage.setItem('s27:lobby:' + code, stored);
    last = await reload(last);
    assert.deepEqual([...cfg(last), last.v.hostColorPref], ['mirror', 'none', false, 'random'], stored);
  }
  last.room.close(); B.room.close();
});

await test('Lobby: schon beim Betreten geltende Einstellungen überstehen das Neuladen', async () => {
  // Zweiter Raum im selben Tab, Chess960 aus einer anderen Einrichtung: nichts wird geändert oder gestartet
  const enter = async (host: boolean, ranked: object | null = null) => {
    const code = newCode();
    const v = makeView('Anna', L1);
    Object.assign(v, { onlineFormat: 'draft', onlineTc: '5+0', c960: true, hostColorPref: 'b', ranked });
    const s = wire(v, unranked, { code, host, compat: 'test', setHash() {}, reopen() {} });
    await s.room.ready;
    s.room.close();
    return code;
  };
  const back = await side(await enter(true), true, 'Anna', L1);
  assert.deepEqual([back.v.onlineFormat, back.v.onlineTc, back.v.c960, back.v.hostColorPref], ['draft', '5+0', true, 'b']);
  back.room.close();
  // Gäste und gewertete Räume merken sich nichts
  assert.equal(sessionStorage.getItem('s27:lobby:' + (await enter(false))), null);
  assert.equal(sessionStorage.getItem('s27:lobby:' + (await enter(true, { id: 'r' }))), null);
});

await test('Duplizierter Tab: ein mitkopierter Merker der Kartenwahl meldet keinen Abbruch, wenn die Partie läuft', async () => {
  const { code, A, B } = await started();
  A.save();
  A.room.close();
  sessionStorage.setItem(`s27:draft:${code}:h`, '1'); // kopiert, als der erste Tab noch in der Kartenwahl war
  const copy = await side(code, true, 'Anna', L1);
  assert.ok(copy.v.game);
  assert.equal(copy.v.draftAborted, false);
  copy.room.close(); B.room.close();
});

// ---------- Regeln des Protokolls: ohne die jeweilige Regel wird hier etwas rot ----------
const NO_HASH = '0'.repeat(64);
/** Alle Nachrichten eines Typs mitschneiden, ohne sie zu verändern. */
function record(type: string) {
  const seen: any[] = [];
  tap = (m) => { if (m.type === type) seen.push(m); };
  return seen;
}
/** Nachrichten eines Typs unterwegs ändern oder verschlucken. */
function tamper(type: string, fn: (m: any) => any[]) {
  tap = (m) => (m.type === type ? fn(m) : undefined);
}
const withData = (m: any, patch: object) => ({ ...m, data: { ...m.data, ...patch } });
/** Eine (auch mitgeschnittene) Nachricht an alle im Raum zustellen. */
function deliver(code: string, msg: unknown) {
  for (const p of channels.get('schach-2027:' + code) ?? []) p.onmessage?.({ data: JSON.parse(JSON.stringify(msg)) });
}
async function noGame(...sides: Side[]) {
  await pause(60);
  for (const s of sides) assert.equal(s.v.game, null);
}

await test('Aufdecken: Karten des Gasts, die nicht zu seinem Commitment passen, starten keine Partie', async () => {
  const { A, B } = await lobby();
  tamper('reveal-res', (m) => [withData(m, { loadout: L3 })]);
  A.room.hostStart('w');
  await until(() => A.v.netErrorKey === 'peerCommitMismatch' && B.v.netErrorKey === 'revealedAborted', 'Abbruch auf beiden Seiten');
  await noGame(A, B);
  A.room.close(); B.room.close();
});

await test('Aufdecken: es zählt das Commitment vom Klick, nicht ein später geschicktes', async () => {
  const hellos = record('hello');
  const { A, B } = await lobby();
  const hello = [...hellos].reverse().find((m) => m.data.host === false);
  const nonce = makeNonce();
  const commit = await commitLoadout(L3, nonce);
  // Nach dem Klick: neues Commitment und das dazu passende Aufdecken
  tamper('reveal-res', (m) => [withData(hello, { commit }), withData(m, { loadout: L3, nonce })]);
  A.room.hostStart('w');
  await until(() => A.v.netErrorKey === 'peerCommitMismatch', 'abgelehnt');
  await noGame(A, B);
  A.room.close(); B.room.close();
});

await test('Aufdecken: der Gast deckt nur das Commitment auf, das der Gastgeber nennt', async () => {
  const { A, B } = await lobby();
  tamper('reveal-req', (m) => [withData(m, { expect: NO_HASH })]);
  A.room.hostStart('w');
  await until(() => B.v.netErrorKey === 'startAborted', 'Gast lehnt ab');
  await noGame(A, B);
  A.room.close(); B.room.close();
});

await test('Aufdecken: nach einem abgebrochenen Start deckt der Gast nicht sofort wieder auf', async () => {
  const { A, B } = await lobby();
  tamper('reveal-res', () => []);
  A.room.hostStart('w');
  await until(() => A.v.netErrorKey === 'startTimeout', 'Start ohne Antwort');
  tap = null;
  await pause();
  A.room.hostStart('w');
  await until(() => B.v.netErrorKey === 'revealedAborted', 'Gast sperrt den zweiten Versuch');
  await noGame(A, B);
  A.room.hostStart('w');
  await until(() => A.v.game && B.v.game, 'der dritte Versuch gilt wieder');
  A.room.close(); B.room.close();
});

await test('Aufdecken: in laufender Partie deckt der Gast nichts auf', async () => {
  const reqs = record('reveal-req');
  const { code, A, B } = await started();
  const errs = record('reveal-err');
  deliver(code, reqs[0]);
  await until(() => errs.length, 'Ablehnung');
  assert.equal(errs[0].data.reason, 'in-game');
  assert.equal(B.v.netErrorKey, null);
  A.room.close(); B.room.close();
});

await test('Aufdecken: eine aufgedeckte Nonce wird nicht wiederverwendet', async () => {
  const msgs: any[] = [];
  tap = (m) => { msgs.push(m); };
  const { A, B } = await started();
  await pause();
  for (const [type, host, lo] of [['reveal-req', true, L1], ['reveal-res', false, L2]] as const) {
    const revealed = await commitLoadout(lo, msgs.find((m) => m.type === type).data.nonce);
    const last = [...msgs].reverse().find((m) => m.type === 'hello' && !!m.data.host === host);
    assert.notEqual(last.data.commit, revealed, host ? 'Gastgeber' : 'Gast');
  }
  A.room.close(); B.room.close();
});

await test('Aufdecken: bricht die Verbindung vor `start` ab, steigt der Gast beim Wiederverbinden ein', async () => {
  const { code, A, B } = await lobby();
  tamper('start', () => []);
  A.room.hostStart('w');
  await until(() => A.v.game, 'Partie beim Gastgeber');
  A.save();
  A.room.close();
  await pause();
  assert.equal(B.v.game, null);
  const A2 = await side(code, true, 'Anna', L1);
  await until(() => B.v.game && A2.v.peerConnected && B.v.peerConnected, 'Gast steigt ein');
  assert.deepEqual(B.v.game!.start, A2.v.game!.start);
  A2.room.close(); B.room.close();
});

await test('Protokoll: Gegner mit anderer Version gilt nicht als verbunden', async () => {
  const code = newCode();
  const A = await side(code, true, 'Anna', L1);
  const B = await side(code, false, 'Ben', L2, { compat: 'alt' });
  await until(() => A.v.netErrorKey === 'versionMismatch' && B.v.netErrorKey === 'versionMismatch', 'Meldung');
  await pause();
  assert.deepEqual([A.v.peerConnected, B.v.peerConnected], [false, false]);
  A.room.close(); B.room.close();
});

await test('Protokoll: was nur der Gastgeber schickt, wirkt beim Gastgeber nicht', async () => {
  const hellos = record('hello');
  const { code, A, B } = await lobby();
  const { from } = hellos.find((m) => m.data.host === false);
  const answers: string[] = [];
  tap = (m) => { if (m.type.startsWith('reveal-') && m.type !== 'reveal-req' || m.type === 'draft-ready') answers.push(m.type); };
  const id = makeNonce();
  for (const [type, data] of [
    ['lobby-cfg', { format: 'mirror', tc: '3+0', c960: true }],
    ['watchers', { n: 5 }],
    ['reveal-req', { matchId: id, hostColor: 'w', name: 'X', loadout: L1, nonce: makeNonce(), expect: NO_HASH }],
    ['draft-start', { matchId: id, hostColor: 'w', tc: 'none', name: 'X', nonce: makeNonce() }],
  ] as const) deliver(code, { from, type, data });
  await pause(60);
  assert.deepEqual([A.v.onlineFormat, A.v.onlineTc, A.v.c960, A.v.watchers, A.v.draftSession, A.v.netErrorKey], ['free', 'none', false, 0, null, null]);
  assert.deepEqual(answers, []);
  B.room.close(); A.room.close();
});

// ---------- Wiederaufnahme ----------
/** Partie, deren Gast gegangen ist; X steht im Raum und kennt die Herausforderung des Gastgebers. */
async function impostor() {
  const { code, A, B } = await played(['e2e4']);
  const { id, key } = A.v.game!;
  B.room.close();
  await until(() => A.v.peerGone, 'Gast weg');
  const X: Net = await connect(code);
  let chal = '';
  X.on('hello', (d) => { chal = d.chal; });
  await until(() => chal, 'hello vom Gastgeber');
  X.send('hello', { v: 'test', name: 'Ben', commit: 'c'.repeat(64), chal: makeNonce(), match: id, host: false });
  return { code, A, X, id: id!, key: key!, chal };
}

await test('Wiederaufnahme: `hello` mit der Partie-ID ohne Sitz-Nachweis zählt nicht als Gegner', async () => {
  const { A, X, id } = await impostor();
  X.send('act', { ply: 1, a: mv('e7e5') });
  X.send('draw-offer', { match: id, ply: 1 });
  X.send('emote', { match: id, id: 'gg' });
  await pause(60);
  assert.equal(A.v.peerConnected, false);
  assert.equal(A.v.game!.actions.length, 1);
  assert.equal(A.v.drawOffer, 'none');
  assert.deepEqual(A.reactions, []);
  X.leave(); A.room.close();
});

await test('Wiederaufnahme: falscher Sitz-Nachweis wird sofort abgewiesen', async () => {
  const { A, X, id } = await impostor();
  X.send('resume', { match: id, n: 1, proof: NO_HASH });
  await pause(60); // weit unter der Frist für Peers ohne Nachweis
  assert.equal(A.v.netErrorKey, 'intruder');
  assert.equal(A.v.peerConnected, false);
  X.leave(); A.room.close();
});

await test('Wiederaufnahme: ein mitgeschnittener Sitz-Nachweis gilt nicht noch einmal', async () => {
  const { code, A, B } = await played(['e2e4']);
  const { id } = A.v.game!;
  const rec = snapshot(B);
  B.room.close();
  await until(() => A.v.peerGone, 'Gast weg');
  const hellos: any[] = [], resumes: any[] = [];
  tap = (m) => { if (m.type === 'hello') hellos.push(m); if (m.type === 'resume') resumes.push(m); };
  writeJson(recKey(code, false), rec);
  const B2 = await side(code, false, 'Ben', L2);
  await until(() => A.v.peerConnected && B2.v.peerConnected, 'Ben ist zurück');
  const guest = hellos.find((m) => m.data.host === false).from;
  const old = resumes.find((m) => m.from === guest);
  B2.room.close();
  await until(() => A.v.peerGone, 'Gast wieder weg');
  const X: Net = await connect(code);
  await pause();
  X.send('hello', { v: 'test', name: 'Ben', commit: 'c'.repeat(64), chal: makeNonce(), match: id, host: false });
  X.send('resume', old.data);
  await pause(60); // weit unter der Frist für Peers ohne Nachweis
  assert.equal(A.v.netErrorKey, 'intruder');
  assert.equal(A.v.peerConnected, false);
  X.leave(); A.room.close();
});

// ---------- Übergabe ----------
await test('Übergabe: ohne Partieschlüssel löst niemand das Gerät ab', async () => {
  const { code, A, B } = await started();
  const X: Net = await connect(code);
  await pause();
  X.sendAll('takeover', makeTakeover(NO_HASH, A.v.game!.id!, 'h'));
  X.sendAll('takeover', { ...makeTakeover(A.v.game!.key!, A.v.game!.id!, 'h'), proof: NO_HASH });
  await pause(60);
  assert.deepEqual([A.v.handedOver, B.v.handedOver], [false, false]);
  X.leave(); A.room.close(); B.room.close();
});

await test('Übergabe: eine wiederholte oder alte `takeover`-Nachricht löst nichts ab', async () => {
  const { code, A, B } = await started();
  A.save();
  const { key, id } = A.v.game!;
  const sent = record('takeover');
  const A2 = await side(code, true, 'Anna', L1, { takeover: { key: key!, id: id!, seat: 'h', until: Date.now() + 30_000 } });
  await until(() => A.v.handedOver && A2.v.peerConnected, 'übergeben');
  const X: Net = await connect(code);
  await pause();
  X.sendAll('takeover', sent[0].data); // mitgehört und erneut gesendet
  X.sendAll('takeover', makeTakeover(key!, id!, 'h', Date.now() - 10 * 60_000));
  await pause(60);
  assert.equal(A2.v.handedOver, false);
  X.leave(); A2.room.close(); B.room.close();
});

await test('Übergabe: Zeit zwischen Erstellen und Öffnen des Links zählt mit, auch bei falscher Geräteuhr', async () => {
  for (const [skew, spent] of [[0, 30_000], [240_000, 30_000], [0, 190_000]]) {
    const { code, A, B } = await started('free', '3+0');
    move(A, mv('e2e4'));
    await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
    move(B, mv('e7e5'));
    await until(() => A.v.game!.actions.length === 2, 'Antwort beim Gastgeber');
    // Uhr des alten Geräts geht um `skew` nach, also die des neuen vor
    const rec = snapshot(A);
    const link = encodeHandover({ ...rec, clock: { ...rec.clock!, lastTick: rec.clock!.lastTick - skew } }, 'abc234', true, Date.now() - skew);
    const lost = spent > 180_000;
    if (lost) {
      A.room.close(); // nach Partieende löst `takeover` nichts mehr ab, das alte Gerät ist also zu
      await until(() => B.v.peerGone, 'altes Gerät weg');
    }
    mock.timers.tick(spent);
    if (lost) B.match.tick(); // Weiß ist beim Gegner schon auf Zeit gefallen
    const open = decodeHandover(link, Date.now());
    assert.ok(open.ok);
    const { state: _state, ...moved } = open.rec;
    writeJson(recKey(code, true), moved);
    const A2 = await side(code, true, 'Anna', L1, { takeover: { key: moved.key, id: moved.id, seat: 'h', until: Date.now() + 30_000 } });
    await until(() => (lost || A.v.handedOver) && A2.v.peerConnected, 'übergeben');
    await pause();
    if (lost) assert.deepEqual(A2.v.game!.s.result, { winner: 'b', reason: 'timeout' });
    const left = (p: Side) => clockRemaining(p.v.clock!, 'w', Date.now());
    assert.ok(Math.abs(left(A2) - left(B)) < 1_000, `Versatz ${skew}: ${left(A2)} statt ${left(B)}`);
    A2.room.close(); B.room.close();
  }
});

await test('Übergabe: der Gegner kann höchstens die Zeit abziehen, die der Link unterwegs war', async () => {
  const { code, A, B } = await started('free', '3+0');
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'Zug beim Gast');
  move(B, mv('e7e5'));
  await until(() => A.v.game!.actions.length === 2, 'Antwort beim Gastgeber');
  A.save();
  const { key, id } = A.v.game!;
  tap = (m) => (m.type === 'resume' ? [{ ...m, data: { ...m.data, ms: 0 } }] : undefined);
  const A2 = await side(code, true, 'Anna', L1, { takeover: { key: key!, id: id!, seat: 'h', until: Date.now() + 30_000 } });
  await until(() => A2.v.peerConnected, 'übergeben');
  assert.ok(clockRemaining(A2.v.clock!, 'w', Date.now()) > 178_000);
  A2.room.close(); B.room.close();
});

await test('Übergabe: der Nachweis wird nur gesendet, solange er gilt und noch nicht angenommen ist', async () => {
  const { code, A, B } = await started();
  A.save();
  const { key, id } = A.v.game!;
  const claim: TakeoverClaim = { key: key!, id: id!, seat: 'h', until: Date.now() + 30_000 };
  A.room.close();
  const sent = record('takeover');
  const expired = await side(code, true, 'Anna', L1, { takeover: { ...claim, until: Date.now() - 1 } });
  await until(() => expired.v.peerConnected, 'verbunden');
  assert.equal(sent.length, 0, 'abgelaufen');
  expired.room.close();
  let done = 0;
  const A2 = await side(code, true, 'Anna', L1, { takeover: claim, takeoverDone: () => { done++; } });
  await until(() => A2.v.peerConnected && B.v.peerConnected, 'verbunden');
  assert.equal(done, 1);
  const before = sent.length;
  const recB = snapshot(B);
  B.room.close();
  await until(() => A2.v.peerGone, 'Gast weg');
  writeJson(recKey(code, false), recB);
  const B2 = await side(code, false, 'Ben', L2);
  await until(() => A2.v.peerConnected && B2.v.peerConnected, 'Gast zurück');
  assert.equal(sent.length, before, 'angenommen');
  A2.room.close(); B2.room.close();
});

await test('Übergabe: eine gewertete Partie lässt sich nicht mit dem Partieschlüssel ablösen', async () => {
  const { code, A, B } = await rankedStarted();
  const X: Net = await connect(code);
  await pause();
  X.sendAll('takeover', makeTakeover(A.v.game!.key!, A.v.game!.id!, 'h'));
  await pause(60);
  assert.equal(A.v.handedOver, false);
  X.leave(); A.room.close(); B.room.close();
});

await test('Übergabe: eine beendete Partie bleibt auf ihrem Gerät', async () => {
  const { code, A, B } = await started();
  A.match.own({ t: 'resign', c: 'w' });
  await until(() => B.v.game!.s.result, 'Ende');
  const X: Net = await connect(code);
  await pause();
  X.sendAll('takeover', makeTakeover(A.v.game!.key!, A.v.game!.id!, 'h'));
  await pause(60);
  assert.equal(A.v.handedOver, false);
  X.leave(); A.room.close(); B.room.close();
});

// ---------- Gerätewechsel gewertet ----------
const rtake = (key: string, game: string | null = null) => ({ match: MATCH, seat: 'w', nonce: makeNonce(), at: Date.now(), sig: 'ok:' + key, game });

await test('Gerätewechsel gewertet: dasselbe `rtake` bekommt den Stand nur einmal', async () => {
  const { code, A, B } = await rankedStarted();
  const X: Net = await connect(code);
  const recs: unknown[] = [];
  X.onAny('rrec', (d) => recs.push(d));
  await pause();
  const m = rtake('anna-neu');
  X.sendAll('rtake', m);
  await until(() => recs.length, 'Stand');
  await pause(60);
  const once = recs.length;
  X.sendAll('rtake', m);
  await pause(60);
  assert.equal(recs.length, once);
  X.leave(); A.room.close(); B.room.close();
});

await test('Gerätewechsel gewertet: der Stand mit Partieschlüssel geht nur an den Anfragenden', async () => {
  const { code, A, B } = await rankedStarted();
  const X: Net = await connect(code);
  const Y: Net = await connect(code);
  const got: unknown[] = [], overheard: unknown[] = [];
  X.onAny('rrec', (d) => got.push(d));
  Y.onAny('rrec', (d) => overheard.push(d));
  await pause();
  X.sendAll('rtake', rtake('anna-neu'));
  await until(() => got.length, 'Stand');
  await pause(60);
  assert.deepEqual(overheard, []);
  X.leave(); Y.leave(); A.room.close(); B.room.close();
});

await test('Gerätewechsel gewertet: das Echo des eigenen Schlüssels löst das eigene Gerät nicht ab', async () => {
  const { code, A, B } = await rankedStarted();
  const X: Net = await connect(code);
  await pause();
  X.sendAll('rtake', rtake('anna-alt', A.v.game!.id!));
  await pause(60);
  assert.equal(A.v.handedOver, false);
  X.leave(); A.room.close(); B.room.close();
});

await test('Gerätewechsel gewertet: ein Stand für den anderen Sitz wird nicht übernommen', async () => {
  const { code, A, B } = await rankedStarted();
  localStorage.removeItem(recKey(code, false));
  let reopened = false;
  // Gast-Seite, aber mit der Farbe des Gastgebers: der gelieferte Stand passt nicht zum Sitz
  const N = await rankedSide(code, false, 'Anna', 'w', 'anna-neu', { resuming: true, reopen: () => { reopened = true; } });
  await pause(300);
  assert.equal(reopened, false);
  assert.equal(N.v.ranked!.resuming, true);
  N.room.close(); A.room.close(); B.room.close();
});

// ---------- Signierte Züge (die Signaturen sind nachgebaut: gültig ist genau "sig") ----------
const signedLog: RankedLog = {
  ...NO_LOG,
  own: async () => 'sig', ownDraw: async () => 'sig',
  foreign: async (_s, _a, sig) => sig === 'sig', foreignDraw: async (_s, sig) => sig === 'sig',
  catchup: async (_s, actions, sigs) => { const i = actions.findIndex((_, n) => (sigs as string[] | undefined)?.[n] !== 'sig'); return i < 0 ? actions.length : i; },
  sigs: (_from, actions) => actions.map(() => 'sig'),
};
const signed = { ...unranked, log: () => signedLog } as RankedPort;
/** Partie mit Signaturprüfung nach 1. e4. */
async function signedStarted() {
  const { code, A, B } = await lobby(newCode(), signed);
  A.room.hostStart('w');
  await until(() => A.v.game && B.v.game, 'Partie begonnen');
  move(A, mv('e2e4'));
  await until(() => B.v.game!.actions.length === 1, 'signierter Zug kommt an');
  return { code, A, B };
}

await test('Signierte Züge: ein Zug ohne gültige Signatur ändert die Stellung nicht', async () => {
  const { A, B } = await signedStarted();
  tamper('act', (m) => [withData(m, { sig: 'falsch' })]);
  move(B, mv('e7e5'));
  await pause(60);
  assert.equal(A.v.game!.actions.length, 1);
  A.room.close(); B.room.close();
});

await test('Signierte Züge: nachgeholt wird nur, was gültig signiert ist', async () => {
  for (const valid of [true, false]) {
    const { code, A, B } = await signedStarted();
    const rec = snapshot(B);
    B.room.close();
    await until(() => A.v.peerGone, 'Gast weg');
    writeJson(recKey(code, false), { ...rec, actions: [] });
    if (!valid) tamper('catchup', (m) => [withData(m, { sigs: ['falsch'] })]);
    const B2 = await side(code, false, 'Ben', L2, {}, signed);
    await until(() => A.v.peerConnected && B2.v.peerConnected, 'wieder verbunden');
    await pause(60);
    assert.equal(B2.v.game!.actions.length, valid ? 1 : 0);
    A.room.close(); B2.room.close();
    tap = null;
  }
});

await test('Signierte Züge: ein Remis-Angebot ohne gültige Signatur erscheint nicht', async () => {
  const { A, B } = await signedStarted();
  tamper('draw-offer', (m) => [withData(m, { sig: 'falsch' })]);
  A.draw.offer();
  await pause(60);
  assert.equal(B.v.drawOffer, 'none');
  A.room.close(); B.room.close();
});

await test('Signierte Züge: eine Remis-Zusage ohne gültige Signatur beendet nichts', async () => {
  const { A, B } = await signedStarted();
  A.draw.offer();
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  tamper('draw-reply', (m) => [withData(m, { sig: 'falsch' })]);
  B.draw.reply(true);
  await pause(60);
  assert.equal(A.v.game!.s.result, null);
  assert.equal(A.v.drawOffer, 'outgoing');
  A.room.close(); B.room.close();
});

// ---------- Remis-Antwort und Stummschaltung ----------
await test('Remis-Antwort: eine Zusage ohne eigenes Angebot beendet nichts', async () => {
  const { A, B } = await played(['e2e4']);
  B.room.send.drawReply({ match: B.v.game!.id, ply: 1, accept: true });
  await pause(60);
  assert.equal(A.v.game!.s.result, null);
  assert.equal(B.v.game!.s.result, null);
  A.room.close(); B.room.close();
});

await test('Stummschaltung: stumm kommt keine Reaktion an, danach wieder', async () => {
  const { A, B } = await started();
  const id = A.v.game!.id!;
  A.room.send.emote(id, 'gg');
  await until(() => B.reactions.length, 'Reaktion');
  assert.deepEqual(B.reactions, [['w', 'gg']]);
  B.v.emotesMuted = true;
  A.room.send.emote(id, 'wp');
  await pause(60);
  assert.equal(B.reactions.length, 1);
  B.v.emotesMuted = false;
  A.room.send.emote(id, 'thanks');
  await until(() => B.reactions.length === 2, 'wieder laut');
  A.room.close(); B.room.close();
});

await test('Reaktionen: unbekannte Kürzel und fremde Partien werden verworfen', async () => {
  const { A, B } = await started();
  A.room.send.emote(A.v.game!.id!, 'beschimpfung');
  A.room.send.emote(makeNonce(), 'gg');
  await pause(60);
  assert.deepEqual(B.reactions, []);
  A.room.close(); B.room.close();
});

// ---------- Nachrichten gelten nur für die laufende Partie oder Wahl und ihren Stand ----------
await test('Kartenwahl: ein Schritt zu einer anderen Wahl oder Schrittnummer zählt nicht', async () => {
  const { A, B } = await lobby();
  A.v.onlineFormat = 'draft';
  A.room.hostStart('b'); // Gast ist Weiß und sperrt zuerst
  await until(() => B.v.draftSession?.mode === 'online' && A.v.draftSession?.mode === 'online' && A.v.draftSession.guestNonce, 'Wahl begonnen');
  const ds = B.v.draftSession!;
  if (ds.mode !== 'online') throw new Error('kein Online-Draft');
  const ban = { matchId: ds.matchId, step: 0, slot: 'evo', kind: 'p' };
  B.room.send.draftBan({ ...ban, matchId: makeNonce() });
  B.room.send.draftBan({ ...ban, step: 1 });
  await pause(60);
  assert.equal(A.v.draftSession!.state.step, 0);
  A.room.close(); B.room.close();
});

await test('Laufende Partie: weder eine neue Partie noch eine neue Kartenwahl drängt sich darüber', async () => {
  const hellos = record('hello');
  const { code, A, B } = await started();
  const { from } = hellos.find((m) => m.data.host === true);
  const sent: string[] = [];
  tap = (m) => { sent.push(m.type); };
  A.room.hostStart('w');
  deliver(code, { from, type: 'draft-start', data: { matchId: makeNonce(), hostColor: 'w', tc: 'none', name: 'Anna', nonce: makeNonce() } });
  await pause(60);
  assert.deepEqual(sent, []);
  assert.equal(B.v.draftSession, null);
  A.room.close(); B.room.close();
});

await test('Nachrichten mit fremder Partie-ID oder falschem Anschluss ändern nichts', async () => {
  const hellos = record('hello');
  const { code, A, B } = await started('free', '3+0');
  const { from } = hellos.find((m) => m.data.host === true);
  const { id } = B.v.game!;
  const other = makeNonce();
  const send = (type: string, data: object) => deliver(code, { from, type, data });
  // Nachholen: fremde Partie oder ein Anfang, der nicht an den eigenen Stand anschließt
  send('catchup', { match: other, from: 0, actions: [mv('e2e4')] });
  send('catchup', { match: id, from: 1, actions: [mv('e2e4')] });
  send('draw-offer', { match: other, ply: 0 });
  await pause(60);
  assert.equal(B.v.game!.actions.length, 0);
  assert.equal(B.v.drawOffer, 'none');
  // Ergebnis: B hat zugesagt, eine Bestätigung für diese Partie würde also gelten
  A.draw.offer();
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  tap = (m) => (m.type === 'draw-reply' ? [] : undefined);
  B.draw.reply(true);
  send('end', { match: other, end: AGREED });
  await pause(60);
  assert.equal(B.v.game!.s.result, null);
  // Flagge: die eigene Uhr ist abgelaufen, eine Meldung für diese Partie würde also gelten
  const now = Date.now();
  B.v.clock = { ...createClock('3+0', now - 200_000), running: true, active: 'w', lastTick: now - 200_000 };
  send('flag', { match: other, c: 'w' });
  await pause(60);
  assert.equal(B.v.game!.s.result, null);
  A.room.close(); B.room.close();
});

// ---------- Gewertet: Beginn über den Server ----------
/** Frisch gefundene Partie: noch ohne Prüfsummen und Karten. */
async function found(format: 'free' | 'draft', tc: RoomView['onlineTc'] = 'none') {
  const code = newCode();
  const { db, data } = memoryDb({
    matches: [{
      id: MATCH, white: 'w', black: 'b', status: 'active', tc, format, created_at: new Date().toISOString(),
      key_w: signKeys.w.pub, key_b: signKeys.b.pub, keys_w: null, keys_b: null, loadout_w: null, loadout_b: null,
      seen_w: null, seen_b: null, equivocated: null,
    }],
    profiles: ['w', 'b'].map((id) => ({ id, rating: 1200, rd: 100, vol: 0.06, games: 20 })),
  });
  const seat = (color: Color, ranked: Partial<NonNullable<RoomView['ranked']>> = {}) => serverSeat(db, data, code, color, {
    format, tc, setup: { lo: format === 'draft' ? { evo: null, hero: null, champ: null } : color === 'w' ? L1 : L2, nonce: makeNonce() }, ...ranked,
  }, { onlineFormat: format, onlineTc: tc });
  return { code, data, seat };
}
const playing = (s: Ranked) => !!s.v.game?.id;

await test('Gewertet: die Partie beginnt von selbst über den Server, und die Direktverbindung findet sie', async () => {
  const f = await found('free', '3+0');
  const A = await f.seat('w'), B = await f.seat('b');
  await run([A, B], 30_000, () => playing(A) && playing(B) && A.v.peerConnected && B.v.peerConnected);
  assert.ok(playing(A) && playing(B), 'beide haben ein Brett');
  assert.ok(A.v.peerConnected && B.v.peerConnected, 'direkt verbunden');
  assert.equal(A.v.game!.id, B.v.game!.id);
  assert.deepEqual(A.v.game!.s, B.v.game!.s);
  assert.deepEqual(A.v.game!.s.loadout, { w: L1, b: L2 });
  assert.equal(A.v.clock!.running, false, 'keine Uhr vor dem ersten Zug');
  move(A, mv('e2e4'));
  await until(() => moves(B) === 1, 'Zug kommt direkt an');
  A.room.close(); B.room.close();
});

await test('Gewertet ganz ohne Direktverbindung: Beginn, Züge und Wiederherstellen nur über den Server', async () => {
  tap = () => [];
  const f = await found('free', '3+0');
  const A = await f.seat('w'), B = await f.seat('b');
  await run([A, B], 30_000, () => playing(A) && playing(B));
  assert.ok(playing(A) && playing(B));
  move(A, mv('e2e4'));
  await run([A, B], 20_000, () => moves(B) === 1);
  move(B, mv('e7e5'));
  await run([A, B], 20_000, () => moves(A) === 2);
  assert.deepEqual(A.v.game!.s, B.v.game!.s);
  // Ben öffnet die Partie auf einem leeren Gerät: Karten, Züge beider Seiten und Restzeiten kommen vom Server
  B.room.close();
  localStorage.removeItem(recKey(f.code, false));
  const N = await f.seat('b');
  await run([A, N], 30_000, () => playing(N));
  assert.deepEqual(N.v.game!.s, A.v.game!.s);
  assert.equal(N.v.game!.actions.length, 2);
  assert.ok(N.v.clock!.ms.b < 180_000 && N.v.clock!.running, 'Uhr mit Stand des Servers');
  A.room.close(); N.room.close();
});

await test('Gewertet abwechselnd wählen: signierte Schritte, danach beginnt die Partie mit den gewählten Karten', async () => {
  const f = await found('draft');
  const A = await f.seat('w'), B = await f.seat('b');
  await run([A, B], 30_000, () => A.v.draftSession && B.v.draftSession);
  assert.ok(A.v.draftSession && B.v.draftSession, 'beide wählen');
  for (let i = 0; i < 30 && !(playing(A) && playing(B)); i++) {
    const ds = A.v.draftSession ?? B.v.draftSession;
    if (ds?.mode !== 'online') break;
    const { actor } = draftProgress(ds.state);
    if (!actor) break;
    const p = actor === 'w' ? A : B;
    const m = draftOptions(ds.state)[0];
    const before = ds.state.step;
    p.draftStep(m.phase, m.slot, m.kind);
    await run([A, B], 20_000, () => [A, B].every((x) => !x.v.draftSession || (x.v.draftSession.mode === 'online' && x.v.draftSession.state.step > before)));
  }
  await run([A, B], 30_000, () => playing(A) && playing(B));
  assert.ok(playing(A) && playing(B), 'Partie begonnen');
  assert.deepEqual(A.v.game!.s, B.v.game!.s);
  assert.deepEqual(A.v.game!.s.loadout.w, f.data.matches[0].loadout_w);
  A.room.close(); B.room.close();
});

await test('Gewertet ohne Wertung beendet: das Brett ist gesperrt, der Grund steht bereit', async () => {
  const f = await found('free');
  const A = await f.seat('w'), B = await f.seat('b');
  await run([A, B], 30_000, () => playing(A) && playing(B));
  await A.room.deliver(MATCH, { status: 'abandoned', reason: 'no-first-move', ply: 0, records: [] });
  assert.deepEqual(A.v.ranked!.outcome, { status: 'abandoned', result: undefined, reason: 'no-first-move' });
  assert.ok(A.v.game!.s.result, 'kein Zug mehr möglich');
  A.room.close(); B.room.close();
});

await test('Gewertet ohne Wertung beendet: auch nach dem Neuladen kein Remis, sondern nicht gewertet', async () => {
  const f = await found('free');
  const A = await f.seat('w'), B = await f.seat('b');
  await run([A, B], 30_000, () => playing(A) && playing(B));
  await A.room.deliver(MATCH, { status: 'abandoned', reason: 'no-first-move', ply: 0, records: [] });
  assert.equal(A.v.game!.unrated, true);
  A.room.close(); B.room.close();
  writeJson(recKey(f.code, true), snapshot(A, { id: makeNonce() }));
  const again = await side(f.code, true, 'Anna', L1);
  assert.ok(again.v.game!.s.result);
  assert.equal(again.v.game!.unrated, true);
  again.room.close();
});

await test('Gewertet: ein neues Gerät hinterlegt vor der Kartenmeldung neu und spielt die Partie', async () => {
  const f = await found('free');
  const B = await f.seat('b');
  await run([B], 5000, () => f.data.matches[0].commit_b);
  B.room.close();
  const N = await f.seat('b', { setup: { lo: L3, nonce: makeNonce() } }), A = await f.seat('w');
  await run([A, N], 30_000, () => playing(A) && playing(N));
  assert.deepEqual(A.v.game?.s.loadout, { w: L1, b: L3 });
  A.room.close(); N.room.close();
});

await test('Gewertet: gilt beim Server ein anderer Zug als am Brett, beginnt es neu aus seinem Stand', async () => {
  const { data, seat } = await found('free');
  const A = await seat('w'), B = await seat('b');
  await run([A, B], 30_000, () => playing(A) && playing(B) && A.v.peerConnected && B.v.peerConnected);
  offline = true;
  move(A, mv('e2e4'));
  await until(() => moves(B) === 1, 'Zug beim Gast');
  move(B, mv('e7e5'));
  await run([A, B], 2000);
  // Anna hat das Gerät gewechselt, bevor der Zug beim Server war, und dort anders gezogen
  const later = await newKeyPair();
  data.matches[0].keys_w = [{ from: 0, key: later.pub }];
  const other = { ply: 0, kind: 'act' as const, by: 'w' as const, action: mv('d2d4') };
  data.records.push({ match: MATCH, ...other, sig: await signText(later.priv, recordText(MATCH, other, [])), at: new Date().toISOString(), got_at: null });
  offline = false;
  await run([B], 20_000, () => B.v.game?.actions[0] && moves(B) === 1);
  assert.deepEqual(B.v.game!.actions, [mv('d2d4')]);
  assert.equal(data.matches[0].equivocated, null);
  move(B, mv('g8f6'));
  await run([B], 20_000, () => data.records.length === 2);
  assert.equal(data.records.length, 2, 'die neue Antwort zählt');
  A.room.close(); B.room.close();
});

await test('Gewertet: ein abgelehntes Remis ist auch beim Server abgelehnt', async () => {
  const { A, B, data } = await serverGame();
  A.draw.offer();
  await until(() => B.v.drawOffer === 'incoming', 'Angebot beim Gast');
  B.draw.reply(false);
  await until(() => A.v.drawOffer === 'none', 'Ablehnung beim Gastgeber');
  await run([A, B], 15_000);
  assert.deepEqual(data.records.map((r) => r.by + r.kind).sort(), ['bnodraw', 'wdraw']);
  A.draw.offer();
  B.draw.offer();
  assert.deepEqual([A.v.drawOffer, B.v.drawOffer], ['none', 'none'], 'bei diesem Halbzug nicht noch einmal');
  move(A, mv('e2e4'));
  await until(() => moves(B) === 1, 'Zug beim Gast');
  B.draw.offer();
  await until(() => A.v.drawOffer === 'incoming', 'neuer Halbzug, neues Angebot');
  A.room.close(); B.room.close();
});

// ---------- Abbruch: wer selbst lange weg war ----------
const WHITE_WINS = { winner: 'w', reason: 'disconnect' } as const;
const BLACK_WINS = { winner: 'b', reason: 'disconnect' } as const;
const DRAW = { winner: null, reason: 'disconnect' } as const;
const result = (p: Side) => p.v.game!.s.result;
/** Takt jede Sekunde über `ms` gestellte Zeit, wie in der laufenden App. */
function beats(p: Side, ms: number) {
  for (let t = 0; t < ms; t += 1000) { mock.timers.tick(1000); p.match.tick(Date.now()); }
}
/** Tab zu (der letzte gesicherte Stand bleibt). */
function shut(p: Side) { p.save(); p.room.close(); }
/** Laufende Partie nach 1. e4, beide Tabs zu, `ms` vergehen. */
async function bothShut(ms: number) {
  const r = await played(['e2e4']);
  shut(r.A); shut(r.B);
  mock.timers.tick(ms);
  return r;
}
const backB = (code: string) => side(code, false, 'Ben', L2);
const backA = (code: string) => side(code, true, 'Anna', L1);

await test('Abbruch: wer 60 s weg war und niemanden mehr antrifft, verliert; der Sieg des Gegners bleibt', async () => {
  const { code, A, B } = await played(['e2e4']);
  shut(B);
  await until(() => A.v.peerGone, 'Gast weg');
  beats(A, 61_000);
  assert.deepEqual(result(A), WHITE_WINS);
  shut(A);
  const B2 = await backB(code);
  beats(B2, 59_000);
  assert.equal(result(B2), null, 'Frist, um doch noch jemanden anzutreffen');
  beats(B2, 2_000);
  assert.deepEqual(result(B2), WHITE_WINS);
  shut(B2);
  const A2 = await backA(code);
  const B3 = await backB(code);
  await until(() => A2.v.peerConnected && B3.v.peerConnected, 'wieder verbunden');
  await pause(60);
  assert.deepEqual([result(A2), result(B3)], [WHITE_WINS, WHITE_WINS]);
  A2.room.close(); B3.room.close();
});

await test('Abbruch: kürzer weg gewesen -> weiterspielen wie bisher, bleibt der andere weg, gewinnt man', async () => {
  const { code } = await bothShut(30_000);
  const B2 = await backB(code);
  beats(B2, 61_000);
  assert.deepEqual(result(B2), BLACK_WINS);
  B2.room.close();
});

await test('Abbruch: kurze Abwesenheiten zählen nicht zusammen, und Warten am offenen Tab ist keine', async () => {
  const { code, A, B } = await played(['e2e4']);
  beats(B, 100_000); // nichts passiert, nur der Takt hält den gesicherten Stand frisch
  B.room.close(); A.room.close();
  mock.timers.tick(40_000);
  const B2 = await backB(code);
  beats(B2, 10_000);
  B2.room.close();
  mock.timers.tick(40_000);
  const B3 = await backB(code);
  beats(B3, 61_000);
  assert.deepEqual(result(B3), BLACK_WINS);
  B3.room.close();
});

await test('Abbruch: alter gesicherter Stand ohne Lebenszeichen gilt nicht als lange Abwesenheit', async () => {
  const { code, B } = await bothShut(0);
  const { seenAt: _seenAt, ...old } = stored(B);
  writeJson(recKey(code, false), { ...old, at: longAgo() });
  const B2 = await backB(code);
  beats(B2, 61_000);
  assert.deepEqual(result(B2), BLACK_WINS);
  B2.room.close();
});

await test('Abbruch: Neuladen während des Wartens rettet den Rückkehrer nicht', async () => {
  const { code } = await bothShut(70_000);
  const B2 = await backB(code);
  beats(B2, 30_000);
  shut(B2);
  const B3 = await backB(code);
  beats(B3, 61_000);
  assert.deepEqual(result(B3), WHITE_WINS);
  B3.room.close();
});

await test('Abbruch: wer nach der Rückkehr den Gegner angetroffen hat, gewinnt wieder, wenn der danach geht', async () => {
  const { code } = await bothShut(70_000);
  const A2 = await backA(code);
  const B2 = await backB(code);
  await until(() => A2.v.peerConnected && B2.v.peerConnected, 'wieder verbunden');
  await pause(60);
  assert.deepEqual([result(A2), result(B2)], [null, null]);
  A2.room.close();
  await until(() => B2.v.peerGone, 'Gastgeber weg');
  beats(B2, 61_000);
  assert.deepEqual(result(B2), BLACK_WINS);
  B2.room.close();
});

await test('Abbruch: beide lange weg und jeder für sich aufgegeben -> Remis auf beiden Seiten', async () => {
  const { code } = await bothShut(70_000);
  const A2 = await backA(code);
  beats(A2, 61_000);
  assert.deepEqual(result(A2), BLACK_WINS);
  shut(A2);
  const B2 = await backB(code);
  beats(B2, 61_000);
  assert.deepEqual(result(B2), WHITE_WINS);
  const A3 = await backA(code);
  await until(() => A3.v.peerConnected && B2.v.peerConnected, 'wieder verbunden');
  await pause(60);
  assert.deepEqual([result(A3), result(B2)], [DRAW, DRAW]);
  A3.room.close(); B2.room.close();
});

await test('Abbruch: beide lange weg, der erste hat schon aufgegeben, der zweite trifft ihn an -> Remis', async () => {
  for (const first of ['host', 'guest'] as const) {
    const { code } = await bothShut(70_000);
    const early = first === 'host' ? await backA(code) : await backB(code);
    beats(early, 61_000);
    assert.ok(result(early));
    const late = first === 'host' ? await backB(code) : await backA(code);
    await until(() => early.v.peerConnected && late.v.peerConnected, 'wieder verbunden');
    await pause(60);
    assert.deepEqual([result(early), result(late)], [DRAW, DRAW]);
    early.room.close(); late.room.close();
  }
});

await test('Abbruch: nach langem Schlaf des Geräts verliert, wer niemanden mehr antrifft', async () => {
  const { A, B } = await played(['e2e4']);
  A.room.close();
  await until(() => B.v.peerGone, 'Gastgeber weg');
  beats(B, 10_000);
  mock.timers.tick(200_000); // Zeitgeber standen still
  B.match.tick(Date.now());
  assert.equal(result(B), null, 'nicht sofort beim Aufwachen');
  beats(B, 61_000);
  assert.deepEqual(result(B), WHITE_WINS);
  B.room.close();
});

await test('Abbruch: Schlaf und direkt danach fehlende Verbindung sind eine einzige Abwesenheit', async () => {
  const { A, B } = await played(['e2e4']);
  beats(B, 1_000);
  B.device.offline = true;
  mock.timers.tick(50_000); // Zeitgeber standen still
  B.match.tick(Date.now());
  A.room.close();
  await until(() => B.v.peerGone, 'Gastgeber weg');
  beats(B, 20_000);
  B.device.offline = false;
  beats(B, 62_000);
  assert.deepEqual(result(B), WHITE_WINS);
  B.room.close();
});

await test('Abbruch: eigene Verbindung 60 s weg bei offenem Tab -> kein Sieg offline, danach verloren', async () => {
  const { A, B } = await played(['e2e4']);
  B.device.offline = true;
  beats(B, 1_000);
  A.room.close();
  await until(() => B.v.peerGone, 'Gastgeber weg');
  beats(B, 90_000);
  assert.equal(result(B), null, 'offline lässt sich nichts feststellen');
  B.device.offline = false;
  beats(B, 59_000);
  assert.equal(result(B), null);
  beats(B, 2_000);
  assert.deepEqual(result(B), WHITE_WINS);
  B.room.close();
});

await test('Abbruch: kurze eigene Aussetzer pausieren die Frist nur, sie zählen nicht zusammen', async () => {
  const { A, B } = await played(['e2e4']);
  A.room.close();
  await until(() => B.v.peerGone, 'Gastgeber weg');
  for (let i = 0; i < 3; i++) {
    B.device.offline = true;
    beats(B, 30_000);
    B.device.offline = false;
    beats(B, 5_000);
  }
  assert.equal(result(B), null, 'Aussetzer zusammen zählen nicht als lange Abwesenheit');
  beats(B, 40_000); // zusammen rund 55 s mit Verbindung
  assert.equal(result(B), null);
  beats(B, 8_000);
  assert.deepEqual(result(B), BLACK_WINS);
  B.room.close();
});

await test('Abbruch: Aussetzer von 1 s alle 50 s halten die Frist nicht ewig an', async () => {
  const { A, B } = await played(['e2e4']);
  A.room.close();
  await until(() => B.v.peerGone, 'Gastgeber weg');
  const blip = () => {
    B.device.offline = true;
    beats(B, 1_000);
    B.device.offline = false;
  };
  beats(B, 49_000);
  blip();
  beats(B, 8_000);
  assert.equal(result(B), null, 'die Aussetzer selbst zählen nicht mit');
  beats(B, 6_000);
  assert.deepEqual(result(B), BLACK_WINS);
  B.room.close();
});

await test('Abbruch: eigener Aussetzer nach langer Abwesenheit lässt die Frist gegen einen selbst stehen', async () => {
  const { code } = await bothShut(70_000);
  const B2 = await backB(code);
  beats(B2, 30_000);
  B2.device.offline = true;
  beats(B2, 45_000);
  B2.device.offline = false;
  beats(B2, 35_000);
  assert.deepEqual(result(B2), WHITE_WINS);
  B2.room.close();
});

await test('Abbruch: ohne eigene Verbindung läuft keine Anzeige und keine Frist', async () => {
  const { A, B } = await played(['e2e4']);
  A.room.close();
  await until(() => B.v.peerGone, 'Gastgeber weg');
  assert.equal(forfeitPending(B.match.view(B.v.game!)), true);
  B.device.offline = true;
  assert.equal(forfeitPending(B.match.view(B.v.game!)), false);
  B.room.close();
});

/** Beide lange weg und wieder verbunden, die Partie läuft weiter. */
async function bothBack() {
  const { code } = await bothShut(70_000);
  const A = await backA(code);
  const B = await backB(code);
  await until(() => A.v.peerConnected && B.v.peerConnected, 'wieder verbunden');
  await pause(60);
  return { A, B };
}
/** `from` meldet mit seiner nächsten Nachricht zusätzlich diese Ergebnisse. */
async function reportEnd(from: Side, ...ends: object[]) {
  const match = from.v.game!.id!;
  let done = false;
  tap = (m) => {
    if (done || m.type !== 'emote') return;
    done = true;
    return ends.map((end) => ({ ...m, type: 'end', data: { match, end } }));
  };
  from.room.send.emote(match, 'gg');
  await pause(60);
  tap = null;
}

await test('Abbruch: nach weiteren Zügen ergibt eine spätere Abbruch-Meldung nicht mehr Remis', async () => {
  for (const side of ['eigener Zug', 'fremder Zug'] as const) {
    const { A, B } = await bothBack();
    move(B, mv('e7e5'));
    await until(() => A.v.game!.actions.length === 2, 'Zug beim Gastgeber');
    const [to, from, wins] = side === 'eigener Zug' ? [B, A, BLACK_WINS] : [A, B, WHITE_WINS];
    await reportEnd(from, wins);
    assert.deepEqual(result(to), wins, side);
    A.room.close(); B.room.close();
  }
});

await test('Abbruch: in der Revanche ergibt eine Abbruch-Meldung nicht mehr Remis', async () => {
  const { A, B } = await bothBack();
  A.match.own({ t: 'resign', c: 'w' });
  await until(() => result(B), 'Aufgabe beim Gast');
  await until(() => A.v.peerCommit && B.v.peerCommit, 'bereit für die Revanche');
  await pause();
  A.room.hostStart('b');
  await until(() => B.v.game!.me === 'w' && A.v.game!.me === 'b', 'Revanche begonnen');
  await reportEnd(A, WHITE_WINS);
  assert.deepEqual(result(B), WHITE_WINS);
  A.room.close(); B.room.close();
});

await test('Abbruch: nur die erste Ergebnis-Meldung nach dem Wiederverbinden zählt als beidseitig weg', async () => {
  const { A, B } = await bothBack();
  await reportEnd(A, { winner: null, reason: 'agreement' }, BLACK_WINS);
  assert.deepEqual(result(B), BLACK_WINS);
  A.room.close(); B.room.close();
});

console.log(`\n${count} Raum-Szenarien bestanden`);
