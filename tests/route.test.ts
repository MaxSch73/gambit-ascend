// Tests des Hash-Routers und der Seiten-Metadaten: node --no-warnings tests/route.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { t } from '../src/lib/i18n.ts';
import {
  BUSY_SCREENS, MENU_PAGES, docTitle, formatHash, isBusyScreen, isPausedRoute, needsAccountCheck, parseHash, routeOfScreen,
  type Route, type Screen,
} from '../src/lib/route.ts';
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
check('Übergabe-Link #handover= wird erkannt und unverändert zurückgegeben', () => {
  const h = '#handover=abc_-123';
  assert.deepEqual(parseHash(h), { kind: 'handover', hash: h });
  assert.equal(formatHash(parseHash(h)), h);
});
check('Menüseiten und Rätselmodus', () => {
  assert.deepEqual(parseHash('#bot'), { kind: 'menu', page: 'botSetup', mode: 'all' });
  assert.deepEqual(parseHash('#puzzles/daily'), { kind: 'menu', page: 'puzzles', mode: 'daily' });
  assert.deepEqual(parseHash('#puzzles/quatsch'), { kind: 'menu', page: 'puzzles', mode: 'all' });
  assert.deepEqual(parseHash('#play'), { kind: 'play' });
});
check('Statistik #stats ist eine Menüseite', () => {
  assert.deepEqual(parseHash('#stats'), { kind: 'menu', page: 'stats', mode: 'all' });
  assert.equal(formatHash({ kind: 'menu', page: 'stats', mode: 'all' }), '#stats');
});
check('Lernen, Einstellungen und Online', () => {
  for (const page of ['learn', 'settings', 'online'] as const) assert.deepEqual(parseHash('#' + page), { kind: 'menu', page, mode: 'all' }, page);
});
check('format ist die Umkehrung von parse für alle Menüseiten und Routen', () => {
  const routes: Route[] = [
    { kind: 'home' }, { kind: 'play' }, { kind: 'room', code: 'abc123' }, { kind: 'watch', code: 'xyz999' },
    ...MENU_PAGES.map((page): Route => ({ kind: 'menu', page, mode: 'all' })),
    { kind: 'menu', page: 'puzzles', mode: 'rush' }, { kind: 'menu', page: 'puzzles', mode: 'basics' },
  ];
  for (const r of routes) assert.deepEqual(parseHash(formatHash(r)), r, formatHash(r));
});
check('gewertete Partien pausiert: nur Warteschlange und Rangliste sind gesperrt', () => {
  for (const h of ['#ranked', '#leaderboard']) {
    assert.equal(isPausedRoute(parseHash(h), false), true, h);
    assert.equal(isPausedRoute(parseHash(h), true), false, h);
  }
  for (const h of ['', '#bot', '#online', '#stats', '#room=abc123']) assert.equal(isPausedRoute(parseHash(h), false), false, h);
});
check('routeOfScreen Roundtrip und isBusyScreen', () => {
  const ctx = { room: '', watchRoom: 'w1234', puzzleMode: 'daily' as const, hash: '#replay=abc' };
  assert.deepEqual(parseHash(formatHash(routeOfScreen('home', ctx))), { kind: 'home' });
  assert.deepEqual(parseHash(formatHash(routeOfScreen('puzzles', ctx))), { kind: 'menu', page: 'puzzles', mode: 'daily' });
  assert.deepEqual(parseHash(formatHash(routeOfScreen('watch', ctx))), { kind: 'watch', code: 'w1234' });
  assert.deepEqual(parseHash(formatHash(routeOfScreen('replay', ctx))), { kind: 'replay', hash: '#replay=abc' });
  assert.deepEqual(parseHash(formatHash(routeOfScreen('game', ctx))), { kind: 'play' });
  assert.deepEqual(parseHash(formatHash(routeOfScreen('game', { ...ctx, room: 'r5678' }))), { kind: 'room', code: 'r5678' });
  for (const page of MENU_PAGES) {
    const r = routeOfScreen(page, { puzzleMode: 'all' });
    assert.deepEqual(parseHash(formatHash(r)), r, page);
    assert.equal(isBusyScreen(page), false, page);
  }
  for (const s of BUSY_SCREENS) assert.equal(isBusyScreen(s), true, s);
  for (const s of ['home', 'replay'] as Screen[]) assert.equal(isBusyScreen(s), false, s);
});
check('docTitle nennt jede Seite eindeutig in beiden Sprachen', () => {
  assert.equal(docTitle({ kind: 'home' }, 'de'), 'Gambit Ascend');
  assert.equal(docTitle({ kind: 'menu', page: 'puzzles', mode: 'all' }, 'de'), 'Rätsel – Gambit Ascend');
  assert.equal(docTitle({ kind: 'menu', page: 'puzzles', mode: 'daily' }, 'de'), 'Tagesrätsel – Gambit Ascend');
  assert.equal(docTitle({ kind: 'menu', page: 'puzzles', mode: 'all' }, 'en'), 'Puzzles – Gambit Ascend');
  assert.equal(docTitle({ kind: 'menu', page: 'settings', mode: 'all' }, 'en'), 'Settings – Gambit Ascend');
  assert.equal(docTitle({ kind: 'room', code: 'abc123' }, 'de'), 'Raum abc123 – Gambit Ascend');
  assert.equal(docTitle({ kind: 'play' }, 'de'), 'Partie – Gambit Ascend');
  assert.equal(docTitle({ kind: 'replay', hash: '#replay=x' }, 'en'), 'Analysis – Gambit Ascend');
  assert.equal(docTitle({ kind: 'watch', code: 'abcd' }, 'de'), 'Zuschauen – Gambit Ascend');
  for (const lang of ['de', 'en'] as const) {
    const titles = MENU_PAGES.map((page) => docTitle({ kind: 'menu', page, mode: 'all' }, lang));
    assert.equal(new Set(titles).size, MENU_PAGES.length, 'eindeutige Seitentitel in ' + lang);
  }
});
check('needsAccountCheck: Supabase nur bei Sitzung oder Login-Rücksprung', () => {
  assert.equal(needsAccountCheck([], '', ''), false);
  assert.equal(needsAccountCheck(['sb-abc-auth-token'], '', ''), true);
  assert.equal(needsAccountCheck(['sb-abc-auth-token-code-verifier'], '', ''), true);
  assert.equal(needsAccountCheck(['s27:prefs', 'sb-other'], '', '#room=abcd'), false);
  assert.equal(needsAccountCheck([], '?code=xyz', ''), true);
  assert.equal(needsAccountCheck([], '?net=local&error_description=x', ''), true);
  assert.equal(needsAccountCheck([], '', '#access_token=t&type=recovery'), true);
  assert.equal(needsAccountCheck([], '?net=local', '#replay=abc'), false);
});
check('Ausgelieferte Seite und Linkvorschau sind englisch, jede Angabe genau einmal', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const meta = (key: string) => [...html.matchAll(/<meta\s[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes(`name="${key}"`) || tag.includes(`property="${key}"`))
    .map((tag) => /content="([^"]*)"/.exec(tag)?.[1]);
  assert.deepEqual([...html.matchAll(/<html[^>]*\slang="([^"]*)"/g)].map((m) => m[1]), ['en']);
  assert.deepEqual(meta('description'), [t('en').metaDescription]);
  assert.deepEqual(meta('og:description'), ['Chess with evolutions, heroes and champions. Play against bots, solve puzzles or play online.']);
  assert.deepEqual(meta('og:locale'), ['en_US']);
  assert.deepEqual(meta('og:locale:alternate'), []);
  assert.deepEqual(meta('og:image'), ['https://maxsch73.github.io/gambit-ascend/og.png']);
});
console.log(`\n${count} Gruppen ok`);
