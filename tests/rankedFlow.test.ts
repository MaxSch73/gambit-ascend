// Ablauf der Edge Function (speichern, abrechnen) mit beiden Datenbank-Adaptern: node --no-warnings tests/rankedFlow.test.ts
import assert from 'node:assert/strict';
import type { Action, Color } from '../src/core/chess.ts';
import { ABORT_MS, newKeyPair, recordText, signText, type RankedRecord } from '../src/core/ranked.ts';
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
  seen_w: null, seen_b: null, equivocated: null, ...over,
});
const profiles = () => ['u1', 'u2'].map((id) => ({ id, rating: 1200, rd: 100, vol: 0.06, games: 20 }));

async function signed(ply: number, uci: string): Promise<RankedRecord> {
  const by: Color = ply % 2 ? 'b' : 'w';
  const r = { ply, kind: 'act' as const, by, action: mv(uci) };
  return { ...r, sig: await signText(keys[by].priv, recordText('m1', r)) };
}
const mate = await Promise.all(MATE.map((u, i) => signed(i, u)));

await test('Züge einreichen: Lebenszeichen, speichern, werten', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  data.now = T0 + 1000;
  assert.deepEqual(await submit(db, 'u1', 'm1', mate.slice(0, 2), T0 + 1000), { status: 'active', ply: 2 });
  assert.equal(data.matches[0].seen_w, new Date(T0 + 1000).toISOString());
  assert.deepEqual(await submit(db, 'u2', 'm1', mate, T0 + 2000), { status: 'done' });
  assert.equal(data.matches[0].result, 'b');
  assert.ok(data.profiles[1].rating > 1200 && data.profiles[0].rating < 1200);
  assert.deepEqual(await submit(db, 'u1', 'm1', [], T0 + 3000), { status: 'done' });
});

await test('fremde oder unbekannte Partie', async () => {
  const { db } = memoryDb({ matches: [match()] });
  assert.equal(await submit(db, 'u3', 'm1', [], T0), null);
  assert.equal(await submit(db, 'u1', 'm2', [], T0), null);
});

await test('zwei Züge für denselben Halbzug: die Seite wird vermerkt', async () => {
  const { db, data } = memoryDb({ matches: [match()], profiles: profiles() });
  await store(db, match(), [mate[0]]);
  await store(db, match(), [await signed(0, 'e2e4')]);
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
  await store(db, match(), mate);
  assert.deepEqual(await settle(flaky, match(), T0 + 2000), { status: 'done' });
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
  for (const broken of ['match', 'setSeen', 'records', 'addRecords', 'profiles', 'applyResult'] as const) await run(broken, mate, T0 + 2000);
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
  const db: RankedDb = supabaseDb(client({ matches: { error }, match_records: { error }, profiles: { error }, apply_result: { error } }));
  const calls: Record<keyof RankedDb, () => Promise<unknown>> = {
    match: () => db.match('m1'),
    activeMatches: () => db.activeMatches(null),
    records: () => db.records('m1'),
    addRecords: () => db.addRecords('m1', [mate[0]]),
    profiles: () => db.profiles(['u1']),
    setSeen: () => db.setSeen('m1', 'w', new Date(T0).toISOString()),
    setEquivocated: () => db.setEquivocated('m1', 'w'),
    abandon: () => db.abandon('m1', new Date(T0).toISOString()),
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

console.log(`\n${count} Ablauf-Prüfungen bestanden`);
