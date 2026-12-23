// Gewertete Partien: Signaturen und Urteil des Servers. node --no-warnings tests/ranked.test.ts
import assert from 'node:assert/strict';
import type { Action, Color, Loadout } from '../src/core/chess.ts';
import {
  judge, parseRecord, mergeRecords, storedAction, newKeyPair, recordText, signText, verifyText, actionKey, keyForPly, parseSeatKeys, verifyRecord, type SeatKeys,
  ABORT_MS, ABSENT_MS, GRACE_MS, ratingChange, type JudgeInput,
} from '../src/core/ranked.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });

let count = 0;
const test = async (name: string, fn: () => void | Promise<void>) => { await fn(); count++; console.log('ok', name); };

/** Partie aus UCI-Zügen, Zug i kommt bei t0 + i * step beim Server an. */
function input(ucis: string[], over: Partial<JudgeInput> = {}, step = 1000): JudgeInput {
  const t0 = 1_000_000;
  const acts = ucis.map((u, i) => ({ ply: i, by: (i % 2 ? 'b' : 'w') as Color, action: mv(u), at: t0 + i * step, gotAt: t0 + i * step }));
  const last = acts.length ? acts[acts.length - 1].at : t0;
  return {
    lo: { w: NONE, b: NONE }, acts, draws: [], equivocated: null, tc: '5+0',
    startedAt: t0 - 5000, now: last + 1000, seen: { w: last, b: last }, ...over,
  };
}
const MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

await test('Wertungsänderung aus der verbuchten Partie, je nach Farbe; erst wenn verbucht', () => {
  const row = { white: 'u1', black: 'u2', status: 'done', delta_w: 12, delta_b: -12, rating_w: 1200, rating_b: 1300 };
  assert.deepEqual(ratingChange(row, 'u1'), { delta: 12, rating: 1212 });
  assert.deepEqual(ratingChange(row, 'u2'), { delta: -12, rating: 1288 });
  assert.deepEqual(ratingChange({ ...row, delta_w: 0, delta_b: 0 }, 'u1'), { delta: 0, rating: 1200 }); // Anti-Farming
  assert.equal(ratingChange({ ...row, status: 'active', delta_w: null, delta_b: null, rating_w: null, rating_b: null }, 'u1'), null);
  assert.equal(ratingChange({ ...row, status: 'abandoned', delta_w: null, delta_b: null, rating_w: null, rating_b: null }, 'u1'), null);
  assert.equal(ratingChange(row, 'u3'), null);
  assert.equal(ratingChange(null, 'u1'), null);
});

await test('Signatur passt nur zum signierten Text und Schlüssel', async () => {
  const a = await newKeyPair(), b = await newKeyPair();
  const past = ['1', '2', '3'];
  const text = recordText('m1', { ply: 3, kind: 'act', by: 'b', action: mv('e7e5') }, past);
  const sig = await signText(a.priv, text);
  assert.equal(await verifyText(a.pub, text, sig), true);
  assert.equal(await verifyText(b.pub, text, sig), false, 'fremder Schlüssel');
  assert.equal(await verifyText(a.pub, recordText('m2', { ply: 3, kind: 'act', by: 'b', action: mv('e7e5') }, past), sig), false, 'andere Partie');
  assert.equal(await verifyText(a.pub, recordText('m1', { ply: 3, kind: 'act', by: 'b', action: mv('e7e6') }, past), sig), false, 'anderer Zug');
  assert.equal(await verifyText('kaputt', text, sig), false);
  assert.equal(actionKey({ to: 5, t: 'move', from: 1 } as Action), actionKey({ t: 'move', from: 1, to: 5 }), 'Feldreihenfolge egal');
});

await test('Matt, Aufgabe, Remis und illegale Züge entscheiden', () => {
  assert.deepEqual(judge(input(MATE)), { result: 'b', reason: 'mate' });
  const resign = input(['e2e4']);
  resign.acts.push({ ply: 1, by: 'b', action: { t: 'resign', c: 'b' }, at: resign.now });
  assert.equal(judge(resign).result, 'w');
  const illegal = input(['e2e5']);
  assert.deepEqual(judge(illegal), { result: 'b', reason: 'illegal' });
  const draw = input(['e2e4', 'e7e5'], { draws: [{ ply: 2, by: 'w', at: 0 }, { ply: 2, by: 'b', at: 0 }] });
  assert.equal(judge(draw).result, 'd');
  const oneSided = input(['e2e4', 'e7e5'], { draws: [{ ply: 2, by: 'w', at: 0 }, { ply: 1, by: 'b', at: 0 }] });
  assert.equal(judge(oneSided).result, null, 'Zustimmung zu einem anderen Halbzug zählt nicht');
});

await test('Wer zwei Züge für denselben Halbzug signiert, verliert', () => {
  assert.deepEqual(judge(input(['e2e4'], { equivocated: 'w' })), { result: 'b', reason: 'equivocation' });
});

await test('Fremde Züge und Lücken werden nicht gewertet', () => {
  const x = input(['e2e4', 'e7e5']);
  x.acts[1] = { ...x.acts[1], by: 'w' }; // Weiß meldet einen schwarzen Zug als seinen
  const open = judge(x);
  assert.deepEqual([open.result, 'ply' in open && open.ply], [null, 1]);
  const gap = input(MATE);
  gap.acts.splice(2, 1);
  assert.equal(judge(gap).result, null, 'nach der Lücke zählt nichts');
});

await test('Zeit läuft nach Server-Zeitstempeln, mit Puffer', () => {
  // 5+0: Schwarz hat 300 s, Uhr läuft ab dem ersten Zug von Weiß
  const base = input(['e2e4']);
  const turnAt = base.acts[0].at;
  assert.equal(judge({ ...base, now: turnAt + 300_000 + GRACE_MS - 1, seen: { w: null, b: turnAt + 300_000 } }).result, null);
  assert.deepEqual(judge({ ...base, now: turnAt + 300_000 + GRACE_MS + 1, seen: { w: null, b: turnAt + 300_000 } }), { result: 'w', reason: 'timeout' });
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
  const there = (now: number) => ({ ...none, now, seen: { w: now, b: now } });
  assert.equal(judge(there(none.startedAt + ABORT_MS - 1)).result, null);
  assert.equal(judge(there(none.startedAt + ABORT_MS + 1)).result, 'b', 'Weiß eröffnet nicht');
  assert.equal(judge({ ...none, now: none.startedAt + ABORT_MS + 1 }).result, 'abort', 'niemand mehr da');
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

await test('Schlüsselwechsel: je Halbzug gilt der Schlüssel, der ab da registriert ist', async () => {
  const a = await newKeyPair(), b = await newKeyPair(), opp = await newKeyPair();
  const mid = 'm1';
  const past = Array.from({ length: 6 }, (_, i) => 'zug' + i);
  const rec = (ply: number, by: Color) => ({ ply, kind: 'act' as const, by, action: mv('e2e4') });
  const signed = async (k: typeof a, ply: number, by: Color) => ({ ...rec(ply, by), sig: await signText(k.priv, recordText(mid, rec(ply, by), past)) });
  // Weiß wechselt ab Halbzug 4 von a auf b (Weiß zog zuletzt bei 2, wechselt also vor dem eigenen nächsten Zug)
  const keys: Record<Color, SeatKeys> = { w: { first: a.pub, changes: [{ from: 4, key: b.pub }] }, b: { first: opp.pub, changes: [] } };
  assert.equal(keyForPly(keys.w, 0), a.pub);
  assert.equal(keyForPly(keys.w, 3), a.pub);
  assert.equal(keyForPly(keys.w, 4), b.pub);
  assert.equal(keyForPly(keys.w, 900), b.pub);
  assert.equal(await verifyRecord(keys, mid, await signed(a, 2, 'w'), past), true, 'Zug vor dem Wechsel: alter Schlüssel gilt weiter');
  assert.equal(await verifyRecord(keys, mid, await signed(b, 2, 'w'), past), false, 'neuer Schlüssel gilt nicht rückwirkend');
  assert.equal(await verifyRecord(keys, mid, await signed(a, 4, 'w'), past), false, 'alter Schlüssel ab dem Wechsel abgelehnt');
  assert.equal(await verifyRecord(keys, mid, await signed(b, 4, 'w'), past), true, 'neuer Schlüssel ab dem Wechsel');
  assert.equal(await verifyRecord(keys, mid, await signed(b, 6, 'w'), past), true);
  assert.equal(await verifyRecord(keys, mid, await signed(opp, 3, 'b'), past), true, 'Gegner unberührt');
  assert.equal(await verifyRecord(keys, mid, await signed(b, 3, 'b'), past), false, 'Schlüssel gelten nur für die eigene Seite');
  // Wechsel nach dem eigenen Zug bei Halbzug 4: Zug 4 bleibt mit dem alten Schlüssel gültig, erst 6 braucht den neuen
  const k2 = { ...keys, w: { first: a.pub, changes: [{ from: 5, key: b.pub }] } };
  assert.equal(await verifyRecord(k2, mid, await signed(a, 4, 'w'), past), true);
  assert.equal(await verifyRecord(k2, mid, await signed(a, 6, 'w'), past), false);
  assert.equal(await verifyRecord(k2, mid, await signed(b, 6, 'w'), past), true);
  // Ohne ersten Schlüssel wird nichts gewertet
  assert.equal(await verifyRecord({ ...keys, w: { first: null, changes: [] } }, mid, await signed(a, 0, 'w'), past), false);
  // Was die Gegenseite vorlegt, gilt mit jedem je registrierten Schlüssel, aber nur mit genau dieser Vorgeschichte
  assert.equal(await verifyRecord(keys, mid, await signed(a, 4, 'w'), past, true), true);
  assert.equal(await verifyRecord(keys, mid, await signed(opp, 4, 'w'), past, true), false, 'fremder Schlüssel nie');
  assert.equal(await verifyRecord(keys, mid, await signed(b, 4, 'w'), ['anders', ...past.slice(1)]), false, 'anderer Verlauf');
  assert.equal(await verifyRecord(keys, mid, await signed(b, 4, 'w'), past.slice(0, 3)), false, 'Lücke davor');
  // Mehrere Wechsel: der zuletzt gültige zählt
  const two: SeatKeys = { first: a.pub, changes: [{ from: 2, key: b.pub }, { from: 6, key: opp.pub }] };
  assert.equal(keyForPly(two, 5), b.pub);
  assert.equal(keyForPly(two, 6), opp.pub);
});

await test('Schlüsselliste aus der Datenbank wird bereinigt', () => {
  const ok = 'A'.repeat(100);
  assert.deepEqual(parseSeatKeys(ok, [{ from: 6, key: ok }, { from: 2, key: ok }]), { first: ok, changes: [{ from: 2, key: ok }, { from: 6, key: ok }] }, 'sortiert nach Halbzug');
  assert.deepEqual(parseSeatKeys(null, null), { first: null, changes: [] });
  assert.deepEqual(parseSeatKeys(ok, 'kaputt'), { first: ok, changes: [] });
  assert.deepEqual(parseSeatKeys(ok, [{ from: -1, key: ok }, { from: 1.5, key: ok }, { from: 3, key: 5 }, null]), { first: ok, changes: [] });
});

await test('Gespeicherte Zeile: Zug ohne Signatur lesen, Remis und Kaputtes ergeben null', () => {
  assert.deepEqual(storedAction({ ply: 0, kind: 'act', by: 'w', action: { to: 28, t: 'move', from: 12 } }), { t: 'move', from: 12, to: 28 });
  assert.equal(storedAction({ ply: 4, kind: 'draw', by: 'b', action: null }), null);
  assert.equal(storedAction({ ply: 1, kind: 'act', by: 'b', action: { t: 'move', from: 99, to: 1 } }), null);
});

await test('Abgleich: neue Einträge übernehmen, zwei verschiedene Züge für denselben Halbzug = Doppel-Signatur', () => {
  const act = (ply: number, by: 'w' | 'b', from: number, to: number) => ({ ply, kind: 'act' as const, by, action: { t: 'move' as const, from, to }, sig: 's' + from });
  const row = ({ sig: _s, ...r }: ReturnType<typeof act>) => r;
  const e4 = act(0, 'w', 12, 28), d4 = act(0, 'w', 11, 27), e5 = act(1, 'b', 52, 36);
  const draw = { ply: 2, kind: 'draw' as const, by: 'b' as const, sig: 'x' };
  // Nur Neues, Duplikat im selben Paket zählt einmal
  assert.deepEqual(mergeRecords([row(e4)], [e4, e5, e5, draw], null), { fresh: [e5, draw], equivocated: null });
  // Gleicher Zug noch einmal: nichts Neues, keine Doppel-Signatur
  assert.deepEqual(mergeRecords([row(e4)], [{ ...e4, sig: 'anders' }], null), { fresh: [], equivocated: null });
  // Anderer Zug für Halbzug 0: Weiß hat doppelt signiert
  assert.deepEqual(mergeRecords([row(e4)], [d4, e5], null), { fresh: [e5], equivocated: 'w' });
  // Zwei verschiedene im selben Paket: der erste zählt, der zweite verrät die Doppel-Signatur
  assert.deepEqual(mergeRecords([], [e4, d4], null), { fresh: [e4], equivocated: 'w' });
  // Remis-Einträge lösen nie eine Doppel-Signatur aus
  assert.deepEqual(mergeRecords([{ ply: 2, kind: 'draw', by: 'b', action: null }], [draw], null), { fresh: [], equivocated: null });
  // Schon gesetzt: bleibt, auch wenn jetzt die andere Seite doppelt signiert
  assert.deepEqual(mergeRecords([row(e5)], [act(1, 'b', 51, 35)], 'w'), { fresh: [], equivocated: 'w' });
  // Gleichzeitige Anfrage: Nach dem Speichern steht ein anderer Zug in der Datenbank als der eigene neue
  assert.equal(mergeRecords([row(d4)], [e4], null).equivocated, 'w');
  assert.equal(mergeRecords([row(e4)], [e4], null).equivocated, null);
  // Verschiedene Schlüssel derselben Seite (Gerätewechsel): das Gespeicherte bleibt, niemand verliert
  assert.deepEqual(mergeRecords([{ ...row(e4), key: 'alt' }], [{ ...d4, key: 'neu' }], null), { fresh: [], equivocated: null });
  assert.equal(mergeRecords([{ ...row(e4), key: 'alt' }], [{ ...d4, key: 'alt' }], null).equivocated, 'w');
});

console.log(`${count} Ranked-Tests bestanden`);
