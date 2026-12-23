// Gewertete Partien durch Function (handler.ts), Adapter (db.ts) und supabase/schema.sql in echtem Postgres:
// node --no-warnings tests/rankedE2e.test.ts. Ablauf einzeln, auf dem Speicher-Adapter: tests/rankedFlow.test.ts.
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { other, type Action, type Color, type Loadout } from '../src/core/chess.ts';
import { ABORT_MS, ABSENT_MS, DELIVERY_BUFFER_MS, GRACE_MS, SETUP_MS, bodyKey, newKeyPair, recordText, signText, type RankedRecord } from '../src/core/ranked.ts';
import { submit, sweep, type MatchCursor, type Reply } from '../src/core/rankedFlow.ts';
import { getTimeControl } from '../src/lib/clock.ts';
import { applyDraftMove, createDraft, draftOptions, draftProgress, type DraftMove, type DraftState } from '../src/lib/modes.ts';
import { commitLoadout } from '../src/lib/protocol.ts';
import { createHandler } from '../supabase/functions/ranked/handler.ts';
import { asRole, openRanked, schema, SUPABASE, supabaseClient } from './supabasePg.ts';

// Erst zur Laufzeit geladen, wie in tests/rankedFlow.test.ts: tsc soll dem Adapter nicht nach Deno folgen.
const { supabaseDb, userId } = await import(new URL('../supabase/functions/ranked/db.ts', import.meta.url).href);

let count = 0;
const test = async (name: string, fn: () => Promise<void>) => { await fn(); count++; console.log('ok ' + name); };
const errors: unknown[] = [];
console.error = (...a) => { errors.push(a); };

const pg = new PGlite();
await pg.exec(SUPABASE);
await pg.exec(schema);
await openRanked(pg, true);
const as = asRole(pg);
const sql = async (text: string, params: unknown[] = []) => (await pg.query<Record<string, any>>(text, params)).rows;

// Verdrahtet wie supabase/functions/ranked/index.ts
const client = supabaseClient(pg);
const db = supabaseDb(client);
const handler = createHandler<MatchCursor>({
  env: (name) => (name === 'SWEEP_SECRET' ? 'geheim' : undefined),
  userId: (jwt) => userId(client, jwt),
  submit: (uid, match, records, have) => submit(db, uid, match, records, Date.now(), have),
  sweep: (after) => sweep(db, Date.now(), after),
  continueSweep() {},
});
const post = async (body: string, headers: Record<string, string>) => {
  const res = await handler(new Request('https://x/ranked', { method: 'POST', body, headers }));
  return { status: res.status, body: await res.json() };
};

// ---------- Spieler ----------
interface Game { id: string; uid: Record<Color, string>; keys: Record<Color, { pub: string; priv: JsonWebKey }> }
const TC = '3+0';
const CLOCK_MS = getTimeControl(TC).initialMs;
const NONE: Loadout = { evo: null, hero: null, champ: null };
const NONCE = { w: 'a'.repeat(32), b: 'b'.repeat(32) };

let users = 0;
/** Zwei neue Konten finden sich über die Suche und binden ihre Schlüssel. */
async function pair(format = 'free'): Promise<Game> {
  const ids = [++users, ++users].map((n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`);
  for (const id of ids) await sql('insert into auth.users (id, email) values ($1, $2)', [id, id + '@example.com']);
  const join = async (id: string) => (await as('authenticated', id, 'select public.join_queue($1, $2) as id', [TC, format]))[0].id;
  assert.equal(await join(ids[0]), null);
  const id = await join(ids[1]);
  const [m] = await sql('select white, black from public.matches where id = $1', [id]);
  const g: Game = { id, uid: { w: m.white, b: m.black }, keys: { w: await newKeyPair(), b: await newKeyPair() } };
  for (const c of ['w', 'b'] as const) await rpc(g, c, 'register_key', g.keys[c].pub);
  return g;
}
const rpc = async (g: Game, c: Color, name: string, ...args: unknown[]) =>
  (await as('authenticated', g.uid[c], `select public.${name}($1${args.map((_, i) => `, $${i + 2}`).join('')}) as r`, [g.id, ...args]))[0].r;
const commit = async (g: Game, c: Color, lo = NONE) => rpc(g, c, 'commit_setup', await commitLoadout(lo, NONCE[c]));
/** Karten melden; `committed`: zu welchen Karten die Prüfsumme gehört. */
const report = async (g: Game, c: Color, lo = NONE, committed = lo) => rpc(g, c, 'report_loadout', lo, NONCE[c], await commitLoadout(committed, NONCE[c]));
/** Partie, deren Karten feststehen. */
async function start(format = 'free', lo = { w: NONE, b: NONE }) {
  const g = await pair(format);
  for (const c of ['w', 'b'] as const) await commit(g, c, lo[c]);
  for (const c of ['w', 'b'] as const) await report(g, c, lo[c]);
  return g;
}

const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const actions = (line: string): Action[] => line.split(' ').filter(Boolean).map((u) => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) }));
const sign = async (g: Game, r: Omit<RankedRecord, 'sig'>, before: string[], key = g.keys[r.by]): Promise<RankedRecord> =>
  ({ ...r, sig: await signText(key.priv, recordText(g.id, r, before)) });
const past = (line: string) => actions(line).map((action) => bodyKey({ kind: 'act', action }));
/** Letzter Zug der Folge, signiert von der Seite am Zug. */
const move = (g: Game, line: string, key?: Game['keys'][Color]) => {
  const all = actions(line), ply = all.length - 1;
  return sign(g, { ply, kind: 'act', by: ply % 2 ? 'b' : 'w', action: all[ply] }, past(line), key);
};
const resign = (g: Game, by: Color, c = by) => sign(g, { ply: 0, kind: 'act', by, action: { t: 'resign', c } }, []);
const draw = (g: Game, by: Color, line: string, kind: 'draw' | 'nodraw' = 'draw') => sign(g, { ply: actions(line).length, kind, by }, past(line));

const call = (g: Game, c: Color, records: unknown = [], have: unknown = 0) => post(JSON.stringify({ match: g.id, records, have }), { Authorization: 'Bearer ' + g.uid[c] });
async function send(g: Game, c: Color, records: RankedRecord[] = [], have = 0): Promise<Reply> {
  const res = await call(g, c, records, have);
  assert.equal(res.status, 200);
  return res.body;
}
/** Neues Gerät: neuer Schlüssel für die Seite. */
async function switchDevice(g: Game, c: Color) {
  const key = await newKeyPair();
  return { key, from: await rpc(g, c, 'switch_key', key.pub) };
}

/** Zeit vergeht: alle Zeitstempel der Partie rücken zurück. */
async function elapse(g: Game, ms: number) {
  const back = (cols: string[]) => cols.map((c) => `${c} = ${c} - $2 * interval '1 millisecond'`).join(', ');
  await sql(`update public.matches set ${back(['created_at', 'setup_at_w', 'setup_at_b', 'seen_w', 'seen_b'])} where id = $1`, [g.id, ms]);
  await sql(`update public.match_records set ${back(['at', 'got_at'])} where match_id = $1`, [g.id, ms]);
}
const row = async (g: Game) => (await sql('select * from public.matches where id = $1', [g.id]))[0];
const outcome = async (g: Game) => { const m = await row(g); return [m.status, m.result, m.reason]; };
const stored = async (g: Game) => sql('select ply, kind, by, action from public.match_records where match_id = $1 order by ply, kind, by', [g.id]);
const profile = async (g: Game, c: Color) => (await sql('select rating, games, wins, draws, losses from public.profiles where id = $1', [g.uid[c]]))[0];

const MATE = 'f2f3 e7e5 g2g4 d8h4';

// ---------- Partien ----------
await test('Partie bis zum Matt: Karten, Züge, Ergebnis und Wertung', async () => {
  const lo = { w: { evo: 'p', hero: null, champ: null }, b: { evo: null, hero: 'n', champ: null } } as Record<Color, Loadout>;
  const g = await pair();
  await commit(g, 'w', lo.w);
  assert.equal((await send(g, 'w', [], -1)).committed, undefined);
  await assert.rejects(report(g, 'w', lo.w), /prüfsummen fehlen/);
  assert.equal((await row(g)).setup_w, null, 'vorher sieht niemand Karten');
  await commit(g, 'b', lo.b);
  assert.equal((await send(g, 'w', [], -1)).committed, true);
  await report(g, 'w', lo.w);
  assert.equal((await send(g, 'b', [], -1)).cards, undefined, 'erst wenn beide gemeldet haben');
  await report(g, 'b', lo.b);
  assert.deepEqual((await send(g, 'b', [], -1)).cards, { nonce: NONCE, loadout: lo });

  const line = MATE.split(' ');
  for (let ply = 0; ply < line.length; ply++) {
    const c: Color = ply % 2 ? 'b' : 'w';
    const rec = await move(g, line.slice(0, ply + 1).join(' '));
    const reply = await send(g, c, [rec], ply + 1);
    assert.deepEqual([reply.status, reply.ply], [ply === 3 ? 'done' : 'active', ply + 1]);
    assert.deepEqual((await send(g, other(c), [], ply)).records, [rec], 'die Gegenseite bekommt den Zug vom Server');
  }

  const m = await row(g);
  assert.deepEqual([m.status, m.result, m.reason, m.rating_w, m.rating_b], ['done', 'b', 'mate', 1200, 1200]);
  assert.deepEqual([m.loadout_w, m.loadout_b], [lo.w, lo.b]);
  assert.ok(m.delta_b > 0 && m.delta_w < 0);
  assert.deepEqual(await profile(g, 'w'), { rating: 1200 + m.delta_w, games: 1, wins: 0, draws: 0, losses: 1 });
  assert.deepEqual(await profile(g, 'b'), { rating: 1200 + m.delta_b, games: 1, wins: 1, draws: 0, losses: 0 });
});

await test('Gerätewechsel mitten in der Partie: das neue Gerät holt den Stand und spielt zu Ende', async () => {
  const g = await start();
  const [f3, e5] = [await move(g, 'f2f3'), await move(g, 'f2f3 e7e5')];
  await send(g, 'w', [f3], 1);
  await send(g, 'b', [e5], 2);
  const { key, from } = await switchDevice(g, 'w');
  assert.equal(from, 2);
  assert.deepEqual((await send(g, 'w', [], -1)).records, [f3, e5]);
  await send(g, 'w', [await move(g, 'f2f3 e7e5 g2g4')], 3);
  assert.equal((await stored(g)).length, 2, 'das abgelöste Gerät zieht nicht mehr');
  const g4 = await move(g, 'f2f3 e7e5 g2g4', key);
  assert.equal((await send(g, 'w', [g4], 3)).ply, 3);
  assert.deepEqual((await send(g, 'b', [], 2)).records, [g4]);
  await send(g, 'b', [await move(g, MATE)], 4);
  assert.deepEqual(await outcome(g), ['done', 'b', 'mate']);
});

await test('ein gezeigter Zug gilt weiter, wenn die Seite danach das Gerät wechselt', async () => {
  const g = await start();
  await send(g, 'w', [await move(g, 'e2e4')], 1);
  await send(g, 'b', [await move(g, 'e2e4 e7e5')], 2);
  const shown = await move(g, 'e2e4 e7e5 d2d4');
  const { key } = await switchDevice(g, 'w');
  const answer = await move(g, 'e2e4 e7e5 d2d4 e5d4');
  assert.equal((await send(g, 'b', [shown, answer], 4)).ply, 4);
  const reply = await send(g, 'w', [await move(g, 'e2e4 e7e5 a2a3', key)], 3);
  assert.deepEqual(reply.records, [shown, answer], 'das neue Gerät gleicht sich ab');
  assert.equal((await send(g, 'b', [], 4)).ply, 4);
  assert.deepEqual(await outcome(g), ['active', null, null]);
  assert.equal((await row(g)).equivocated, null);
});

/** Weg durch die Wahl bis zu zwei Schritten x und y derselben Seite, nach denen die Antwort z der anderen nur auf x erlaubt ist. */
function fork(d: DraftState, path: { by: Color; step: DraftMove }[] = []): { path: typeof path; by: Color; x: DraftMove; y: DraftMove; z: DraftMove } {
  const by = draftProgress(d).actor!;
  const options = draftOptions(d);
  for (const x of options) {
    const dx = applyDraftMove(d, by, x)!;
    if (draftProgress(dx).actor !== other(by)) continue;
    for (const y of options) {
      const z = draftOptions(dx).find((s) => !applyDraftMove(applyDraftMove(d, by, y)!, other(by), s));
      if (z) return { path, by, x, y, z };
    }
  }
  return fork(applyDraftMove(d, by, options[0])!, [...path, { by, step: options[0] }]);
}
const draftKey = (step: DraftMove) => bodyKey({ kind: 'draft', step });

await test('Abwechselnd wählen: ein gezeigter Schritt gilt weiter, wenn die Seite danach das Gerät wechselt', async () => {
  const g = await start('draft');
  const { path, by, x, y, z } = fork(createDraft());
  const before = path.map((p) => draftKey(p.step));
  for (const [ply, p] of path.entries()) await send(g, p.by, [await sign(g, { ply, kind: 'draft', ...p }, before)]);
  const ply = path.length;
  const shown = await sign(g, { ply, kind: 'draft', by, step: x }, before);
  const { key } = await switchDevice(g, by);
  const answer = await sign(g, { ply: ply + 1, kind: 'draft', by: other(by), step: z }, [...before, draftKey(x)]);
  await send(g, other(by), [shown, answer]);
  await send(g, by, [await sign(g, { ply, kind: 'draft', by, step: y }, before, key)]);
  await send(g, other(by), [shown, answer]);
  assert.deepEqual((await stored(g)).slice(ply).map((r) => [r.by, r.action]), [[by, x], [other(by), z]]);
  assert.deepEqual(await outcome(g), ['active', null, null]);
});

await test('Abwechselnd wählen: zwei verschiedene Schritte für denselben Platz verlieren', async () => {
  const g = await start('draft');
  const by = draftProgress(createDraft()).actor!;
  const [one, two] = draftOptions(createDraft());
  await send(g, by, [await sign(g, { ply: 0, kind: 'draft', by, step: one }, [])]);
  await send(g, other(by), [await sign(g, { ply: 0, kind: 'draft', by, step: two }, [])]);
  assert.deepEqual(await outcome(g), ['done', other(by), 'equivocation']);
});

await test('gleichzeitig eingereichte verschiedene Züge für denselben Halbzug verlieren', async () => {
  const g = await start();
  const [e4, d4] = [await move(g, 'e2e4'), await move(g, 'd2d4')];
  await Promise.all([send(g, 'w', [e4]), send(g, 'b', [d4])]);
  assert.deepEqual(await outcome(g), ['done', 'b', 'equivocation']);
});

await test('Remis: beide Zustimmungen gelten, nach abgelaufener Bedenkzeit nicht mehr', async () => {
  for (const [waited, expected] of [[1000, ['done', 'd', 'agreement']], [CLOCK_MS + DELIVERY_BUFFER_MS + GRACE_MS + 1000, ['done', 'w', 'timeout']]] as const) {
    const g = await start();
    await send(g, 'w', [await move(g, 'e2e4')], 1);
    await send(g, 'b');
    await send(g, 'w', [await draw(g, 'w', 'e2e4')], 1);
    await elapse(g, waited);
    await send(g, 'b', [await draw(g, 'b', 'e2e4')], 1);
    assert.deepEqual(await outcome(g), expected);
  }
});

await test('Remis: nach einer Ablehnung kommt es bei diesem Halbzug nicht mehr zustande', async () => {
  const g = await start();
  await send(g, 'w', [await move(g, 'e2e4')], 1);
  const no = await draw(g, 'b', 'e2e4', 'nodraw');
  await send(g, 'b', [no], 1);
  assert.equal((await stored(g)).length, 1, 'eine Ablehnung legt vor, wer sie bekommen hat');
  await send(g, 'w', [await draw(g, 'w', 'e2e4'), no], 1);
  await send(g, 'b', [await draw(g, 'b', 'e2e4')], 1);
  assert.deepEqual((await stored(g)).map((r) => [r.kind, r.by]), [['act', 'w'], ['draw', 'b'], ['draw', 'w'], ['nodraw', 'b']].sort());
  assert.deepEqual(await outcome(g), ['active', null, null]);
});

await test('ein Zug nach abgelaufener Bedenkzeit zählt nicht, auch kein Matt', async () => {
  for (const over of [GRACE_MS + 5000, 60 * 60_000]) {
    const g = await start();
    const line = MATE.split(' ');
    for (let ply = 0; ply < 3; ply++) await send(g, ply % 2 ? 'b' : 'w', [await move(g, line.slice(0, ply + 1).join(' '))], ply + 1);
    await send(g, 'b', [], 2);
    await elapse(g, CLOCK_MS + over);
    await send(g, 'b', [await move(g, MATE)], 4);
    assert.deepEqual(await outcome(g), ['done', 'w', 'timeout']);
  }
});

await test('Bedenkzeit läuft erst, wenn die Seite den Zug haben konnte', async () => {
  const g = await start();
  const e4 = await move(g, 'e2e4'), e5 = await move(g, 'e2e4 e7e5');
  await send(g, 'w', [e4], 1);
  await send(g, 'b', [e4, e5], 2);
  await elapse(g, CLOCK_MS + GRACE_MS + 1000);
  assert.deepEqual((await send(g, 'w', [], 1)).records, [e5]);
  assert.deepEqual(await outcome(g), ['active', null, null]);
});

await test('wer den Empfang nie bestätigt, gewinnt höchstens den Zustellpuffer', async () => {
  const g = await start();
  await send(g, 'w', [await move(g, 'e2e4')], 1);
  await send(g, 'b', [], 999);
  await elapse(g, CLOCK_MS + GRACE_MS + 1000);
  await send(g, 'b', [], 999);
  assert.deepEqual(await outcome(g), ['active', null, null]);
  await elapse(g, DELIVERY_BUFFER_MS);
  await send(g, 'b', [], 999);
  assert.deepEqual(await outcome(g), ['done', 'w', 'timeout']);
});

await test('Karten: wer als Einziger nichts hinterlegt oder nichts meldet, verliert; Züge zählen vorher nicht', async () => {
  const g = await pair();
  await commit(g, 'w');
  await elapse(g, SETUP_MS + 1000);
  await send(g, 'w', [], -1);
  assert.deepEqual(await outcome(g), ['done', 'w', 'no-commit']);
  assert.ok((await row(g)).delta_b < 0, 'die Niederlage ist gewertet');

  const h = await pair();
  for (const c of ['w', 'b'] as const) await commit(h, c);
  await report(h, 'w');
  await send(h, 'b', [await move(h, 'f2f3'), await move(h, 'f2f3 e7e5')]);
  assert.deepEqual(await stored(h), []);
  await elapse(h, SETUP_MS + 1000);
  await send(h, 'w', [], -1);
  assert.deepEqual(await outcome(h), ['done', 'w', 'no-report']);
});

await test('Karten: eine Meldung, die nicht zur Prüfsumme passt, verliert und bleibt stehen', async () => {
  const g = await pair();
  for (const c of ['w', 'b'] as const) await commit(g, c);
  await report(g, 'w');
  await report(g, 'b', { ...NONE, evo: 'n' }, NONE);
  await report(g, 'b');
  await send(g, 'w', [], -1);
  assert.deepEqual(await outcome(g), ['done', 'w', 'bad-report']);
});

await test('Spiegelpartie: beide spielen dieselben, vom Server gewürfelten Karten', async () => {
  const g = await start('mirror', { w: { evo: 'n', hero: 'b', champ: 'q' }, b: NONE });
  const cards = (await send(g, 'w', [], -1)).cards!;
  assert.deepEqual(cards.loadout!.w, cards.loadout!.b);
  assert.ok(cards.loadout!.w.evo && cards.loadout!.w.hero && cards.loadout!.w.champ);
  const m = await row(g);
  assert.deepEqual([m.loadout_w, m.loadout_b], [cards.loadout!.w, cards.loadout!.b]);
});

await test('gespeichert wird nur der fortlaufende Zug der Seite am Zug', async () => {
  const g = await start();
  const [e5] = actions('e7e5');
  await send(g, 'b', [await sign(g, { ply: 0, kind: 'act', by: 'b', action: e5 }, []), await sign(g, { ply: 1999, kind: 'act', by: 'b', action: e5 }, Array(1999).fill(''))]);
  assert.deepEqual(await stored(g), []);
  const { key, from } = await switchDevice(g, 'w');
  assert.equal(from, 0);
  await send(g, 'w', [await move(g, 'e2e4', key)], 1);
  assert.deepEqual((await stored(g)).map((r) => [r.ply, r.by]), [[0, 'w']]);
});

await test('Weiß eröffnet nicht: Schwarz gewinnt, ob Weiß weg ist oder zu lange wartet', async () => {
  const g = await start();
  await send(g, 'w');
  await elapse(g, ABSENT_MS + 1000);
  await send(g, 'b');
  assert.deepEqual(await outcome(g), ['done', 'b', 'no-first-move']);

  const h = await start();
  await elapse(h, ABORT_MS - 1000);
  for (const c of ['w', 'b'] as const) assert.equal((await send(h, c)).status, 'active');
  await elapse(h, 2000);
  await send(h, 'w');
  assert.deepEqual(await outcome(h), ['done', 'b', 'no-first-move']);

  const both = await start();
  await elapse(both, ABORT_MS + 1000);
  await send(both, 'w');
  assert.deepEqual(await outcome(both), ['abandoned', null, 'no-first-move'], 'ohne Gegner keine Wertung');
});

await test('gleichzeitige Anfragen und der Sweep verbuchen eine Partie nur einmal', async () => {
  const g = await start();
  const end = await resign(g, 'b');
  const cron = () => post('{"sweep":true}', { 'x-sweep-secret': 'geheim' });
  const replies = await Promise.all([send(g, 'w', [end]), send(g, 'b', [end]), cron(), send(g, 'w', [end]), send(g, 'b', [end])]);
  assert.equal((replies[2] as { status: number }).status, 200);
  assert.deepEqual(await outcome(g), ['done', 'w', 'resign']);
  for (const c of ['w', 'b'] as const) assert.equal((await profile(g, c)).games, 1);
});

await test('Wertung wird neu gerechnet, wenn eine andere Partie dazwischen verbucht wurde', async () => {
  const g = await start();
  const read = db.profiles;
  let reads = 0;
  db.profiles = async (ids: string[]) => {
    const rows = await read(ids);
    if (!reads++) await sql('update public.profiles set games = games + 1, rating = 1300 where id = $1', [g.uid.w]);
    return rows;
  };
  try { await send(g, 'b', [await resign(g, 'b')]); } finally { db.profiles = read; }
  assert.equal(reads, 2);
  const m = await row(g);
  assert.deepEqual([m.status, m.result, m.rating_w], ['done', 'w', 1300]);
  assert.deepEqual(await profile(g, 'w'), { rating: 1300 + m.delta_w, games: 2, wins: 1, draws: 0, losses: 0 });
});

await test('Sweep: wertet verlassene Partien, lässt laufende stehen, nur mit dem Geheimnis', async () => {
  const [left, running] = [await start(), await start()];
  for (const g of [left, running]) await send(g, 'w', [await move(g, 'e2e4')], 1);
  await send(running, 'b', [], 0);
  await elapse(left, DELIVERY_BUFFER_MS + ABSENT_MS + 1000);
  assert.equal((await post('{"sweep":true}', {})).status, 401);
  const { body } = await post('{"sweep":true}', { 'x-sweep-secret': 'geheim' });
  assert.equal(body.failed, 0);
  assert.deepEqual(await outcome(left), ['done', 'w', 'absent']);
  assert.deepEqual(await outcome(running), ['active', null, null]);
});

await test('aufgeben und Remis zustimmen kann nur, wer selbst signiert', async () => {
  const g = await start();
  const forB = await resign(g, 'w', 'b');
  await send(g, 'w', [forB, { ...forB, by: 'b' }]);
  assert.deepEqual(await stored(g), []);

  // Derselbe Schlüssel auf beiden Seiten: Die Signatur nennt die Seite und gilt nicht für die andere
  await sql('update public.matches set key_w = key_b where id = $1', [g.id]);
  await send(g, 'w', [{ ...(await resign(g, 'b')), by: 'w', action: { t: 'resign', c: 'w' } }, { ...(await draw(g, 'b', '')), by: 'w' }]);
  assert.deepEqual(await stored(g), []);
  assert.deepEqual(await outcome(g), ['active', null, null]);
});

await test('kaputte Eingaben speichern nichts und stören die Partie nicht', async () => {
  const g = await start();
  const good = await move(g, 'e2e4');
  const NUL = String.fromCharCode(0);
  const junk = [null, 1, 'x', [], {}, { ...good, ply: -1 }, { ...good, ply: 1e9 }, { ...good, ply: 0.5 }, { ...good, sig: 'A'.repeat(1e6) }, { ...good, sig: NUL },
    { ...good, sig: good.sig + NUL }, { ...good, action: { t: 'move', from: 1e99, to: 1 } }, { ...good, kind: 'zzz' }];
  for (const records of [junk, 'nix', { length: 5 }]) assert.equal((await call(g, 'b', records)).status, 200);
  for (const have of [-1e308, 1e308, 'x', null]) assert.equal((await call(g, 'b', [], have)).status, 200);
  for (const body of ['{', '[]', 'null', '{"match":"keine-id"}', JSON.stringify({ match: '-'.repeat(36) })]) assert.equal((await post(body, { Authorization: 'Bearer ' + g.uid.b })).status, 400, body);
  assert.deepEqual(await stored(g), []);
  await call(g, 'w', [{ ...good, action: { ...good.action, extra: 'x'.repeat(1e6) } }], 1);
  assert.deepEqual((await stored(g)).map((r) => r.action), [good.action], 'nur bekannte Felder');
  assert.deepEqual(await outcome(g), ['active', null, null]);
});

await test('Konto löschen während der Partie: sie endet ohne Wertung', async () => {
  const g = await start();
  await as('authenticated', g.uid.b, 'select public.delete_account()');
  assert.equal((await send(g, 'w')).status, 'abandoned');
  assert.equal((await profile(g, 'w')).games, 0);
});

await pg.close();
assert.deepEqual(errors, [], 'kein Fehler in der Function');
console.log(`\n${count} Prüfungen gewerteter Partien bestanden`);
