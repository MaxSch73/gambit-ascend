// Gewertete Partien: Signaturen und Urteil des Servers. node --no-warnings tests/ranked.test.ts
import assert from 'node:assert/strict';
import type { Action, Color, Loadout } from '../src/core/chess.ts';
import {
  judge, parseRecord, newKeyPair, recordText, signText, verifyText, actionKey,
  ABORT_MS, ABSENT_MS, GRACE_MS, type JudgeInput,
} from '../src/core/ranked.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });

let count = 0;
const test = async (name: string, fn: () => void | Promise<void>) => { await fn(); count++; console.log('ok', name); };

/** Partie aus UCI-Zügen, Zug i kommt bei t0 + i * step beim Server an. */
function input(ucis: string[], over: Partial<JudgeInput> = {}, step = 1000): JudgeInput {
  const t0 = 1_000_000;
  const acts = ucis.map((u, i) => ({ ply: i, by: (i % 2 ? 'b' : 'w') as Color, action: mv(u), at: t0 + i * step }));
  const last = acts.length ? acts[acts.length - 1].at : t0;
  return {
    lo: { w: NONE, b: NONE }, acts, draws: [], equivocated: null, tc: '5+0',
    startedAt: t0 - 5000, now: last + 1000, seen: { w: last, b: last }, ...over,
  };
}
const MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

await test('Signatur passt nur zum signierten Text und Schlüssel', async () => {
  const a = await newKeyPair(), b = await newKeyPair();
  const text = recordText('m1', { ply: 3, kind: 'act', by: 'b', action: mv('e7e5') });
  const sig = await signText(a.priv, text);
  assert.equal(await verifyText(a.pub, text, sig), true);
  assert.equal(await verifyText(b.pub, text, sig), false, 'fremder Schlüssel');
  assert.equal(await verifyText(a.pub, recordText('m2', { ply: 3, kind: 'act', by: 'b', action: mv('e7e5') }), sig), false, 'andere Partie');
  assert.equal(await verifyText(a.pub, recordText('m1', { ply: 3, kind: 'act', by: 'b', action: mv('e7e6') }), sig), false, 'anderer Zug');
  assert.equal(await verifyText('kaputt', text, sig), false);
  assert.equal(actionKey({ to: 5, t: 'move', from: 1 } as Action), actionKey({ t: 'move', from: 1, to: 5 }), 'Feldreihenfolge egal');
});

await test('Matt, Aufgabe, Remis und illegale Züge entscheiden', () => {
  assert.deepEqual(judge(input(MATE)), { result: 'b', reason: 'Schachmatt' });
  const resign = input(['e2e4']);
  resign.acts.push({ ply: 1, by: 'b', action: { t: 'resign', c: 'b' }, at: resign.now });
  assert.equal(judge(resign).result, 'w');
  const illegal = input(['e2e5']);
  assert.deepEqual(judge(illegal), { result: 'b', reason: 'illegal' });
  const draw = input(['e2e4', 'e7e5'], { draws: [{ ply: 2, by: 'w' }, { ply: 2, by: 'b' }] });
  assert.equal(judge(draw).result, 'd');
  const oneSided = input(['e2e4', 'e7e5'], { draws: [{ ply: 2, by: 'w' }, { ply: 1, by: 'b' }] });
  assert.equal(judge(oneSided).result, null, 'Zustimmung zu einem anderen Halbzug zählt nicht');
});

await test('Wer zwei Züge für denselben Halbzug signiert, verliert', () => {
  assert.deepEqual(judge(input(['e2e4'], { equivocated: 'w' })), { result: 'b', reason: 'equivocation' });
});

await test('Fremde Züge und Lücken werden nicht gewertet', () => {
  const x = input(['e2e4', 'e7e5']);
  x.acts[1] = { ...x.acts[1], by: 'w' }; // Weiß meldet einen schwarzen Zug als seinen
  assert.deepEqual(judge(x), { result: null, ply: 1 });
  const gap = input(MATE);
  gap.acts.splice(2, 1);
  assert.equal(judge(gap).result, null, 'nach der Lücke zählt nichts');
});

await test('Zeit läuft nach Server-Zeitstempeln, mit Puffer', () => {
  // 5+0: Schwarz hat 300 s, Uhr läuft ab dem ersten Zug von Weiß
  const base = input(['e2e4']);
  const turnAt = base.acts[0].at;
  assert.equal(judge({ ...base, now: turnAt + 300_000 + GRACE_MS - 1, seen: { w: null, b: turnAt + 300_000 } }).result, null);
  assert.deepEqual(judge({ ...base, now: turnAt + 300_000 + GRACE_MS + 1, seen: { w: null, b: turnAt + 300_000 } }), { result: 'w', reason: 'Zeit abgelaufen' });
  // Verbrauchte Zeit summiert sich: Weiß hat 299 s für den ersten Antwortzug gebraucht
  const slow = input(['e2e4', 'e7e5', 'g1f3', 'b8c6'], {}, 0);
  slow.acts[1].at = slow.acts[0].at + 299_000; slow.acts[2].at = slow.acts[1].at + 290_000; slow.acts[3].at = slow.acts[2].at + 1000;
  const t = slow.acts[3].at;
  assert.equal(judge({ ...slow, now: t + 10_000 + GRACE_MS - 1, seen: { w: t, b: t } }).result, null);
  assert.equal(judge({ ...slow, now: t + 10_000 + GRACE_MS + 1, seen: { w: t, b: t } }).result, 'b', 'Weiß hatte nur noch 10 s');
});

await test('Abwesenheit und Abbruch ohne ersten Zug', () => {
  const x = input(['e2e4']);
  const at = x.acts[0].at;
  assert.equal(judge({ ...x, now: at + ABSENT_MS + 1, seen: { w: at, b: at } }).result, 'w', 'Schwarz schweigt');
  assert.equal(judge({ ...x, now: at + ABSENT_MS + 1, seen: { w: at, b: at + ABSENT_MS } }).result, null, 'Schwarz lebt noch');
  const none = input([]);
  assert.equal(judge({ ...none, now: none.startedAt + ABORT_MS - 1 }).result, null);
  assert.equal(judge({ ...none, now: none.startedAt + ABORT_MS + 1 }).result, 'abort');
});

await test('Einträge aus dem Netz werden geprüft', () => {
  assert.deepEqual(parseRecord({ ply: 0, kind: 'act', by: 'w', sig: 'x', action: { t: 'move', from: 12, to: 28, extra: 1 } }),
    { ply: 0, kind: 'act', by: 'w', sig: 'x', action: { t: 'move', from: 12, to: 28 } });
  assert.deepEqual(parseRecord({ ply: 4, kind: 'draw', by: 'b', sig: 's' }), { ply: 4, kind: 'draw', by: 'b', sig: 's' });
  for (const bad of [null, 'x', { ply: -1, kind: 'act', by: 'w', sig: 'x', action: { t: 'move', from: 1, to: 2 } },
    { ply: 1.5, kind: 'draw', by: 'w', sig: 'x' }, { ply: 1, kind: 'draw', by: 'x', sig: 'x' },
    { ply: 1, kind: 'act', by: 'w', sig: 'x', action: { t: 'move', from: 64, to: 2 } },
    { ply: 1, kind: 'act', by: 'w', sig: 'x', action: { t: 'move', from: 1, to: 2, promo: 'k' } },
    { ply: 1, kind: 'act', by: 'w', sig: 'x'.repeat(201), action: { t: 'resign', c: 'w' } },
    { ply: 1, kind: 'act', by: 'w', sig: 'x', action: { t: 'resign', c: 'z' } }]) {
    assert.equal(parseRecord(bad), null, JSON.stringify(bad));
  }
});

console.log(`${count} Ranked-Tests bestanden`);
