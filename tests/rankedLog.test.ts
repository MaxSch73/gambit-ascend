// Zugprotokoll der gewerteten Partie (src/lib/rankedLog.ts) mit echtem WebCrypto und Fake-Server:
// node --no-warnings tests/rankedLog.test.ts
import assert from 'node:assert/strict';
import { newGame, play, type Action, type Color, type Loadout, type State } from '../src/core/chess.ts';
import { newKeyPair, recordText, signText, verifyRecord, type RankedRecord, type SeatKeys } from '../src/core/ranked.ts';
import { commitLoadout } from '../src/lib/protocol.ts';
import type { Reply } from '../src/core/rankedFlow.ts';
import { createRankedLog, type LogState, type RankedServer } from '../src/lib/rankedLog.ts';

let count = 0;
const test = async (name: string, fn: () => Promise<void>) => { await fn(); count++; console.log('ok ' + name); };

const LO: Loadout = { evo: 'p', hero: 'n', champ: 'q' };
const MATCH = 'match-1';
const [W, B] = [await newKeyPair(), await newKeyPair()];
const seat = (pub: string, changes: SeatKeys['changes'] = []): SeatKeys => ({ first: pub, changes });

function fakeServer(keys: Record<Color, SeatKeys> = { w: seat(W.pub), b: seat(B.pub) }) {
  const log: string[] = [];
  const got: RankedRecord[] = [];
  let clock = 0;
  const srv = {
    keys, acts: [] as { ply: number; action: Action }[], fail: false, status: 'active',
    failSetup: false, committed: false, commits: [] as string[], reports: [] as { lo: Loadout; nonce: string }[],
    /** Stand des Servers; ohne Angabe gilt alles als angenommen. */
    ply: undefined as number | undefined, deliver: [] as RankedRecord[], have: [] as number[],
    wait: (ms: number) => { clock += ms; },
    log, got,
    server: {
      // Rückgabetypen ausgeschrieben: srv verweist auf sich selbst, sonst TS7022
      submit: async (_m: string, recs: RankedRecord[], have: number): Promise<Reply> => {
        if (srv.fail) throw new Error('offline');
        log.push(`submit:${recs.length}`); got.push(...recs); srv.have.push(have);
        return { status: srv.status, ply: srv.ply ?? Number.MAX_SAFE_INTEGER, records: srv.deliver, ...(srv.committed ? { committed: true } : {}) };
      },
      keys: async (): Promise<Record<Color, SeatKeys>> => srv.keys,
      acts: async (): Promise<{ ply: number; action: Action }[]> => srv.acts,
      register: async () => { log.push('register'); },
      commit: async (_m: string, commit: string) => { if (srv.failSetup) throw new Error('offline'); log.push('commit'); srv.commits.push(commit); },
      report: async (_m: string, lo: Loadout, nonce: string) => { if (srv.failSetup) throw new Error('offline'); log.push('report'); srv.reports.push({ lo, nonce }); },
      sleep: async () => {},
      now: () => (clock += 1000), // jede Abfrage eine Sekunde später: die 500-ms-Sperre für frisches Laden greift nicht
    } satisfies RankedServer,
  };
  return srv;
}

/** Weiß signiert als Gegner (für Tests, in denen wir Schwarz sind). */
const signAs = (k: typeof W, ply: number, by: Color, kind: 'act' | 'draw', action?: Action) =>
  signText(k.priv, recordText(MATCH, { ply, kind, by, action }));

const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
const [e2e4, e7e5, g1f3] = [mv('e2e4'), mv('e7e5'), mv('g1f3')];
const after = (...as: Action[]): State => as.reduce((s, a) => play(s, a)!, newGame(LO, LO));
const settle = () => new Promise((r) => setImmediate(r)); // Einreichen läuft nur in Microtasks, die sind dann durch

await test('eigener Zug: gültige Signatur, sofort eingereicht', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'w', priv: W.priv, server: f.server });
  const sig = await log.own(newGame(LO, LO), e2e4);
  await settle();
  assert.ok(await verifyRecord(f.keys, MATCH, { ply: 0, kind: 'act', by: 'w', action: e2e4, sig }));
  assert.deepEqual(f.log, ['submit:1']);
  assert.equal(f.got[0].sig, sig);
});

await test('Beginn: Prüfsumme, dann Meldung, sobald beide liegen; nach einem Fehlschlag erneut', async () => {
  const f = fakeServer();
  const setup = { lo: LO, nonce: 'a'.repeat(32) };
  const log = createRankedLog({ match: MATCH, color: 'w', priv: W.priv, pub: W.pub, setup, server: f.server });
  f.failSetup = true;
  await log.flush();
  assert.deepEqual(f.log, ['register', 'submit:0'], 'das Lebenszeichen geht trotzdem raus');
  f.failSetup = false;
  f.log.length = 0;
  await log.flush();
  assert.deepEqual(f.log, ['register', 'commit', 'submit:0']);
  assert.deepEqual(f.commits, [await commitLoadout(setup.lo, setup.nonce)]);
  // Der Gegner hat hinterlegt: jetzt melden, und bei Fehlschlag beim nächsten Durchlauf erneut
  f.committed = true;
  f.failSetup = true;
  f.log.length = 0;
  await log.flush();
  await settle();
  assert.ok(f.reports.length === 0);
  f.failSetup = false;
  await log.flush();
  assert.deepEqual(f.reports, [setup]);
  f.log.length = 0;
  await log.flush();
  assert.deepEqual(f.log, ['submit:0'], 'Erledigtes wird nicht wiederholt');
});

await test('Beginn: solange kein Brett da ist, geht jede Antwort mit Karten an den Raum', async () => {
  const f = fakeServer();
  const got: Reply[] = [];
  const submit = f.server.submit;
  const cards = { nonce: { w: 'a'.repeat(32), b: 'b'.repeat(32) }, loadout: { w: LO, b: LO } };
  f.server.submit = async (...a) => ({ ...(await submit(...a)), cards });
  const log = createRankedLog({ match: MATCH, color: 'w', priv: W.priv, server: f.server, have: () => -1, deliver: (r) => void got.push(r) });
  await log.flush();
  assert.deepEqual(got.map((r) => r.cards), [cards]);
});

await test('Aufgabe: by ist die aufgebende Farbe, nicht die am Zug', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server });
  const resign: Action = { t: 'resign', c: 'b' };
  const sig = await log.own(after(e2e4, e7e5), resign); // Weiß am Zug, Schwarz gibt auf
  await settle();
  assert.equal(f.got[0].by, 'b');
  assert.ok(await verifyRecord(f.keys, MATCH, { ply: 2, kind: 'act', by: 'b', action: resign, sig }));
});

await test('fremder Zug mit falscher Signatur wird abgelehnt und nicht gemerkt', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server });
  const s0 = newGame(LO, LO);
  assert.equal(await log.foreign(s0, e2e4, await signAs(B, 0, 'w', 'act', e2e4)), false, 'mit fremdem Schlüssel signiert');
  assert.equal(await log.foreign(s0, e2e4, 42), false, 'keine Zeichenkette');
  await settle();
  assert.equal(f.got.length, 0);
  assert.equal(await log.foreign(s0, e2e4, await signAs(W, 0, 'w', 'act', e2e4)), true);
  await settle();
  assert.equal(f.got.length, 1);
});

await test('Catchup mit falscher dritter Signatur übernimmt nur zwei Züge', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server });
  const sigs = [await signAs(W, 0, 'w', 'act', e2e4), await signAs(B, 1, 'b', 'act', e7e5), 'kaputt'];
  assert.equal(await log.catchup(newGame(LO, LO), [e2e4, e7e5, g1f3], sigs), 2);
  assert.deepEqual(log.sigs(0, [e2e4, e7e5, g1f3]), [sigs[0], sigs[1], '']);
  assert.deepEqual(log.sigs(1, [e7e5]), [sigs[1]], 'Index ab from');
});

await test('Remis-Signatur für den falschen Halbzug wird verworfen', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server });
  const s1 = after(e2e4);
  assert.equal(await log.foreignDraw(s1, await signAs(W, 0, 'w', 'draw')), false);
  assert.equal(await log.foreignDraw(s1, await signAs(W, 1, 'w', 'draw')), true);
  const mine = await log.ownDraw(s1);
  assert.ok(await verifyRecord(f.keys, MATCH, { ply: 1, kind: 'draw', by: 'b', sig: mine }));
});

await test('Gerätewechsel des Gegners: Zug mit neuem Schlüssel gilt nach frischem Laden', async () => {
  const W2 = await newKeyPair();
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server });
  assert.equal(await log.foreign(newGame(LO, LO), e2e4, await signAs(W, 0, 'w', 'act', e2e4)), true);
  f.keys = { ...f.keys, w: seat(W.pub, [{ from: 2, key: W2.pub }]) };
  const s2 = after(e2e4, e7e5);
  assert.equal(await log.foreign(s2, g1f3, await signAs(W2, 2, 'w', 'act', g1f3)), true);
  assert.equal(await log.foreign(after(e2e4, e7e5, g1f3, mv('b8c6')), mv('f1c4'), await signAs(W, 4, 'w', 'act', mv('f1c4'))), false, 'alter Schlüssel gilt nicht mehr');
});

await test('trusted: Stand, der den Zügen beim Server widerspricht, wird abgelehnt', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'w', priv: W.priv, server: f.server });
  f.acts = [{ ply: 0, action: e2e4 }];
  const start = { w: { name: 'A', loadout: LO }, b: { name: 'B', loadout: LO }, hostColor: 'w' as Color };
  const rec = (actions: Action[]) => ({ id: 'g', start, actions }) as never;
  const sig1 = await signAs(B, 1, 'b', 'act', e7e5);
  assert.equal(await log.trusted(rec([e2e4, e7e5]), ['', sig1]), true);
  assert.equal(await log.trusted(rec([g1f3, e7e5]), ['', sig1]), false, 'anderer erster Zug als beim Server');
  assert.equal(await log.trusted(rec([e2e4, e7e5]), ['', 'falsch']), false, 'unbekannter Zug ohne gültige Signatur');
  assert.equal(await log.trusted(rec([]), []), false, 'kürzer als der Server');
});

await test('aus gespeichertem Stand wird nur der Rest eingereicht, Änderungen gehen an onChange', async () => {
  const f = fakeServer();
  const old: RankedRecord = { ply: 0, kind: 'act', by: 'w', action: e2e4, sig: await signAs(W, 0, 'w', 'act', e2e4) };
  let saved: LogState | null = null;
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server, saved: { recs: [old], sent: 1 }, onChange: (st) => (saved = st) });
  await log.own(after(e2e4), e7e5);
  await settle();
  assert.deepEqual(f.log, ['submit:1']);
  assert.equal(f.got[0].ply, 1);
  assert.equal(saved!.recs.length, 2);
  assert.equal(saved!.sent, 2);
});

await test('Serverfehler beim Einreichen: nichts geht verloren, flush schickt nach; nach Partieende nichts mehr', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'w', priv: W.priv, server: f.server });
  f.fail = true;
  await log.own(newGame(LO, LO), e2e4);
  await settle();
  assert.equal(f.got.length, 0);
  f.fail = false;
  f.status = 'done';
  await log.flush();
  assert.equal(f.got.length, 1);
  await log.own(after(e2e4, e7e5), g1f3);
  await settle();
  assert.equal(f.got.length, 1, 'Server hat entschieden: kein weiteres Einreichen');
});

await test('was beim Server über seinem Stand liegt, wird erneut eingereicht, bis er es hat', async () => {
  const f = fakeServer();
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server, have: () => 2 });
  f.ply = 0; // der Zug von Weiß ist noch nicht angekommen, der eigene darum nicht angenommen
  await log.own(after(e2e4), e7e5);
  await settle();
  assert.deepEqual(f.have, [2]);
  f.ply = 2;
  await log.flush();
  assert.equal(f.got.length, 2);
  assert.equal(f.got[1].ply, 1);
  await log.flush();
  assert.equal(f.got.length, 2, 'angenommen: nicht noch einmal');
});

await test('Nachgeliefertes geht vor dem Ende an den Empfänger', async () => {
  const f = fakeServer();
  const seen: string[] = [];
  let done = false;
  const log = createRankedLog({
    match: MATCH, color: 'b', priv: B.priv, server: f.server, onChange: (st) => (done = st.done),
    deliver: async (r) => { seen.push(`${r.status}:${r.records.length}:${done}`); },
  });
  await log.flush();
  assert.deepEqual(seen, [], 'nichts Neues');
  f.status = 'done';
  f.deliver = [{ ply: 0, kind: 'act', by: 'w', action: e2e4, sig: 'x' }];
  await log.flush();
  assert.deepEqual(seen, ['done:1:false']);
  assert.equal(done, true);
});

await test('Takt: sonst alle 10 s, ohne Gegner alle 3 s', async () => {
  const f = fakeServer();
  let urgent = false;
  const log = createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server, urgent: () => urgent });
  const beats = async (ms: number) => {
    const before = f.log.length;
    f.wait(ms);
    log.beat();
    await settle();
    return f.log.length > before;
  };
  assert.equal(await beats(0), true, 'gleich beim ersten Mal');
  assert.equal(await beats(5000), false);
  assert.equal(await beats(5000), true);
  urgent = true;
  assert.equal(await beats(3000), true);
  urgent = false;
  assert.equal(await beats(3000), false);
});

await test('kam ein Zug nur über den Server, bleibt es beim schnellen Abruf, auch nach dem Neuladen', async () => {
  const f = fakeServer();
  let saved: LogState | undefined;
  const make = () => createRankedLog({ match: MATCH, color: 'b', priv: B.priv, server: f.server, saved, onChange: (st) => (saved = st) });
  let log = make();
  const beats = async (ms: number) => {
    const before = f.log.length;
    f.wait(ms);
    log.beat();
    await settle();
    return f.log.length > before;
  };
  f.deliver = [{ ply: 0, kind: 'act', by: 'w', action: e2e4, sig: await signAs(W, 0, 'w', 'act', e2e4) }];
  await beats(0);
  f.deliver = [];
  assert.equal(await log.foreign(after(e2e4, e7e5), g1f3, await signAs(W, 2, 'w', 'act', g1f3)), true);
  await settle();
  assert.equal(await beats(3000), true, 'ein direkt angekommener Zug ändert daran nichts');
  log = make();
  await beats(0);
  assert.equal(await beats(3000), true, 'auch nach dem Neuladen');
});

console.log(`\n${count} Zugprotokoll-Tests bestanden`);
