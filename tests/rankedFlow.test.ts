// Ablauf der Edge Function (speichern, abrechnen) mit beiden Datenbank-Adaptern: node --no-warnings tests/rankedFlow.test.ts
import assert from 'node:assert/strict';
import type { Action, Color, Loadout } from '../src/core/chess.ts';
import { ABORT_MS, DELIVERY_BUFFER_MS, GRACE_MS, SETUP_MS, actionKey, bodyKey, judge, newKeyPair, recordText, signText, type RankedRecord } from '../src/core/ranked.ts';
import { commitLoadout } from '../src/lib/protocol.ts';
import { applyDraftMove, botDraftMove, combineMirrorSeed, createDraft, draftProgress, isDraftComplete, rollMirrorLoadout } from '../src/lib/modes.ts';
import { settle, store, submit, sweep, SWEEP_LIMIT, type MatchRow, type RankedDb } from '../src/core/rankedFlow.ts';
import { memoryDb } from './rankedMemory.ts';

// Erst zur Laufzeit geladen: der Adapter gehört zu Deno (typgeprüft von `npm run fn:check`), tsc soll ihm nicht folgen.
const { supabaseDb, userId } = await import(new URL('../supabase/functions/ranked/db.ts', import.meta.url).href);

let count = 0;
const test = async (name: string, fn: () => void | Promise<void>) => { await fn(); count++; console.log('ok', name); };

const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
const MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const T0 = Date.parse('2026-01-01T12:00:00Z');
const NONE = { evo: null, hero: null, champ: null };
const keys = { w: await newKeyPair(), b: await newKeyPair() };

const match = (over: Partial<MatchRow> = {}): MatchRow => ({
  id: 'm1', white: 'u1', black: 'u2', status: 'active', tc: '5+0', created_at: new Date(T0).toISOString(),
  key_w: keys.w.pub, key_b: keys.b.pub, keys_w: null, keys_b: null, loadout_w: NONE, loadout_b: NONE,
  seen_w: null, seen_b: null, equivocated: null, format: 'free', ...over,
});
const profiles = () => ['u1', 'u2'].map((id) => ({ id, rating: 1200, rd: 100, vol: 0.06, games: 20 }));

/** Vorgeschichte einer Zugfolge, wie die Signatur sie bindet. */
const line = (...ucis: string[]) => ucis.map((u) => actionKey(mv(u)));
/** Zug nach der Folge `before`, wahlweise mit einem anderen Schlüssel der Seite signiert. */
async function signed(ply: number, uci: string, before: string[] = MATE, key?: { priv: JsonWebKey }): Promise<RankedRecord> {
  const by: Color = ply % 2 ? 'b' : 'w';
  const r = { ply, kind: 'act' as const, by, action: mv(uci) };
  return { ...r, sig: await signText((key ?? keys[by]).priv, recordText('m1', r, line(...before))) };
}
/** Remis-Zustimmung oder Ablehnung nach der Folge `before`. */
async function drawRec(ply: number, by: Color, kind: 'draw' | 'nodraw' = 'draw', before: string[] = MATE): Promise<RankedRecord> {
  const r = { ply, kind, by };
  return { ...r, sig: await signText(keys[by].priv, recordText('m1', r, line(...before))) };
}
const mate = await Promise.all(MATE.map((u, i) => signed(i, u)));

await test('Züge einreichen: Lebenszeichen, speichern, werten', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  data.now = T0 + 1000;
  const first = await submit(db, 'u1', 'm1', mate.slice(0, 2), T0 + 1000);
  assert.deepEqual([first!.status, first!.ply], ['active', 2]);
  assert.equal(data.matches[0].seen_w, new Date(T0 + 1000).toISOString());
  const last = await submit(db, 'u2', 'm1', mate, T0 + 2000);
  assert.deepEqual([last!.status, last!.result, last!.reason], ['done', 'b', 'mate']);
  assert.equal(data.matches[0].result, 'b');
  assert.ok(data.profiles[1].rating > 1200 && data.profiles[0].rating < 1200);
  const late = await submit(db, 'u1', 'm1', [], T0 + 3000);
  assert.deepEqual([late!.status, late!.result, late!.reason, late!.ply], ['done', 'b', 'mate', 4]);
  assert.deepEqual(late!.records.map((r) => [r.ply, r.by]), [[1, 'b'], [3, 'b']], 'auch nach dem Ende kommen die Züge der Gegenseite');
});

await test('fremde oder unbekannte Partie', async () => {
  const { db } = memoryDb({ matches: [match()] });
  assert.equal(await submit(db, 'u3', 'm1', [], T0), null);
  assert.equal(await submit(db, 'u1', 'm2', [], T0), null);
});

await test('zwei Züge für denselben Halbzug: die Seite wird vermerkt', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  await store(db, match(), 'w', [mate[0]]);
  await store(db, match(), 'w', [await signed(0, 'e2e4')]);
  assert.equal(data.matches[0].equivocated, 'w');
});

await test('Sweep bricht alte Partien ohne Zug ab', async () => {
  const { db, data } = memoryDb({ matches: [match(), match({ id: 'm2', status: 'done' })] });
  assert.deepEqual(await sweep(db, T0 + ABORT_MS + 1), { settled: 1, failed: [], next: null });
  assert.equal(data.matches[0].status, 'abandoned');
});

/** Laufende Partien m000…, je zwei mit derselben Anlagezeit, in umgekehrter Reihenfolge abgelegt. */
const many = (n: number) => Array.from({ length: n }, (_, i) =>
  match({ id: 'm' + String(i).padStart(3, '0'), created_at: new Date(T0 + Math.floor(i / 2)).toISOString() })).reverse();
const active = (data: { matches: MatchRow[] }) => data.matches.filter((m) => m.status === 'active').map((m) => m.id);

await test('Sweep blättert über alle Seiten, älteste zuerst, auch wenn beendete Partien herausfallen', async () => {
  const { db, data } = memoryDb({ matches: many(450), pageSize: 200 });
  const order: string[] = [];
  const watched: RankedDb = { ...db, abandon: (id, at) => (order.push(id), db.abandon(id, at)) };
  assert.deepEqual(await sweep(watched, T0 + 2 * ABORT_MS), { settled: 450, failed: [], next: null });
  assert.deepEqual(active(data), []);
  assert.deepEqual(order, many(450).map((m) => m.id).reverse());
});

await test('Sweep: ein Fehler in einer Partie hält die übrigen nicht auf und wird gemeldet', async () => {
  const { db, data } = memoryDb({ matches: many(5) });
  const failing: RankedDb = { ...db, records: async (id) => { if (id === 'm001') throw new Error('weg'); return db.records(id); } };
  const run = await sweep(failing, T0 + 2 * ABORT_MS);
  assert.equal(run.settled, 4);
  assert.deepEqual(run.failed.map((f) => f.id), ['m001']);
  assert.match(String(run.failed[0].error), /weg/);
  assert.deepEqual(active(data), ['m001']);
});

await test('Sweep: je Aufruf begrenzt, der nächste macht an der Marke weiter', async () => {
  const { db, data } = memoryDb({ matches: many(SWEEP_LIMIT + 300), pageSize: 200 });
  const now = T0 + 2 * ABORT_MS;
  const first = await sweep(db, now);
  assert.ok(first.next && first.settled >= SWEEP_LIMIT && first.settled < SWEEP_LIMIT + 200);
  const second = await sweep(db, now, first.next);
  assert.equal(first.settled + second.settled, SWEEP_LIMIT + 300);
  assert.equal(second.next, null);
  assert.deepEqual(active(data), []);
});

await test('Supabase: laufende Partien seitenweise nach Anlagezeit und ID', async () => {
  const calls: unknown[][] = [];
  const query: unknown = new Proxy({}, {
    get: (_, p: string) => p === 'then'
      ? (done: (v: unknown) => void) => done({ data: [], error: null })
      : (...args: unknown[]) => (calls.push([p, ...args]), query),
  });
  const db: RankedDb = supabaseDb({ from: () => query });
  await db.activeMatches(null);
  assert.deepEqual(calls.slice(1), [['eq', 'status', 'active'], ['order', 'created_at'], ['order', 'id'], ['limit', 200]]);
  calls.length = 0;
  await db.activeMatches({ created_at: '2026-01-01T12:00:00.123456+00:00', id: 'm1' });
  assert.deepEqual(calls.at(-1), ['or', 'created_at.gt."2026-01-01T12:00:00.123456+00:00",and(created_at.eq."2026-01-01T12:00:00.123456+00:00",id.gt."m1")']);
});

await test('Wertung wird neu gerechnet, wenn sich die Profile dazwischen ändern', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  let reads = 0;
  const flaky: RankedDb = { ...db, profiles: async (ids) => {
    const ps = await db.profiles(ids);
    if (reads++ === 0) data.profiles[0].games++;
    return ps;
  } };
  await store(db, match(), 'w', mate);
  assert.deepEqual(await settle(flaky, match(), T0 + 2000), { status: 'done', result: 'b', reason: 'mate' });
  assert.equal(reads, 2);
});

await test('Fehler eines Adapters: der Ablauf wirft, die Partie bleibt laufend', async () => {
  const late = T0 + ABORT_MS + 1;
  const run = async (broken: keyof RankedDb, records: unknown[], now: number) => {
    const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
    const failing: RankedDb = { ...db, [broken]: async () => { throw new Error('db ' + broken); } };
    await assert.rejects(submit(failing, 'u1', 'm1', records, now), new RegExp('db ' + broken));
    assert.equal(data.matches[0].status, 'active', broken);
  };
  for (const broken of ['match', 'setSeen', 'records', 'addRecords', 'profiles', 'applyResult', 'markReceived'] as const) await run(broken, broken === 'markReceived' ? mate.slice(0, 2) : mate, T0 + 2000);
  await run('abandon', [], late);
  await run('setEquivocated', [mate[0], await signed(0, 'e2e4')], T0);
});

/** Supabase-Client, dessen Anfragen je Tabelle (bzw. RPC, Anmeldung) die vorgegebene Antwort liefern. */
function client(answers: Record<string, { data?: unknown; error?: unknown }>) {
  const writes: string[] = [];
  const query = (name: string): unknown => {
    const q: unknown = new Proxy({}, {
      get: (_, p: string) => p === 'then'
        ? (done: (v: unknown) => void) => done({ data: null, error: null, ...answers[name] })
        : () => { if (p === 'update' || p === 'upsert') writes.push(name); return q; },
    });
    return q;
  };
  return { writes, from: query, rpc: query, auth: { getUser: async () => ({ data: { user: null }, error: null, ...answers.auth }) } };
}
const error = { message: 'weg', code: '57014' };

await test('Supabase: eine gescheiterte Abfrage beendet keine Partie', async () => {
  const rows = mate.map((r, i) => ({ ply: r.ply, kind: r.kind, by: r.by, action: r.action, at: new Date(T0 + i * 1000).toISOString() }));
  for (const [answers, now] of [
    [{ match_records: { error } }, T0 + ABORT_MS + 1],
    [{ match_records: { data: rows }, profiles: { error } }, T0 + 4000],
  ] as const) {
    const c = client(answers);
    await assert.rejects(settle(supabaseDb(c), match(), now), /weg/);
    assert.deepEqual(c.writes, []);
  }
});

await test('Supabase: jeder Fehler wirft, auch beim Schreiben', async () => {
  const db: RankedDb = supabaseDb(client({ matches: { error }, match_records: { error }, profiles: { error }, apply_result: { error }, add_records: { error } }));
  const calls: Record<keyof RankedDb, () => Promise<unknown>> = {
    match: () => db.match('m1'),
    activeMatches: () => db.activeMatches(null),
    records: () => db.records('m1'),
    addRecords: () => db.addRecords('m1', 0, [mate[0]]),
    profiles: () => db.profiles(['u1']),
    setSeen: () => db.setSeen('m1', 'w', new Date(T0).toISOString()),
    setEquivocated: () => db.setEquivocated('m1', 'w'),
    abandon: () => db.abandon('m1', new Date(T0).toISOString()),
    setLoadouts: () => db.setLoadouts('m1', NONE, NONE),
    markReceived: () => db.markReceived('m1', 'w', [0], new Date(T0).toISOString()),
    setReason: () => db.setReason('m1', 'b', 'mate'),
    applyResult: () => db.applyResult({ p_match: 'm1', p_res: 'd', p_rating_w: 1, p_rd_w: 1, p_vol_w: 1, p_games_w: 1, p_rating_b: 1, p_rd_b: 1, p_vol_b: 1, p_games_b: 1 }),
  };
  for (const [name, call] of Object.entries(calls)) await assert.rejects(call(), /weg/, name);
});

await test('Supabase: geänderte Partienzahl ist kein Fehler', async () => {
  const db: RankedDb = supabaseDb(client({ apply_result: { error: { message: 'profil geändert', code: '40001' } } }));
  assert.equal(await db.applyResult({ p_match: 'm1', p_res: 'd', p_rating_w: 1, p_rd_w: 1, p_vol_w: 1, p_games_w: 1, p_rating_b: 1, p_rd_b: 1, p_vol_b: 1, p_games_b: 1 }), false);
});

await test('Anmeldung: ungültiges Token ist kein Konto, eine Störung wirft', async () => {
  assert.equal(await userId(client({ auth: { data: { user: { id: 'u1' } } } }), 'x'), 'u1');
  for (const status of [400, 401, 403, 404]) assert.equal(await userId(client({ auth: { error: { status, message: 'weg' } } }), 'x'), null);
  for (const status of [0, 429, 500, undefined]) await assert.rejects(userId(client({ auth: { error: { status, message: 'weg' } } }), 'x'), /weg/);
});

// ---------- Annahme ----------
const stored = (data: ReturnType<typeof memoryDb>['data']) => data.records.map((r) => `${r.ply}${r.by}${r.kind}`);
/** 3+0, ohne Karten; Weiß ist u1. */
const blitz = () => memoryDb({ matches: [match({ tc: '3+0' })], profiles: profiles() });
const LIMIT = 180_000;

await test('gespeichert wird nur, was zum Stand passt: höhere Halbzüge und die falsche Seite verfallen', async () => {
  const { db, data } = blitz();
  const wrongSide = { ply: 1, kind: 'act' as const, by: 'w' as const, action: mv('e7e5') };
  await submit(db, 'u2', 'm1', [await signed(1999, 'a7a6'), { ...wrongSide, sig: await signText(keys.w.priv, recordText('m1', wrongSide, line(...MATE))) }, mate[0]], T0);
  assert.deepEqual(stored(data), ['0wact']);
  const reply = await submit(db, 'u1', 'm1', [mate[2]], T0);
  assert.deepEqual(stored(data), ['0wact'], 'Lücke vor Halbzug 2');
  assert.equal(reply!.ply, 1);
});

await test('eine Einreichung zählt fortlaufend, auch unsortiert', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  await store(db, match(), 'w', [mate[2], mate[0], mate[1]]);
  assert.deepEqual(stored(data), ['0wact', '1bact', '2wact']);
});

await test('ein illegaler Zug am richtigen Halbzug wird gespeichert und verliert', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  await submit(db, 'u2', 'm1', [mate[0], await signed(1, 'e7e4'), await signed(2, 'e2e4', ['f2f3', 'e7e4'])], T0);
  assert.deepEqual(stored(data), ['0wact', '1bact']);
  assert.equal(data.matches[0].result, 'w');
  assert.equal(data.matches[0].reason, 'illegal');
});

await test('Remis-Zustimmung nur bis zum aktuellen Halbzug, Aufgabe nur für die eigene Seite', async () => {
  const { db, data } = blitz();
  const foreignResign = { ply: 0, kind: 'act' as const, by: 'b' as const, action: { t: 'resign' as const, c: 'w' as const } };
  await store(db, match(), 'w', [mate[0], await drawRec(1, 'b'), await drawRec(2, 'b'), { ...foreignResign, sig: await signText(keys.b.priv, recordText('m1', foreignResign, [])) }]);
  assert.deepEqual(stored(data).sort(), ['0wact', '1bdraw']);
});

await test('gleichzeitige Einreichungen: jeder Zug einmal, lückenlos, mit erstem Empfangszeitpunkt', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  data.now = T0 + 1000;
  await Promise.all([
    submit(db, 'u1', 'm1', mate.slice(0, 3), T0 + 1000),
    submit(db, 'u2', 'm1', mate.slice(0, 3), T0 + 1000, 0),
  ]);
  assert.deepEqual(stored(data).sort(), ['0wact', '1bact', '2wact']);
  assert.ok(data.records.every((r) => r.got_at === new Date(T0 + 1000).toISOString()), 'beide Seiten haben alles');
});

// ---------- Zustellung und Uhr ----------
await test('nur an den Server geschickter Zug: die Gegenseite bekommt ihn, ihre Uhr läuft erst ab dann', async () => {
  const { db, data } = blitz();
  data.now = T0;
  await submit(db, 'u1', 'm1', [mate[0]], T0);
  await submit(db, 'u2', 'm1', [mate[0], mate[1]], T0);
  const later = T0 + LIMIT + GRACE_MS + 1000;
  data.now = later;
  const reply = await submit(db, 'u1', 'm1', [], later, 1);
  assert.equal(reply!.status, 'active', 'kein Zeitsieg');
  assert.equal(reply!.ply, 2);
  assert.deepEqual(reply!.records, [mate[1]], 'mit Signatur');
  assert.equal(data.records[1].got_at, new Date(later).toISOString());
});

await test('Empfang zählt nur einmal; wer den Zug hat und schweigt, verliert', async () => {
  const { db, data } = blitz();
  data.now = T0;
  await submit(db, 'u2', 'm1', [mate[0], mate[1]], T0);
  await submit(db, 'u1', 'm1', [], T0 + 10_000, 1);
  const got = data.records[1].got_at;
  await submit(db, 'u1', 'm1', [], T0 + 30_000, 2);
  await submit(db, 'u1', 'm1', [mate[1]], T0 + 40_000, 1);
  assert.equal(data.records[1].got_at, got);
  const end = await submit(db, 'u1', 'm1', [], T0 + 10_000 + LIMIT + GRACE_MS + 1, 2);
  assert.deepEqual([end!.status, end!.result, end!.reason], ['done', 'b', 'timeout']);
});

await test('nimmt die Gegenseite nichts an, läuft ihre Uhr spätestens nach dem Zustellpuffer', async () => {
  const { db, data } = blitz();
  data.now = T0;
  await submit(db, 'u2', 'm1', [mate[0], mate[1]], T0);
  // Lebenszeichen ohne Abruf der Züge
  const before = await submit(db, 'u1', 'm1', [], T0 + DELIVERY_BUFFER_MS + LIMIT, 99);
  assert.equal(before!.status, 'active');
  const after = await submit(db, 'u1', 'm1', [], T0 + DELIVERY_BUFFER_MS + LIMIT + GRACE_MS + 1, 99);
  assert.deepEqual([after!.status, after!.result], ['done', 'b']);
});

await test('der Zustellpuffer ist 30 s', () => {
  assert.equal(DELIVERY_BUFFER_MS, 30_000);
});

await test('der Zustellpuffer gilt je Seite für die ganze Partie', () => {
  const lo = { w: NONE, b: NONE };
  // Weiß bekommt jeden Zug von Schwarz erst 20 s später und zieht dann sofort
  const acts = [
    { ply: 0, by: 'w' as const, action: mv('g1f3'), at: 0, gotAt: 0 },
    { ply: 1, by: 'b' as const, action: mv('g8f6'), at: 0, gotAt: 20_000 },
    { ply: 2, by: 'w' as const, action: mv('f3g1'), at: 20_000, gotAt: 20_000 },
    { ply: 3, by: 'b' as const, action: mv('f6g8'), at: 20_000, gotAt: 40_000 },
  ];
  // Vom zweiten Verzug sind nur noch 10 s gedeckt, die übrigen 10 s gehen von der Uhr ab
  const verdict = (now: number) => judge({ lo, acts, draws: [], equivocated: null, tc: '3+0', startedAt: 0, now, seen: { w: now, b: now } });
  assert.equal(verdict(30_000 + LIMIT + GRACE_MS).result, null);
  assert.equal(verdict(30_000 + LIMIT + GRACE_MS + 1).result, 'b');
});

await test('Supabase: Züge werden seitenweise gelesen, bis alle da sind', async () => {
  const all = Array.from({ length: 1203 }, (_, i) => ({ ply: i }));
  const ranges: [number, number][] = [];
  const q = { from: () => q, select: () => q, eq: () => q, order: () => q, range: (a: number, b: number) => { ranges.push([a, b]); return Promise.resolve({ data: all.slice(a, b + 1), error: null }); } };
  assert.equal((await supabaseDb(q).records('m1')).length, 1203);
  assert.ok(ranges.every(([a, b]) => b - a < 1000));
});

// ---------- Karten: Prüfsumme, Meldung, Fristen ----------
const LO_W: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
const LO_B: Loadout = { evo: 'p', hero: 'r', champ: 'q' };
const NW = 'a'.repeat(32), NB = 'b'.repeat(32);
const sec = (s: number) => T0 + s * 1000;
const iso = (s: number) => new Date(sec(s)).toISOString();
/** Partie vor dem Beginn: beide Prüfsummen liegen; `reported`: wer wann gemeldet hat. */
async function fresh(format: string, reported: Partial<Record<Color, number>> = {}, over: Partial<MatchRow> = {}) {
  const meld = (c: Color) => (reported[c] === undefined ? {} : {
    [`setup_${c}`]: { ...(c === 'w' ? LO_W : LO_B), nonce: c === 'w' ? NW : NB }, [`setup_at_${c}`]: iso(reported[c]!),
  });
  return memoryDb({
    matches: [match({
      format, tc: '3+0', loadout_w: null, loadout_b: null,
      commit_w: await commitLoadout(LO_W, NW), commit_b: await commitLoadout(LO_B, NB), ...meld('w'), ...meld('b'), ...over,
    })],
    profiles: profiles(),
  });
}
const row = (d: { matches: MatchRow[] }) => d.matches[0];
const outcome = (r: { status: string; result?: string; reason?: string } | null) => [r!.status, r!.result, r!.reason];

await test('Karten: Spiegelpartie wird aus beiden Nonces gewürfelt, freie Wahl übernimmt die Meldungen', async () => {
  const mirror = await fresh('mirror', { w: 1, b: 1 });
  const reply = await submit(mirror.db, 'u1', 'm1', [], sec(2), -1);
  const rolled = rollMirrorLoadout(combineMirrorSeed(NW, NB));
  assert.deepEqual(reply!.cards, { nonce: { w: NW, b: NB }, loadout: { w: rolled, b: rolled } });
  assert.deepEqual([row(mirror.data).loadout_w, row(mirror.data).loadout_b], [rolled, rolled]);
  const free = await fresh('free', { w: 1, b: 1 });
  assert.deepEqual((await submit(free.db, 'u1', 'm1', [], sec(2), -1))!.cards!.loadout, { w: LO_W, b: LO_B });
});

await test('Karten: eine Meldung, die nicht zur Prüfsumme passt, verliert; passen beide nicht, keine Wertung', async () => {
  const other = { ...LO_B, nonce: 'c'.repeat(32) };
  const one = await fresh('mirror', { w: 1, b: 1 }, {});
  row(one.data).setup_b = other;
  assert.deepEqual(outcome(await submit(one.db, 'u1', 'm1', [], sec(2))), ['done', 'w', 'bad-report']);
  assert.equal(row(one.data).reason, 'bad-report');
  const both = await fresh('mirror', { w: 1, b: 1 });
  row(both.data).setup_w = other;
  row(both.data).setup_b = other;
  assert.deepEqual(outcome(await submit(both.db, 'u1', 'm1', [], sec(2))), ['abandoned', undefined, 'bad-report']);
});

await test('Karten: wer zwei Minuten nach dem Gegner nicht meldet, verliert; meldet niemand, keine Wertung', async () => {
  const one = await fresh('free', { w: 10 });
  const early = await submit(one.db, 'u1', 'm1', [], sec(10) + SETUP_MS);
  assert.deepEqual([early!.status, early!.committed, early!.cards], ['active', true, undefined]);
  assert.deepEqual(outcome(await submit(one.db, 'u1', 'm1', [], sec(10) + SETUP_MS + 1)), ['done', 'w', 'no-report']);
  const none = await fresh('free', {}, { commit_w: null, commit_b: null });
  assert.equal((await submit(none.db, 'u1', 'm1', [], T0 + SETUP_MS))!.status, 'active');
  assert.deepEqual(outcome(await submit(none.db, 'u1', 'm1', [], T0 + SETUP_MS + 1)), ['abandoned', undefined, 'no-setup']);
});

await test('Karten: vorher nimmt der Server keinen Zug an', async () => {
  const d = await fresh('free', { w: 1 });
  const reply = await submit(d.db, 'u1', 'm1', [mate[0]], sec(2));
  assert.deepEqual([reply!.ply, d.data.records.length], [0, 0]);
});

await test('erster Zug: ist Weiß weg oder zu langsam, verliert Weiß, solange Schwarz da ist', async () => {
  const at = async (s: number, seen: { w: number | null; b: number | null }) => {
    const d = await fresh('free', { w: 0, b: 0 }, { seen_w: seen.w === null ? null : iso(seen.w), seen_b: seen.b === null ? null : iso(seen.b) });
    await sweep(d.db, sec(s));
    return [row(d.data).status, row(d.data).result, row(d.data).reason];
  };
  assert.deepEqual(await at(89, { w: null, b: 89 }), ['active', undefined, undefined]);
  assert.deepEqual(await at(91, { w: null, b: 90 }), ['done', 'b', 'no-first-move']);
  assert.deepEqual(await at(91, { w: 80, b: 90 }), ['active', undefined, undefined]);
  assert.deepEqual(await at(601, { w: 600, b: 600 }), ['done', 'b', 'no-first-move']);
  assert.deepEqual(await at(601, { w: 600, b: 400 }), ['abandoned', undefined, 'no-first-move']);
  assert.deepEqual(await at(91, { w: null, b: null }), ['abandoned', undefined, 'no-first-move']);
});

await test('Wiederherstellen: alle Einträge beider Seiten und die Restzeiten', async () => {
  const d = await fresh('free', { w: 0, b: 0 });
  d.data.now = sec(5);
  await submit(d.db, 'u1', 'm1', [mate[0]], sec(5));
  await submit(d.db, 'u2', 'm1', [], sec(10), 0);
  d.data.now = sec(20);
  await submit(d.db, 'u2', 'm1', [mate[1]], sec(20), 1);
  const reply = await submit(d.db, 'u1', 'm1', [], sec(25), -1);
  assert.deepEqual(reply!.records, [mate[0], mate[1]]);
  assert.deepEqual(reply!.clock, { w: LIMIT - 0, b: LIMIT - 10_000 });
});

// ---------- Abwechselnd wählen ----------
/** Ein vollständiger Ablauf, Schritt für Schritt vom jeweiligen Wähler signiert. */
async function draftSteps(): Promise<RankedRecord[]> {
  let state = createDraft();
  const out: RankedRecord[] = [];
  while (!isDraftComplete(state)) {
    const by = draftProgress(state).actor!;
    const step = botDraftMove(state, 0)!;
    const r = { ply: state.step, kind: 'draft' as const, by, step };
    out.push({ ...r, sig: await signText(keys[by].priv, recordText('m1', r, out.map(bodyKey))) });
    state = applyDraftMove(state, by, step)!;
  }
  return out;
}
const steps = await draftSteps();
const user = (c: Color) => (c === 'w' ? 'u1' : 'u2');

await test('Wählen: jeder reicht seine Schritte ein, am Ende stehen die Karten fest', async () => {
  const d = await fresh('draft', { w: 0, b: 0 });
  let reply = null;
  for (const [i, r] of steps.entries()) {
    d.data.now = sec(i + 1);
    reply = await submit(d.db, user(r.by), 'm1', [r], sec(i + 1), -1);
  }
  assert.equal(d.data.records.length, steps.length);
  assert.ok(reply!.cards!.loadout, 'Karten stehen fest');
  assert.deepEqual(reply!.records.at(-1), steps.at(-1));
  assert.deepEqual(row(d.data).loadout_w, reply!.cards!.loadout!.w);
  // Danach zählt die Zeit für den ersten Zug ab dem letzten Schritt
  assert.equal((await submit(d.db, 'u2', 'm1', [], sec(steps.length + 80), -1))!.status, 'active');
});

await test('Wählen: nur wer dran ist; zwei verschiedene Schritte für denselben Platz verlieren', async () => {
  const d = await fresh('draft', { w: 0, b: 0 });
  const first = steps[0];
  const wrong = { ...first, by: (first.by === 'w' ? 'b' : 'w') as Color };
  await submit(d.db, user(wrong.by), 'm1', [{ ...wrong, sig: await signText(keys[wrong.by].priv, recordText('m1', wrong, [])) }], sec(1));
  assert.equal(d.data.records.length, 0, 'fremder Schritt');
  await submit(d.db, user(first.by), 'm1', [first], sec(2));
  const deviant = { ...first, step: { ...first.step!, kind: first.step!.kind === 'n' ? 'b' as const : 'n' as const } };
  // Die Gegenseite legt den abweichend signierten Schritt vor, den sie direkt bekommen hat
  const end = await submit(d.db, user(wrong.by), 'm1', [{ ...deviant, sig: await signText(keys[first.by].priv, recordText('m1', deviant, [])) }], sec(3));
  assert.deepEqual(outcome(end), ['done', wrong.by, 'equivocation']);
});

await test('Wählen: wer nicht wählt, verliert; vor dem ersten Schritt ohne Gegenüber keine Wertung', async () => {
  const actor = steps[0].by, rest: Color = actor === 'w' ? 'b' : 'w';
  const d = await fresh('draft', { w: 0, b: 0 });
  assert.equal((await submit(d.db, user(rest), 'm1', [], sec(80)))!.status, 'active');
  assert.deepEqual(outcome(await submit(d.db, user(rest), 'm1', [], sec(100))), ['done', rest, 'absent']);
  const alone = await fresh('draft', { w: 0, b: 0 });
  await sweep(alone.db, sec(100));
  assert.deepEqual([row(alone.data).status, row(alone.data).reason], ['abandoned', 'no-setup']);
});

// ---------- Gerätewechsel: gezeigte Einträge gelten weiter ----------
const later = await newKeyPair();
/** Weiß hat ab Halbzug `from` einen neuen Schlüssel. */
const switched = (from: number, over: Partial<MatchRow> = {}) => match({ tc: '3+0', keys_w: [{ from, key: later.pub }], ...over });

await test('Gerätewechsel: ein gezeigter Zug gilt, wenn die Gegenseite ihn vorlegt; ein anderer danach zählt nicht', async () => {
  const { db, data } = memoryDb({ matches: [switched(2)], profiles: profiles() });
  data.now = T0;
  const shown = await signed(2, 'g2g4', MATE);
  await submit(db, 'u2', 'm1', [mate[0], mate[1], shown, mate[3]], T0);
  assert.equal(data.matches[0].reason, 'mate', 'gezeigter Zug und Antwort zählen');
  const second = memoryDb({ matches: [switched(2)], profiles: profiles() });
  second.data.now = T0;
  await submit(second.db, 'u2', 'm1', [mate[0], mate[1], shown], T0);
  const reply = await submit(second.db, 'u1', 'm1', [await signed(2, 'a2a3', MATE, later)], T0, 3);
  assert.deepEqual([reply!.status, reply!.ply, second.data.matches[0].equivocated], ['active', 3, null], 'kein Verlust, das Gespeicherte bleibt');
  assert.deepEqual(reply!.records, [shown], 'der Einreicher erfährt, was gilt');
});

await test('Gerätewechsel: war der andere Zug zuerst da, verliert die Antwort auf den gezeigten nicht', async () => {
  const { db, data } = memoryDb({ matches: [switched(2)], profiles: profiles() });
  data.now = T0;
  const second = await signed(2, 'a2a3', MATE, later);
  await submit(db, 'u1', 'm1', [mate[0], mate[1], second], T0);
  // Schwarz hat g2g4 gesehen und darauf mattgesetzt; nach a2a3 wäre d8h4 legal, aber nie so gemeint
  const reply = await submit(db, 'u2', 'm1', [await signed(2, 'g2g4'), mate[3]], T0, 4);
  assert.deepEqual([reply!.status, reply!.ply, data.matches[0].equivocated], ['active', 3, null]);
  assert.deepEqual(reply!.records, [second]);
  // Auf den geltenden Zug darf Schwarz neu antworten, ohne doppelt signiert zu haben
  const again = await submit(db, 'u2', 'm1', [await signed(3, 'a7a6', ['f2f3', 'e7e5', 'a2a3'])], T0, 4);
  const claim = await submit(db, 'u1', 'm1', [mate[3]], T0, 4);
  assert.deepEqual([again!.ply, claim!.status, data.matches[0].equivocated], [4, 'active', null]);
});

await test('Gerätewechsel: das alte Gerät reicht nach dem Wechsel selbst nichts mehr ein', async () => {
  const { db, data } = memoryDb({ matches: [switched(0)], profiles: profiles() });
  await submit(db, 'u1', 'm1', [mate[0]], T0);
  assert.equal(data.records.length, 0);
});

await test('Wählen: ein gezeigter Schritt gilt auch nach dem Gerätewechsel, die Antwort darauf ist nicht unzulässig', async () => {
  const first = steps[0], cheat = first.by, victim: Color = cheat === 'w' ? 'b' : 'w';
  const next = steps.findIndex((s) => s.by === victim);
  const shown = steps.slice(0, next + 1);
  const d = await fresh('draft', { w: 0, b: 0 }, { ['keys_' + cheat]: [{ from: 0, key: later.pub }] });
  await submit(d.db, user(victim), 'm1', shown, sec(1), -1);
  assert.equal(d.data.records.length, shown.length);
  const deviant = { ...first, step: { ...first.step!, kind: first.step!.kind === 'n' ? 'b' as const : 'n' as const } };
  const reply = await submit(d.db, user(cheat), 'm1', [{ ...deviant, sig: await signText(later.priv, recordText('m1', deviant, [])) }], sec(2), -1);
  assert.deepEqual([reply!.status, row(d.data).equivocated], ['active', null]);
});

await test('gleichzeitige Einreichung: kommt ein anderer Zug dazwischen, wird neu geprüft statt darauf aufgebaut', async () => {
  const { db, data } = memoryDb({ matches: [switched(2)], profiles: profiles() });
  data.now = T0;
  await submit(db, 'u1', 'm1', mate.slice(0, 2), T0);
  let once = true;
  const racing: RankedDb = { ...db, addRecords: async (id, known, records) => {
    if (once) { once = false; await db.addRecords(id, known, [await signed(2, 'a2a3', MATE, later)]); }
    return db.addRecords(id, known, records);
  } };
  const reply = await submit(racing, 'u2', 'm1', [mate[2], mate[3]], T0, 4);
  assert.deepEqual([reply!.status, reply!.ply], ['active', 3]);
  assert.deepEqual(stored(data), ['0wact', '1bact', '2wact']);
});

// ---------- Remis und Uhr ----------
await test('Remis: ein abgelehntes Angebot löst niemand mehr ein; die Ablehnung legt nur vor, wer sie bekommen hat', async () => {
  for (const [from, refused] of [['u1', true], ['u2', false]] as const) {
    const { db, data } = blitz();
    data.now = T0;
    await submit(db, 'u1', 'm1', [mate[0], await drawRec(1, 'w')], T0);
    data.now = T0 + 1000;
    await submit(db, from, 'm1', [await drawRec(1, 'b', 'nodraw')], T0 + 1000, 1);
    data.now = T0 + 5000;
    const end = await submit(db, 'u2', 'm1', [await drawRec(1, 'b')], T0 + 5000, 1);
    assert.deepEqual([end!.status, end!.reason], refused ? ['active', undefined] : ['done', 'agreement']);
  }
});

await test('Remis: wer angeboten hat, kann es nicht allein zurücknehmen', async () => {
  const { db, data } = blitz();
  data.now = T0;
  await submit(db, 'u1', 'm1', [mate[0], await drawRec(1, 'w', 'nodraw'), await drawRec(1, 'w')], T0);
  const end = await submit(db, 'u2', 'm1', [await drawRec(1, 'w'), await drawRec(1, 'b')], T0, 1);
  assert.deepEqual([end!.status, end!.reason], ['done', 'agreement']);
});

await test('Uhr: war der Server weg, zählt ein später eingereichter Zug, den der Gegner schon beantwortet hat', async () => {
  const { db, data } = blitz();
  data.now = T0;
  await submit(db, 'u2', 'm1', mate.slice(0, 1), T0);
  data.now = T0 + LIMIT + GRACE_MS + 60_000;
  const back = await submit(db, 'u2', 'm1', mate.slice(1, 3), data.now, 3);
  assert.deepEqual([back!.status, back!.ply, back!.clock], ['active', 3, { w: LIMIT, b: LIMIT }]);
});

await test('Remis: nach Ablauf der eigenen Uhr rettet eine Zusage nicht mehr', async () => {
  const { db, data } = blitz();
  data.now = T0;
  await submit(db, 'u2', 'm1', [mate[0]], T0);
  await submit(db, 'u1', 'm1', [await drawRec(1, 'w')], T0, 1);
  const late = T0 + LIMIT + GRACE_MS + 1;
  data.now = late;
  assert.deepEqual(outcome(await submit(db, 'u2', 'm1', [await drawRec(1, 'b')], late, 1)), ['done', 'w', 'timeout']);
});

await test('Uhr: ein Zug nach abgelaufener Zeit zählt nicht, auch wenn vorher niemand abgerechnet hat', async () => {
  for (const [tc, limit] of [['3+0', LIMIT], ['none', 10 * 60_000]] as const) {
    for (const [over, want] of [[0, 'mate'], [1, 'timeout']] as const) {
      const { db, data } = memoryDb({ matches: [match({ tc })], profiles: profiles() });
      data.now = T0;
      await submit(db, 'u2', 'm1', mate.slice(0, 3), T0);
      data.now = T0 + limit + GRACE_MS + over;
      const end = await submit(db, 'u2', 'm1', [mate[3]], data.now, 3);
      assert.deepEqual(outcome(end), ['done', over ? 'w' : 'b', want], tc);
    }
  }
});

await test('Empfang: ging die Antwort verloren, zählt der nächste Abruf, begrenzt durch den Zustellpuffer', async () => {
  const { db, data } = blitz();
  data.now = T0;
  await submit(db, 'u2', 'm1', [mate[0], mate[1]], T0);
  await submit(db, 'u1', 'm1', [], T0 + 1000, 1); // die Antwort darauf kommt nie an
  await submit(db, 'u1', 'm1', [], T0 + 12_000, 1);
  assert.equal(data.records[1].got_at, new Date(T0 + 12_000).toISOString());
  await submit(db, 'u1', 'm1', [], T0 + 20_000, 2);
  assert.equal(data.records[1].got_at, new Date(T0 + 12_000).toISOString(), 'er hat ihn: bleibt');
  data.now = T0 + 25_000;
  await submit(db, 'u1', 'm1', [mate[2]], T0 + 25_000, 3);
  await submit(db, 'u1', 'm1', [], T0 + 29_000, 0);
  assert.equal(data.records[1].got_at, new Date(T0 + 12_000).toISOString(), 'schon beantwortet: bleibt');
});

await test('Karten: wer keine Prüfsumme hinterlegt, verliert gegen den, der es getan hat', async () => {
  const d = await fresh('free', {}, { commit_b: null });
  assert.equal((await submit(d.db, 'u1', 'm1', [], T0 + SETUP_MS))!.status, 'active');
  assert.deepEqual(outcome(await submit(d.db, 'u1', 'm1', [], T0 + SETUP_MS + 1)), ['done', 'w', 'no-commit']);
  const both = await fresh('free');
  assert.deepEqual(outcome(await submit(both.db, 'u1', 'm1', [], T0 + SETUP_MS + 1)), ['abandoned', undefined, 'no-setup']);
});

await test('Sweep: was sich seit dem Lesen der Seite geändert hat, zählt', async () => {
  const d = await fresh('free', { w: 0 });
  const stale: RankedDb = { ...d.db, activeMatches: async (after) => {
    const page = await d.db.activeMatches(after);
    Object.assign(row(d.data), { setup_b: { ...LO_B, nonce: NB }, setup_at_b: iso(119) }); // meldet, während die Seite abgearbeitet wird
    return page;
  } };
  await sweep(stale, T0 + SETUP_MS + 1);
  assert.equal(row(d.data).status, 'active');
});

console.log(`\n${count} Ablauf-Prüfungen bestanden`);
