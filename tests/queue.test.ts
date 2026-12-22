// Warteschlange (src/lib/queue.ts) mit nachgebautem Server: Suche, Treffer, Abbruch, Fehler. node --no-warnings tests/queue.test.ts
import assert from 'node:assert/strict';
import { accountErrorKey } from '../src/lib/accountError.ts';
import type { RankedMatch } from '../src/lib/account.svelte.ts';
import { createQueue, type QueuePort, type QueueView } from '../src/lib/queue.ts';

let count = 0;
const test = async (name: string, fn: () => Promise<void>) => { await fn(); count++; console.log('ok ' + name); };

const MATCH = { id: 'partie', room: 'raum', color: 'w' as const, tc: '5+0', format: 'mirror', opponent: { name: 'Ben' } as RankedMatch['opponent'] };
function setup(server: Partial<QueuePort['server']> = {}) {
  const calls: string[] = [];
  const view: QueueView = { queueSince: null, queueErr: null, queueNow: 0, rankTc: '5+0', rankFormat: 'mirror', screen: 'queue' };
  const queue = createQueue({
    view,
    server: {
      join: async (tc, format) => (calls.push(`join ${tc} ${format}`), null),
      poll: async () => (calls.push('poll'), null),
      leave: async () => void calls.push('leave'),
      leaveOnExit: () => void calls.push('leaveOnExit'),
      load: async (id) => (calls.push('load ' + id), MATCH),
      ...server,
    },
    enter: async (m) => void calls.push('enter ' + m.id),
  });
  return { view, queue, calls };
}

await test('Suche: meldet Bedenkzeit und Format an und läuft, bis ein Gegner da ist', async () => {
  const { view, queue, calls } = setup();
  view.queueErr = accountErrorKey(new Error('alt'));
  await queue.start(1000);
  assert.equal(view.queueSince, 1000);
  assert.equal(view.queueErr, null);
  queue.tick(3000);
  assert.equal(view.queueNow, 3000);
  await queue.poll();
  assert.deepEqual(calls, ['join 5+0 mirror', 'poll']);
  assert.equal(view.queueSince, 1000);
});

await test('Treffer beim Anmelden: die Suche endet, die Partie wird betreten', async () => {
  const { view, queue, calls } = setup({ join: async () => 'partie' });
  await queue.start(1000);
  assert.equal(view.queueSince, null);
  assert.deepEqual(calls, ['load partie', 'enter partie']);
});

await test('Treffer beim Nachfragen: auch bei langsamem Laden wird die Partie nur einmal betreten', async () => {
  let loaded!: () => void;
  const slow = new Promise<void>((res) => (loaded = res));
  const { view, queue, calls } = setup({ poll: async () => 'partie', load: async () => (await slow, MATCH) });
  await queue.start(1000);
  const two = [queue.poll(), queue.poll()];
  loaded();
  await Promise.all(two);
  assert.equal(view.queueSince, null);
  assert.equal(calls.filter((c) => c === 'enter partie').length, 1);
});

await test('Treffer, dessen Partie nicht geladen werden kann: die Suche läuft weiter', async () => {
  const { view, queue, calls } = setup({ poll: async () => 'partie', load: async () => null });
  await queue.start(1000);
  await queue.poll();
  assert.equal(view.queueSince, 1000);
  assert.ok(!calls.some((c) => c.startsWith('enter')));
});

await test('Nachfragen nur während der Suche auf dem Warteschlangen-Bildschirm', async () => {
  const { view, queue, calls } = setup();
  await queue.poll();
  await queue.start(1000);
  view.screen = 'home';
  await queue.poll();
  assert.ok(!calls.includes('poll'));
});

await test('Abbruch: verlässt die Warteschlange; ein Treffer, der danach eintrifft, zählt nicht', async () => {
  let answer!: (id: string) => void;
  const { view, queue, calls } = setup({ poll: () => new Promise<string>((res) => (answer = res)) });
  await queue.start(1000);
  const open = queue.poll();
  await queue.cancel();
  answer('partie');
  await open;
  assert.equal(view.queueSince, null);
  assert.ok(calls.includes('leave'));
  assert.ok(!calls.includes('load partie'));
});

await test('Abbruch: endet auch dann, wenn der Server nicht antwortet', async () => {
  const { view, queue } = setup({ leave: async () => { throw new Error('Failed to fetch'); } });
  await queue.start(1000);
  await queue.cancel();
  assert.equal(view.queueSince, null);
  assert.equal(view.queueErr, null);
});

await test('Tab zu: nur während der Suche abmelden', async () => {
  const { queue, calls } = setup();
  queue.exit();
  await queue.start(1000);
  queue.exit();
  assert.equal(calls.filter((c) => c === 'leaveOnExit').length, 1);
});

await test('Fehler beim Anmelden: die Suche endet mit Meldung als Textschlüssel', async () => {
  const { view, queue } = setup({ join: async () => { throw new Error('Failed to fetch'); } });
  await queue.start(1000);
  assert.equal(view.queueSince, null);
  assert.equal(view.queueErr, accountErrorKey(new Error('Failed to fetch')));
});

await test('Fehler beim Nachfragen: die Suche läuft weiter, der nächste Versuch zählt', async () => {
  let tries = 0;
  const { view, queue, calls } = setup({ poll: async () => { if (!tries++) throw new Error('x'); return 'partie'; } });
  await queue.start(1000);
  await queue.poll();
  assert.equal(view.queueSince, 1000);
  assert.equal(view.queueErr, null);
  await queue.poll();
  assert.ok(calls.includes('enter partie'));
});

console.log(`\n${count} Tests bestanden`);
