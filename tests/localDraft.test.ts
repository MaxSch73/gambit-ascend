// Abwechselnd wählen an diesem Gerät, vor allem gegen einen Bot (src/lib/localDraft.ts): node --no-warnings tests/localDraft.test.ts
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import type { Kind } from '../src/core/chess.ts';
import { createDraft, type DraftSlot } from '../src/lib/modes.ts';
import { botDraftTurn, draftStep, leaveDraft, type LocalDraftPort } from '../src/lib/localDraft.ts';
import type { App } from '../src/lib/session.svelte.ts';

mock.timers.enable({ apis: ['setTimeout'] });

/** Oberfläche als einfaches Objekt; `sync` steht für den Effekt der App, der nach jeder Änderung der Wahl neu läuft. */
function setup(session: App['draftSession']) {
  const view: LocalDraftPort['view'] = { draftSession: session, screen: 'draft', isHost: false, botDraftTimer: undefined };
  const starts: unknown[][] = [];
  let cleanup: (() => void) | undefined;
  let seen: App['draftSession'] | undefined;
  const sync = () => {
    if (view.draftSession === seen) return;
    seen = view.draftSession;
    cleanup?.();
    cleanup = botDraftTurn(port);
  };
  const port: LocalDraftPort = {
    view,
    startLocal: (...a) => void starts.push(['local', ...a]),
    startBot: (...a) => void starts.push(['bot', ...a]),
    random: () => 0, // der Bot nimmt immer den ersten erlaubten Schritt
  };
  const step = () => view.draftSession?.state.step;
  /** Schritt des Spielers, wie ein Klick. */
  const click = (phase: 'ban' | 'pick', slot: DraftSlot, kind: Kind | null) => { draftStep(port, phase, slot, kind); sync(); };
  /** Wartezeit des Bots abwarten. */
  const wait = (ms = 350) => { mock.timers.tick(ms); sync(); };
  sync();
  return { view, starts, step, click, wait };
}
const vsBot = (myColor: 'w' | 'b'): App['draftSession'] => ({ mode: 'bot', state: createDraft(), tc: '5+0', botId: 'sela', myColor });

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

test('gegen den Bot (Spieler Weiß): Sperren und Wählen bis zum Partiestart', () => {
  const t = setup(vsBot('w'));
  t.wait(10_000);
  assert.equal(t.step(), 0, 'Spieler ist dran, der Bot wartet');
  t.click('ban', 'evo', 'p');
  t.click('ban', 'evo', 'b');
  assert.equal(t.step(), 1, 'Klick während der Bot dran ist');
  t.wait(349);
  assert.equal(t.step(), 1);
  t.wait(1);
  assert.equal(t.step(), 2, 'Bot sperrt nach 350 ms');
  t.click('pick', 'evo', 'r');
  t.wait();
  t.wait();
  t.click('pick', 'hero', 'n');
  t.click('pick', 'champ', 'q');
  assert.deepEqual(t.starts, []);
  t.wait();
  assert.deepEqual(t.starts, [['bot', { evo: 'r', hero: 'n', champ: 'q' }, { evo: 'b', hero: 'p', champ: 'k' }, 'w', 'sela', 'draft', '5+0']]);
  assert.equal(t.view.draftSession, null);
});

test('gegen den Bot (Spieler Schwarz): der Bot beginnt, der letzte Schritt des Spielers startet die Partie', () => {
  const t = setup(vsBot('b'));
  t.wait(); // Bot sperrt Evolution Bauer
  t.click('ban', 'hero', 'p');
  t.wait(); // Bot wählt Evolution Springer
  t.click('pick', 'evo', 'r');
  t.click('pick', 'hero', 'b');
  t.wait(); // Held: Läufer
  t.wait(); // Champion: König
  t.click('pick', 'champ', 'q');
  assert.deepEqual(t.starts, [['bot', { evo: 'n', hero: 'b', champ: 'k' }, { evo: 'r', hero: 'b', champ: 'q' }, 'b', 'sela', 'draft', '5+0']]);
  assert.equal(t.view.draftSession, null);
});

test('lokal zu zweit: beide Seiten klicken, kein Bot', () => {
  const t = setup({ mode: 'local', state: createDraft(), tc: 'none' });
  t.wait(10_000);
  assert.equal(t.step(), 0);
  t.click('ban', 'evo', 'p');
  t.click('ban', 'hero', 'p');
  t.click('pick', 'evo', 'n');
  t.click('pick', 'evo', 'r');
  t.click('pick', 'hero', 'n');
  t.click('pick', 'hero', 'b');
  t.click('pick', 'champ', 'q');
  t.click('pick', 'champ', 'k');
  assert.deepEqual(t.starts, [['local', { evo: 'n', hero: 'b', champ: 'q' }, { evo: 'r', hero: 'n', champ: 'k' }, 'draft', 'none']]);
});

test('Zurück während der Bot überlegt: kein Schritt, keine Partie', () => {
  const t = setup(vsBot('b'));
  leaveDraft(t.view);
  t.wait();
  assert.equal(t.view.draftSession, null);
  assert.equal(t.view.screen, 'botSetup');
  assert.deepEqual(t.starts, []);
});

console.log(`${count} Tests bestanden`);
