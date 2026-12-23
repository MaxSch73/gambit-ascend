// Edge Function „ranked“ über die HTTP-Grenze (supabase/functions/ranked/handler.ts), dahinter der echte Ablauf auf dem
// Speicher-Adapter: node --no-warnings tests/rankedHandler.test.ts
import assert from 'node:assert/strict';
import { submit, sweep, type MatchCursor, type MatchRow } from '../src/core/rankedFlow.ts';
import { createHandler } from '../supabase/functions/ranked/handler.ts';
import { memoryDb } from './rankedMemory.ts';

let count = 0;
const test = async (name: string, fn: () => Promise<void>) => { await fn(); count++; console.log('ok ' + name); };
const errors: unknown[] = [];
console.error = (...a) => { errors.push(a); };

const ID = '11111111-2222-3333-4444-555555555555';
const T0 = Date.parse('2026-07-01T12:00:00Z');
const LO = { evo: 'p', hero: 'n', champ: 'q' };
const row = {
  id: ID, white: 'anna', black: 'ben', status: 'active', tc: '3+0', format: 'free', created_at: new Date(T0).toISOString(),
  key_w: null, key_b: null, keys_w: [], keys_b: [], loadout_w: LO, loadout_b: LO, seen_w: null, seen_b: null, equivocated: null,
} as MatchRow;
const { db, data } = memoryDb({ matches: [row] });
const handler = createHandler<MatchCursor>({
  env: (name) => (name === 'SWEEP_SECRET' ? 'geheim' : undefined),
  userId: async (jwt) => (jwt === 'jwt-anna' ? 'anna' : null),
  submit: (uid, match, records, have) => submit(db, uid, match, records, T0, have),
  sweep: (after) => sweep(db, T0, after),
  continueSweep() {},
});
const post = async (body: string, headers: Record<string, string> = { Authorization: 'Bearer jwt-anna' }) => {
  const res = await handler(new Request('https://x/ranked', { method: 'POST', body, headers }));
  return { status: res.status, body: await res.json() };
};

await test('ohne Konto 401, fremde oder unbekannte Partie 404', async () => {
  assert.equal((await post(JSON.stringify({ match: ID }), {})).status, 401);
  assert.equal((await post(JSON.stringify({ match: ID.replace('1', '2') }))).status, 404);
});

await test('kaputte Anfragen sind 400, nicht 500', async () => {
  for (const body of ['null', '5', 'kaputt', '{}', JSON.stringify({ match: '-'.repeat(36) }), JSON.stringify({ match: ID.replaceAll('-', '0') })]) {
    assert.equal((await post(body)).status, 400, body);
  }
  assert.deepEqual(errors, []);
});

await test('have -1 liefert alle Einträge beider Seiten, 0 nur die der Gegenseite', async () => {
  const rec = (ply: number, by: 'w' | 'b', from: number, to: number) =>
    ({ match: ID, ply, kind: 'act' as const, by, action: { t: 'move', from, to }, sig: 'x', at: row.created_at, got_at: null });
  data.records.push(rec(0, 'w', 12, 28), rec(1, 'b', 52, 36));
  const plies = async (have: unknown) => (await post(JSON.stringify({ match: ID, records: [], have }))).body.records.map((r: { ply: number }) => r.ply);
  assert.deepEqual(await plies(-1), [0, 1]);
  assert.deepEqual(await plies(0), [1]);
  assert.deepEqual(await plies(undefined), [1]);
  assert.deepEqual(await plies(2), []);
});

await test('Sweep nur mit dem Geheimnis', async () => {
  assert.equal((await post('{"sweep":true}')).status, 401);
  assert.deepEqual((await post('{"sweep":true}', { 'x-sweep-secret': 'geheim' })).body, { settled: 0, failed: 0 });
});

console.log(`\n${count} Prüfungen der Function bestanden`);
