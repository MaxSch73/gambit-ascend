// Tests des anonymen Zähler-Clients: node --no-warnings tests/counter.test.ts
import assert from 'node:assert/strict';
import { cleanError, countingAllowed, createCounter, isoWeek, trackGame, visitsThisWeek, type Snap } from '../src/lib/counter.ts';

let count = 0;
const check = async (name: string, fn: () => void | Promise<void>) => { await fn(); count++; console.log('ok ' + name); };

type Call = { url: string; init: RequestInit };
const recorder = (fail?: 'throw' | 'reject') => {
  const calls: Call[] = [];
  const fetch = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (fail === 'throw') throw new Error('sync');
    return fail === 'reject' ? Promise.reject(new Error('offline')) : Promise.resolve(new Response('{}'));
  }) as unknown as typeof globalThis.fetch;
  return { calls, fetch };
};
const body = (c: Call) => JSON.parse(c.init.body as string);

await check('nur erlaubte Ereignisse und Schlüssel verlassen das Gerät', () => {
  const r = recorder();
  const c = createCounter({ url: 'https://x.supabase.co', key: 'anon', fetch: r.fetch });
  c.send('game_start', 'bot/free');
  c.send('game_end', 'ranked/mirror');
  c.send('hack' as never, 'bot/free');
  c.send('game_start', 'bot/unbekannt');
  c.send('game_start', 'user@example.com');
  c.send('game_start');
  assert.equal(r.calls.length, 2);
  assert.equal(r.calls[0].url, 'https://x.supabase.co/rest/v1/rpc/count_event');
});
await check('Nutzlast: nur Ereignis und Schlüssel, keine Kennung, keine Cookies', () => {
  const r = recorder();
  createCounter({ url: 'https://x.supabase.co', key: 'anon', fetch: r.fetch }).send('game_abort', 'local/draft');
  const [c] = r.calls;
  assert.deepEqual(body(c), { p_event: 'game_abort', p_key: 'local/draft' });
  assert.equal(c.init.credentials, 'omit');
  assert.deepEqual(Object.keys(c.init.headers as object).sort(), ['Authorization', 'Content-Type', 'apikey']);
});
await check('ohne Projekt oder Schlüssel passiert nichts', () => {
  const r = recorder();
  createCounter({ url: '', key: '', fetch: r.fetch }).send('game_start', 'bot/free');
  createCounter({ url: 'https://x', key: '', fetch: r.fetch }).send('game_start', 'bot/free');
  assert.equal(r.calls.length, 0);
});
await check('Fehler beim Senden werden verschluckt', async () => {
  for (const mode of ['throw', 'reject'] as const) {
    const r = recorder(mode);
    createCounter({ url: 'https://x', key: 'k', fetch: r.fetch }).send('game_start', 'bot/free');
    await new Promise((res) => setTimeout(res, 5)); // kein unbehandeltes Reject
  }
});
await check('Fehlertyp ohne URLs, Zahlen, Anführungsstriche, Adressen; gekürzt', () => {
  assert.equal(cleanError('TypeError', "Cannot read 'secretName' of undefined at https://a.b/x?token=1 line 42"), 'TypeError: Cannot read of undefined at line #');
  assert.equal(cleanError('Error', 'mail max@example.com failed'), 'Error: mail failed');
  assert.equal(cleanError('Error', 'x'.repeat(500)).length <= 80, true);
  assert.equal(cleanError('Error', 'token ' + 'a1B2c3D4e5F6g7H8i9J0k1L2'), 'Error: token ?');
  assert.equal(cleanError('<script>', 'boom'), 'Error: boom'); // Name wird nur als Bezeichner akzeptiert
  assert.equal(cleanError('Error', ''), 'Error');
  // Lücken: unpaarige und typografische Anführungszeichen, Pfade, Adressen ohne Schema
  assert.equal(cleanError('Error', "can't parse secretValue here"), "Error: can");
  assert.equal(cleanError('Error', 'bad „geheim“ and «x» and ‚y‘ and “z”'), 'Error: bad and and and');
  assert.equal(cleanError('Error', 'open C:\\Users\\max\\file.txt failed'), 'Error: open failed');
  assert.equal(cleanError('Error', 'GET /home/max/x failed and www.example.com down'), 'Error: GET failed and down');
  assert.equal(cleanError('Error', 'host localhost:3000/api broke'), 'Error: host broke');
  assert.doesNotMatch(cleanError('Error', 'a@b.de 123456 "q" https://x.y tok_' + 'z'.repeat(30)), /[@"\d/]|https|zzz/);
});
await check('Fehler gedrosselt pro Sitzung, gleiche nur einmal', () => {
  const r = recorder();
  const c = createCounter({ url: 'https://x', key: 'k', fetch: r.fetch, maxErrors: 3 });
  c.error('Error', 'a'); c.error('Error', 'a');
  for (const m of ['b', 'c', 'd', 'e']) c.error('Error', m);
  assert.equal(r.calls.length, 3);
  assert.equal(body(r.calls[0]).p_event, 'error');
  assert.equal(body(r.calls[0]).p_key, 'Error: a');
});
await check('Kalenderwoche (ISO, UTC) und Besuchsmerker', () => {
  assert.equal(isoWeek(new Date('2026-12-10T12:00:00Z')), '2026-W50');
  assert.equal(isoWeek(new Date('2021-01-03T12:00:00Z')), '2020-W53');
  assert.equal(isoWeek(new Date('2024-12-30T12:00:00Z')), '2025-W01');
  assert.equal(visitsThisWeek(null, '2026-W50'), 0);
  assert.equal(visitsThisWeek('2026-W50:1', '2026-W50'), 1);
  assert.equal(visitsThisWeek('2026-W49:2', '2026-W50'), 0); // neue Woche
  assert.equal(visitsThisWeek('kaputt', '2026-W50'), 0);
});
const mem = (store: Record<string, string> = {}) => ({ store, get: (k: string) => store[k] ?? null, set: (k: string, v: string) => { store[k] = v; } });
const visiting = (o: { local?: ReturnType<typeof mem>; session?: ReturnType<typeof mem>; day?: string; url?: string; reportReturn?: boolean }) => {
  const r = recorder();
  const local = o.local ?? mem(), session = o.session ?? mem();
  createCounter({ url: o.url ?? 'https://x', key: 'k', fetch: r.fetch, storage: local, session, reportReturn: o.reportReturn ?? true, now: () => new Date(o.day ?? '2026-12-10T10:00:00Z') }).visit();
  return r;
};
await check('Wiederkehr: erst der zweite Besuch einer Kalenderwoche wird gemeldet, höchstens einmal', () => {
  const local = mem();
  assert.equal(visiting({ local }).calls.length, 0); // 1. Besuch
  assert.equal(visiting({ local, day: '2026-12-11T10:00:00Z' }).calls.length, 1); // 2. Besuch derselben Woche
  const r = visiting({ local, day: '2026-12-12T10:00:00Z' }); // 3.: schon gemeldet
  assert.equal(r.calls.length, 0);
  assert.equal(local.store['s27:visits'], '2026-W50:2');
  assert.equal(visiting({ local, day: '2026-12-14T10:00:00Z' }).calls.length, 0); // neue Woche: wieder 1. Besuch
  assert.equal(visiting({ local, day: '2026-12-15T10:00:00Z' }).calls.length, 1);
});
await check('Wiederkehr: Neuladen in derselben Sitzung zählt nicht; Meldung hat keine Kennung', () => {
  const local = mem(), session = mem();
  visiting({ local, session });
  assert.equal(visiting({ local, session }).calls.length, 0);
  assert.equal(local.store['s27:visits'], '2026-W50:1');
  const r = visiting({ local });
  assert.deepEqual(body(r.calls[0]), { p_event: 'return_visit', p_key: '' });
});
await check('Wiederkehr abgeschaltet oder ohne Projekt: nichts gesendet, nichts gespeichert', () => {
  for (const o of [{ reportReturn: false }, { url: '' }]) {
    const local = mem(), session = mem();
    assert.equal(visiting({ ...o, local, session }).calls.length, 0);
    assert.deepEqual([local.store, session.store], [{}, {}]);
  }
});

const snap = (o: Partial<Snap> = {}): Snap => ({ mode: 'bot', format: 'free', ply: 0, over: false, ...o });
await check('Partieverlauf: Start, Ende; Abbruch beim Verlassen', () => {
  let r = trackGame(null, snap());
  assert.deepEqual(r.events, [['game_start', 'bot/free']]);
  r = trackGame(r.live, snap({ ply: 0 })); // gleiche Partie, nichts Neues
  assert.deepEqual(r.events, []);
  r = trackGame(r.live, snap({ ply: 5 }));
  r = trackGame(r.live, snap({ ply: 9, over: true }));
  assert.deepEqual(r.events, [['game_end', 'bot/free']]);
  r = trackGame(r.live, snap({ ply: 9, over: true }));
  assert.deepEqual(r.events, []);
  r = trackGame(r.live, null); // Menü nach Partieende: kein Abbruch
  assert.deepEqual(r.events, []);
  assert.equal(r.live, null);
  let a = trackGame(null, snap({ mode: 'online', format: 'draft' }));
  a = trackGame(a.live, snap({ mode: 'online', format: 'draft', ply: 3 }));
  a = trackGame(a.live, null);
  assert.deepEqual(a.events, [['game_abort', 'online/draft']]);
});
await check('Neustart nach Zügen: Abbruch der alten, Start der neuen; ohne Zug nur eine Partie', () => {
  let r = trackGame(null, snap());
  r = trackGame(r.live, snap({ ply: 4 }));
  r = trackGame(r.live, snap({ ply: 0 }));
  assert.deepEqual(r.events, [['game_abort', 'bot/free'], ['game_start', 'bot/free']]);
  let q = trackGame(null, snap());
  q = trackGame(q.live, snap());
  assert.deepEqual(q.events, []);
  let e = trackGame(null, snap({ ply: 6, over: true }));
  r = trackGame(trackGame(null, snap({ ply: 8, over: true })).live, snap({ ply: 0 }));
  assert.deepEqual(r.events, [['game_start', 'bot/free']]);
  assert.deepEqual(e.events, []);
});
await check('Wiederaufgenommene Partie zählt keinen zweiten Start, aber ihr Ende', () => {
  let r = trackGame(null, snap({ ply: 7 }));
  assert.deepEqual(r.events, []);
  r = trackGame(r.live, snap({ ply: 8, over: true }));
  assert.deepEqual(r.events, [['game_end', 'bot/free']]);
});

await check('Zählen nur auf der echten Seite, nicht lokal, im Smoke-Test oder mit ?net=local', () => {
  assert.equal(countingAllowed('maxsch73.github.io', ''), true);
  assert.equal(countingAllowed('maxsch73.github.io', '?lang=en'), true);
  assert.equal(countingAllowed('maxsch73.github.io', '?net=local'), false);
  for (const h of ['localhost', '127.0.0.1', '[::1]', '0.0.0.0', 'app.localhost']) assert.equal(countingAllowed(h, ''), false, h);
});

console.log(count + ' Tests bestanden');
