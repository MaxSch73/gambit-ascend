// Tests des Hash-Routers: node --no-warnings tests/route.test.ts
import assert from 'node:assert/strict';
import { formatHash, parseHash, type Route } from '../src/lib/route.ts';
import { REPLAY_HASH_PREFIX } from '../src/lib/replay.ts';

let count = 0;
const check = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

check('Startseite und Unbekanntes', () => {
  for (const h of ['', '#', '#/', '#unbekannt', '#__proto__', '#constructor']) assert.deepEqual(parseHash(h), { kind: 'home' }, h);
});
check('Einladungslink #room= bleibt gültig', () => {
  assert.deepEqual(parseHash('#room=AbC123'), { kind: 'room', code: 'abc123' });
  assert.deepEqual(parseHash('#room=abc123/'), { kind: 'room', code: 'abc123' });
  assert.deepEqual(parseHash('#room=a'), { kind: 'home' });
});
check('Replay-Link #replay= bleibt gültig', () => {
  const h = REPLAY_HASH_PREFIX + 'abc_-123';
  assert.deepEqual(parseHash(h), { kind: 'replay', hash: h });
  assert.equal(formatHash(parseHash(h)), h);
});
check('Menüseiten und Rätselmodus', () => {
  assert.deepEqual(parseHash('#bot'), { kind: 'menu', page: 'botSetup', mode: 'all' });
  assert.deepEqual(parseHash('#puzzles/daily'), { kind: 'menu', page: 'puzzles', mode: 'daily' });
  assert.deepEqual(parseHash('#puzzles/quatsch'), { kind: 'menu', page: 'puzzles', mode: 'all' });
  assert.deepEqual(parseHash('#play'), { kind: 'play' });
});
check('Lernen, Einstellungen und Online', () => {
  for (const page of ['learn', 'settings', 'online'] as const) assert.deepEqual(parseHash('#' + page), { kind: 'menu', page, mode: 'all' }, page);
});
check('format ist die Umkehrung von parse', () => {
  const routes: Route[] = [
    { kind: 'home' }, { kind: 'play' }, { kind: 'room', code: 'abc123' },
    { kind: 'menu', page: 'localSetup', mode: 'all' }, { kind: 'menu', page: 'queue', mode: 'all' },
    { kind: 'menu', page: 'leaderboard', mode: 'all' }, { kind: 'menu', page: 'campaign', mode: 'all' },
    { kind: 'menu', page: 'puzzles', mode: 'all' }, { kind: 'menu', page: 'puzzles', mode: 'rush' }, { kind: 'menu', page: 'puzzles', mode: 'basics' },
    { kind: 'menu', page: 'learn', mode: 'all' }, { kind: 'menu', page: 'settings', mode: 'all' }, { kind: 'menu', page: 'online', mode: 'all' },
  ];
  for (const r of routes) assert.deepEqual(parseHash(formatHash(r)), r, formatHash(r));
});
console.log(`\n${count} Gruppen ok`);
