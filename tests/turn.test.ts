// TURN-Ausweg (#6): Client, Umschalten in net.ts und die Edge Function „turn“ mit nachgestellten Antworten.
// node --no-warnings tests/turn.test.ts
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { connect } from '../src/net.ts';
import { fetchTurn, type IceServer } from '../src/lib/turn.ts';
import { createHandler, type Deps } from '../supabase/functions/turn/handler.ts';

let count = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  count++;
  console.log('ok', name);
}
console.error = () => {}; // die Function protokolliert die nachgestellten Fehler
// Fristen laufen auf einer gestellten Uhr: tick() lässt nur die offenen Promises durch, sleep() stellt sie vor.
mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
const tick = () => new Promise((r) => setImmediate(r));
const reply = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });

const SERVERS: IceServer[] = [{ urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'u1', credential: 'c1' }];

// ---------- Client ----------

await test('ohne Supabase, bei Sperre, Netzfehler oder falscher Antwort gibt es kein TURN', async () => {
  let calls = 0;
  const f = (res: () => Response) => (async () => { calls++; return res(); }) as typeof fetch;
  assert.equal(await fetchTurn('', '', f(() => reply({ iceServers: SERVERS }))), null);
  assert.equal(calls, 0);
  assert.equal(await fetchTurn('https://x', 'k', f(() => reply({ error: 'limit' }, 503))), null);
  assert.equal(await fetchTurn('https://x', 'k', f(() => { throw new Error('offline'); })), null);
  assert.equal(await fetchTurn('https://x', 'k', f(() => reply({ iceServers: [] }))), null);
  assert.equal(await fetchTurn('https://x', 'k', f(() => reply({ iceServers: [{ urls: 'stun:a' }] }))), null);
  assert.deepEqual(await fetchTurn('https://x', 'k', f(() => reply({ iceServers: SERVERS }))), SERVERS);
});

// ---------- Umschalten ----------

function fakeTrystero() {
  const rooms: any[] = [];
  function make(config: any): any {
    const sent: unknown[] = [];
    const actions = new Map<string, { fn?: (d: unknown, ctx: { peerId: string }) => void }>();
    const room: any = {
      pings: [] as string[], rtt: async (_id: string) => 0,
      ping(id: string) { room.pings.push(id); return room.rtt(id); },
      config, sent, actions, left: false,
      join: undefined as any, leavePeer: undefined as any, fail: undefined as any,
      ready: Promise.resolve(),
      makeAction(type: string) {
        const a: { fn?: (d: unknown, ctx: { peerId: string }) => void } = {};
        actions.set(type, a);
        return { send: async (d: unknown) => { sent.push([type, d]); }, onMessage: (fn: typeof a.fn) => { a.fn = fn; return () => {}; } };
      },
      onPeerJoin(fn: unknown) { room.join = fn; return () => {}; },
      onPeerLeave(fn: unknown) { room.leavePeer = fn; return () => {}; },
      onError(fn: unknown) { room.fail = fn; return () => {}; },
      async leave() { room.left = true; },
    };
    return room;
  }
  return { rooms, joinRoom: ((config: any) => { const r = make(config); rooms.push(r); return r; }) as any };
}
const FAILED = { code: 'peer-connect-failed' };

const TRYING = { code: 'relay-trying' };
const sleep = (ms: number) => { mock.timers.tick(ms); return tick(); };

async function open(turn: () => Promise<IceServer[] | null>, relayWaitMs = 60_000) {
  const fake = fakeTrystero();
  let asked = 0;
  const net = await connect('abc234', { joinRoom: fake.joinRoom, turn: () => { asked++; return turn(); }, relayWaitMs });
  const seen: unknown[] = [];
  const got: unknown[] = [];
  let joins = 0;
  net.onError = (e) => seen.push(e);
  net.onJoin = () => joins++;
  net.on('act', (d) => got.push(d));
  return { fake, net, seen, got, asked: () => asked, joins: () => joins };
}

await test('gescheiterte Direktverbindung: Wartemeldung statt Fehler, derselbe Raum mit TURN; Nachrichten laufen weiter', async () => {
  const t = await open(async () => SERVERS);
  assert.equal(t.asked(), 0, 'vorab wird nichts geholt');
  assert.equal(t.fake.rooms[0].config.turnConfig, undefined);
  t.fake.rooms[0].fail(FAILED);
  assert.deepEqual(t.seen, [], 'ohne Zugangsdaten noch keine Meldung');
  await tick();
  assert.deepEqual(t.seen, [TRYING]);
  assert.equal(t.fake.rooms.length, 2);
  assert.ok(t.fake.rooms[0].left);
  assert.deepEqual(t.fake.rooms[1].config.turnConfig, SERVERS);
  t.fake.rooms[1].join({ peerId: 'p' });
  assert.equal(t.joins(), 1);
  t.fake.rooms[1].actions.get('act')!.fn!({ n: 1 }, { peerId: 'p' });
  assert.deepEqual(t.got, [{ n: 1 }]);
  t.net.send('act', 2);
  assert.deepEqual(t.fake.rooms[1].sent, [['act', 2]]);
  t.net.leave();
});

await test('TURN abgeschaltet: derselbe Raum bleibt, nur der Fehler wie bisher', async () => {
  const t = await open(async () => null);
  t.fake.rooms[0].fail(FAILED);
  t.fake.rooms[0].fail({ code: 'handshake-failed' }); // während des Abrufs erwartbar
  await tick();
  assert.deepEqual(t.seen, [FAILED]);
  assert.deepEqual([t.fake.rooms.length, t.fake.rooms[0].left], [1, false]);
});

await test('auch mit TURN keine Verbindung: bis zur Frist nur die Wartemeldung, dann der Fehler', async () => {
  const t = await open(async () => SERVERS, 60);
  t.fake.rooms[0].fail(FAILED);
  await tick();
  t.fake.rooms[1].fail(FAILED); // z. B. die Gegenseite ist noch nicht gewechselt
  t.fake.rooms[1].fail({ code: 'handshake-failed' });
  assert.deepEqual(t.seen, [TRYING]);
  await sleep(90);
  assert.deepEqual(t.seen, [TRYING, FAILED]);
  t.fake.rooms[1].fail(FAILED);
  assert.deepEqual(t.seen, [TRYING, FAILED, FAILED]);
  t.net.leave();
});

await test('mit TURN verbunden oder Raum verlassen: nach der Frist kommt kein Fehler', async () => {
  const joined = await open(async () => SERVERS, 30);
  const left = await open(async () => SERVERS, 30);
  joined.fake.rooms[0].fail(FAILED);
  left.fake.rooms[0].fail(FAILED);
  await tick();
  joined.fake.rooms[1].join({ peerId: 'p' });
  joined.fake.rooms[1].leavePeer({ peerId: 'p' });
  left.net.leave();
  await sleep(60);
  assert.deepEqual([joined.seen, left.seen], [[TRYING], [TRYING]]);
  joined.net.leave();
});

await test('nur nach gescheiterter Direktverbindung und nicht, solange ein Peer verbunden ist', async () => {
  const t = await open(async () => SERVERS);
  t.fake.rooms[0].fail({ code: 'relay-failed' });
  t.fake.rooms[0].fail({ code: 'handshake-failed' });
  t.fake.rooms[0].join({ peerId: 'p' });
  t.fake.rooms[0].fail(FAILED); // ein Dritter kam nicht durch
  await tick();
  assert.deepEqual([t.asked(), t.fake.rooms.length], [0, 1]);
  assert.deepEqual(t.seen, [{ code: 'relay-failed' }, { code: 'handshake-failed' }, FAILED]);
});

await test('nur ein Abruf, solange die Zugangsdaten gelten', async () => {
  const t = await open(async () => SERVERS);
  t.fake.rooms[0].fail(FAILED);
  t.fake.rooms[0].fail(FAILED);
  await tick();
  t.fake.rooms[1].fail(FAILED);
  await tick();
  assert.deepEqual([t.asked(), t.fake.rooms.length], [1, 2]);
  t.net.leave();
});

await test('Raum während des Abrufs verlassen: kein neuer Beitritt', async () => {
  const t = await open(async () => SERVERS);
  t.fake.rooms[0].fail(FAILED);
  t.net.leave();
  await tick();
  assert.equal(t.fake.rooms.length, 1);
  assert.deepEqual(t.seen, []);
});

await test('Senden während des Raumwechsels: die Aktion landet nicht fest beim alten Raum', async () => {
  const t = await open(async () => SERVERS);
  let release!: () => void;
  const old = t.fake.rooms[0];
  old.leave = () => new Promise<void>((r) => (release = r));
  old.fail(FAILED);
  await tick();
  t.net.sendAll('act', 1); // der alte Raum ist noch beim Verlassen
  release();
  await tick();
  t.fake.rooms[1].join({ peerId: 'p' });
  t.net.send('act', 2);
  assert.deepEqual(t.fake.rooms[1].sent, [['act', 2]]);
  t.fake.rooms[1].actions.get('act')!.fn!({ n: 1 }, { peerId: 'p' });
  assert.deepEqual(t.got, [{ n: 1 }]);
  t.net.leave();
});

// ---------- Laufzeit ----------

await test('Laufzeit: kleinste der letzten Messungen, Fehler zählen nicht, ein neuer Peer wird neu gemessen', async () => {
  const t = await open(async () => SERVERS);
  const room = t.fake.rooms[0];
  assert.equal(t.net.latency(), 0, 'ohne Messung nichts');
  const next = [240, 180, -1, 300, 310, 320, 330, 340];
  room.rtt = async () => { const ms = next.shift()!; if (ms < 0) throw new Error('weg'); return ms; };
  room.join({ peerId: 'p' });
  await tick();
  assert.equal(t.net.latency(), 240);
  for (const want of [180, 180, 180]) { await sleep(10_000); assert.equal(t.net.latency(), want); }
  for (let i = 0; i < 4; i++) await sleep(10_000);
  assert.equal(t.net.latency(), 300, 'alte Messungen fallen heraus');
  // Antwortet der Peer nicht mehr, bleibt es beim Stand; eine Antwort nach dem Wechsel zählt nicht mehr
  let late!: (ms: number) => void;
  room.rtt = () => new Promise<number>((r) => (late = r));
  await sleep(10_000);
  room.leavePeer({ peerId: 'p' });
  late(5);
  await tick();
  assert.equal(t.net.latency(), 0);
  room.rtt = async () => 90;
  room.join({ peerId: 'q' });
  await tick();
  assert.equal(t.net.latency(), 90);
  t.net.leave();
  const count = room.pings.length;
  await sleep(60_000);
  assert.equal(room.pings.length, count, 'nach dem Verlassen wird nicht mehr gemessen');
});

// ---------- Edge Function ----------

const ENV: Record<string, string> = {
  TURN_KEY_ID: 'key', TURN_KEY_API_TOKEN: 'secret', CF_ACCOUNT_ID: 'acc', CF_ANALYTICS_TOKEN: 'ana',
  SWEEP_SECRET: 'sweep', SUPABASE_SERVICE_ROLE_KEY: 'service',
};

function server(o: { env?: Record<string, string>; rpc?: Record<string, unknown>; cf?: (url: string) => Response } = {}) {
  const rpcs: [string, any][] = [];
  const calls: { url: string; init: RequestInit }[] = [];
  const answers: Record<string, unknown> = { turn_reserve: 'ok', turn_store: true, turn_report: [], turn_revoked: null, ...o.rpc };
  const deps: Deps = {
    env: (k) => (o.env ?? ENV)[k],
    rpc: async (fn, args) => { rpcs.push([fn, args]); return answers[fn]; },
    fetch: (async (url: any, init: any) => {
      calls.push({ url: String(url), init });
      return o.cf ? o.cf(String(url)) : reply({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp'], username: 'u1', credential: 'c1' }] }, 201);
    }) as typeof fetch,
  };
  const handle = createHandler(deps);
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    handle(new Request('https://x/functions/v1/turn', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.7', ...headers }, body: JSON.stringify(body) }));
  return { rpcs, calls, post };
}

await test('Ausgabe: 2 h gültig, nur TURN ohne Port 53, Zähler ohne IP im Klartext', async () => {
  const s = server();
  const res = await s.post({});
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { iceServers: SERVERS });
  assert.equal(s.calls[0].url, 'https://rtc.live.cloudflare.com/v1/turn/keys/key/credentials/generate-ice-servers');
  assert.equal((s.calls[0].init.headers as any).Authorization, 'Bearer secret');
  assert.equal(s.calls[0].init.body, '{"ttl":7200}');
  assert.deepEqual(s.rpcs.map((r) => r[0]), ['turn_reserve', 'turn_store']);
  assert.match(s.rpcs[0][1].p_client, /^[0-9a-f]{64}$/);
  assert.equal(s.rpcs[1][1].p_username, 'u1');
  assert.ok(!JSON.stringify(s.rpcs).includes('203.0.113.7'));
});

await test('fehlendes Geheimnis oder gesperrt: keine Zugangsdaten, Cloudflare wird nicht gefragt', async () => {
  for (const k of ['TURN_KEY_ID', 'TURN_KEY_API_TOKEN', 'CF_ACCOUNT_ID', 'CF_ANALYTICS_TOKEN']) {
    const s = server({ env: { ...ENV, [k]: '' } });
    assert.equal((await s.post({})).status, 503, k);
    assert.equal(s.calls.length, 0);
  }
  for (const why of ['off', 'stale', 'limit', 'daily', 'client', null]) {
    const s = server({ rpc: { turn_reserve: why } });
    assert.equal((await s.post({})).status, 503, String(why));
    assert.equal(s.calls.length, 0);
  }
});

await test('zwischen Zählen und Speichern gesperrt: sofort widerrufen statt ausgeben', async () => {
  const s = server({ rpc: { turn_store: false }, cf: (url) => (url.endsWith('/revoke') ? reply(null, 204) : reply({ iceServers: SERVERS }, 201)) });
  assert.equal((await s.post({})).status, 503);
  assert.equal(s.calls[1].url, 'https://rtc.live.cloudflare.com/v1/turn/keys/key/credentials/u1/revoke');
  assert.equal(s.rpcs.at(-1)![0], 'turn_revoked');
});

await test('Cloudflare antwortet mit Fehler: keine Zugangsdaten', async () => {
  assert.equal((await server({ cf: () => reply({}, 500) }).post({})).status, 503);
  assert.equal((await server({ cf: () => reply({ iceServers: [] }, 201) }).post({})).status, 503);
});

const usage = (groups: unknown) => reply({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: groups }] } }, errors: null });
const SWEEP = [{ sweep: true }, { 'x-sweep-secret': 'sweep' }] as const;

await test('Minutenlauf: nur mit SWEEP_SECRET', async () => {
  const s = server();
  assert.equal((await s.post({ sweep: true })).status, 401);
  assert.equal((await s.post({ sweep: true }, { 'x-sweep-secret': 'nein' })).status, 401);
  assert.equal((await server({ env: { ...ENV, SWEEP_SECRET: '' } }).post({ sweep: true }, { 'x-sweep-secret': '' })).status, 401);
  assert.equal(s.rpcs.length, 0);
});

await test('Minutenlauf: egressBytes melden, Widerrufe ausführen; gescheiterte bleiben offen', async () => {
  const s = server({
    rpc: { turn_report: ['a/b', 'kaputt'] },
    cf: (url) => (url.includes('graphql') ? usage([{ sum: { egressBytes: 1234 } }]) : reply(null, url.includes('kaputt') ? 500 : 204)),
  });
  assert.equal((await s.post(...SWEEP)).status, 200);
  assert.deepEqual(s.rpcs[0], ['turn_report', { p_bytes: 1234 }]);
  assert.equal((s.calls[0].init.headers as any).Authorization, 'Bearer ana');
  assert.match(JSON.parse(s.calls[0].init.body as string).query, /accountTag: "acc".*egressBytes/s);
  assert.ok(s.calls.some((c) => c.url.endsWith('/credentials/a%2Fb/revoke')));
  assert.deepEqual(s.rpcs.slice(1), [['turn_revoked', { p_username: 'a/b' }]]);
});

await test('Verbrauch nicht abrufbar: nichts gilt als geprüft', async () => {
  const bad = [
    () => reply({}, 403),
    () => reply({ data: null, errors: [{ message: 'x' }] }),
    () => reply({ data: { viewer: { accounts: [] } } }),
    () => usage([{ sum: {} }]),
    () => { throw new Error('offline'); },
  ];
  for (const cf of bad) {
    const s = server({ cf });
    await s.post(...SWEEP);
    assert.deepEqual(s.rpcs[0], ['turn_report', { p_bytes: null }]);
  }
  const none = server({ cf: () => usage([]) });
  await none.post(...SWEEP);
  assert.deepEqual(none.rpcs[0], ['turn_report', { p_bytes: 0 }]);
});

console.log(`\n${count} TURN-Prüfungen bestanden`);
