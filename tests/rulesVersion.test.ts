// Fingerabdruck der Regelversion (src/lib/rulesVersion.ts): Replay-Links, Gesicherte Partie, 404-Seite.
// node --no-warnings tests/rulesVersion.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { legalActions, newGame, play, type Action, type State } from '../src/core/chess.ts';
import { parseSavedGame, readSavedGame } from '../src/lib/match.ts';
import { encodeReplay, readReplay } from '../src/lib/replay.ts';
import { RULES_VERSION } from '../src/lib/rulesVersion.ts';

/** Wie `readReplay`, aber `null` statt des Grundes. */
const decodeReplay = (input: string) => { const r = readReplay(input); return typeof r === 'string' ? null : r; };
const test = (name: string, run: () => void) => { run(); console.log('ok ' + name); };
const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const NONE = { evo: null, hero: null, champ: null };

const payload = (token: string) => JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
const pack = (p: unknown) => Buffer.from(JSON.stringify(p)).toString('base64url');
/** Derselbe Link wie aus einer älteren Version (anderer Fingerabdruck) bzw. von vor dem Fingerabdruck. */
const older = (token: string) => pack({ ...payload(token), h: '0'.repeat(16) });
const bare = (token: string) => { const p = payload(token); delete p.h; return pack(p); };

/** Partie bis zum sofortigen Remis durch König und Läufer/Springer gegen König; Schlagzüge zuerst, fester Zufall. */
function deadEnding(): { actions: Action[]; end: State } {
  for (let seed = 1; seed < 500; seed++) {
    let a = seed;
    const rnd = (n: number) => { a = (a * 48271) % 2147483647; return a % n; };
    let s = newGame(NONE, NONE);
    const actions: Action[] = [];
    while (!s.result && actions.length < 600) {
      const all = legalActions(s).filter((x) => x.t === 'move');
      const captures = all.filter((x) => s.board[x.to]);
      const pool = captures.length ? captures : all;
      const next = pool[rnd(pool.length)];
      actions.push(next);
      s = play(s, next)!;
    }
    if (s.result?.reason === 'material' && s.board.filter(Boolean).length === 3) return { actions, end: s };
  }
  throw new Error('keine Partie mit totem Material gefunden');
}

/** Alte Partie, die nach dem heutigen Remis noch weiterlief: nicht mehr nachspielbar. */
function continued(): string {
  const { actions, end } = deadEnding();
  const from = end.board.findIndex((p) => p?.k === 'k' && p.c === end.turn);
  const to = [from - 8, from + 8, from - 1, from + 1].find((t) => t >= 0 && t < 64 && !end.board[t])!;
  return encodeReplay({ w: NONE, b: NONE, actions: [...actions, { t: 'move', from, to }] });
}

const short = encodeReplay({ w: NONE, b: NONE, actions: [{ t: 'move', from: 12, to: 28 }] });
const saved = (r: string) => ({ v: 1, r, names: null, me: null, format: 'free', tc: 'none' });

test('Fingerabdruck entsteht aus der Spiellogik, in Build, Dev und Tests aus derselben Quelle', () => {
  const source = read('src/core/chess.ts').replace(/\r\n/g, '\n');
  assert.equal(RULES_VERSION, createHash('sha256').update(source).digest('hex').slice(0, 16));
  assert.match(read('vite.config.ts'), /__RULES_HASH__: JSON\.stringify\(RULES_VERSION\)/);
});

test('Replay-Link trägt den Fingerabdruck; nur ein anderer zählt als ältere Version', () => {
  assert.equal(payload(short).h, RULES_VERSION);
  assert.equal(decodeReplay(short)!.outdated, false);
  assert.equal(decodeReplay(older(short))!.outdated, true);
  assert.equal(decodeReplay(bare(short))!.outdated, false, 'Link ohne Fingerabdruck bleibt nutzbar');
});

test('Weiterteilen behält den Fingerabdruck eines Replays aus anderer Regelversion', () => {
  const rep = decodeReplay(older(short))!;
  const again = encodeReplay({ w: rep.w, b: rep.b, actions: rep.actions, h: rep.h });
  assert.equal(payload(again).h, rep.h);
  assert.equal(decodeReplay(again)!.outdated, true);
});

test('Replay-Link: ungültig, aus älterer Version oder ohne Fingerabdruck nicht nachspielbar', () => {
  assert.equal(readReplay('#replay=kaputt'), 'invalid');
  assert.equal(readReplay('#replay='), 'invalid');
  assert.equal(readReplay(pack({ ...payload(short), h: 7 })), 'invalid');
  const long = continued();
  assert.equal(readReplay(long), 'invalid', 'mit heutigem Fingerabdruck ist der Zug schlicht regelwidrig');
  assert.equal(readReplay(older(long)), 'outdated');
  assert.equal(readReplay(bare(long)), 'unplayable');
  assert.equal(decodeReplay(older(long)), null);
});

test('Gesicherte Partie: Fingerabdruck, ältere Version und nicht mehr nachspielbar', () => {
  const ok = (r: string) => { const x = readSavedGame(saved(r)); assert.ok(typeof x !== 'string'); return x.outdated; };
  assert.equal(ok(short), false);
  assert.equal(ok(older(short)), true);
  assert.equal(ok(bare(short)), false);
  const long = continued();
  assert.equal(readSavedGame(saved(older(long))), 'outdated');
  assert.equal(readSavedGame(saved(bare(long))), 'unplayable');
  assert.equal(parseSavedGame(saved(older(long))), null);
  // Stand, der erst durch neuere Regeln beendet ist: nichts zum Fortsetzen, aber erklärt
  const dead = encodeReplay({ w: NONE, b: NONE, actions: deadEnding().actions });
  assert.equal(readSavedGame(saved(older(dead))), 'outdated');
  assert.equal(readSavedGame(saved(bare(dead))), 'unplayable');
  assert.equal(readSavedGame({ v: 2 }), 'invalid');
});

test('404-Seite: eigenständig, zweisprachig, feste Adressen, ohne Skript und ohne Vorab-Cache', () => {
  const html = read('public/404.html');
  assert.match(html, /lang="de"/);
  assert.match(html, /lang="en"/);
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(html, /font(-size)?:[^;}]*\dpx/, 'Schriftgrößen folgen der Browser-Einstellung');
  assert.doesNotMatch(html, /<script/i);
  // falsche Adressen liegen beliebig tief, relative Pfade gingen dort ins Leere
  const urls = [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(urls.includes('/gambit-ascend/'), 'Weg zum Spiel fehlt');
  for (const u of urls) assert.ok(u.startsWith('/gambit-ascend/'), 'relative Adresse: ' + u);
  assert.match(read('vite.config.ts'), /404\.html/, 'Service Worker lädt die 404-Seite nicht vor');
});
