// Sitz-Sperre je Tab (src/lib/seatLock.ts) gegen die echten Web Locks von Node: jede Instanz steht für einen Tab.
// node --no-warnings tests/seatLock.test.ts
import assert from 'node:assert/strict';
import { createSeatLock } from '../src/lib/seatLock.ts';

let count = 0;
const test = async (name: string, fn: () => Promise<void>) => { await fn(); count++; console.log('ok ' + name); };
const settle = () => new Promise((r) => setTimeout(r, 20));
let no = 0;
const seat = () => 'seat-test-' + ++no;

await test('nur ein Tab bekommt den Sitz; schließt er, rückt der zweite nach', async () => {
  const name = seat(), a = createSeatLock(), b = createSeatLock();
  let freed = 0;
  assert.equal(await a.claim(name), true);
  assert.equal(await b.claim(name, { free: () => freed++ }), false);
  assert.equal(await b.claim(name), false, 'erneutes Öffnen ändert nichts');
  assert.equal(freed, 0);
  a.release();
  await settle();
  assert.equal(freed, 1);
  assert.equal(await b.claim(name), true);
  b.release();
});

await test('derselbe Tab öffnet seinen Raum erneut; beide Sitze sind unabhängig', async () => {
  const name = seat(), a = createSeatLock(), b = createSeatLock();
  assert.equal(await a.claim(name + ':h'), true);
  assert.equal(await a.claim(name + ':h'), true);
  assert.equal(await b.claim(name + ':g'), true);
  a.release();
  b.release();
});

await test('wer den Raum verlässt, wartet nicht weiter auf den Sitz', async () => {
  const name = seat(), a = createSeatLock(), b = createSeatLock(), c = createSeatLock();
  let freed = 0;
  await a.claim(name);
  await b.claim(name, { free: () => freed++ });
  b.release();
  a.release();
  await settle();
  assert.equal(freed, 0);
  assert.equal(await c.claim(name), true);
  c.release();
});

await test('Übergabe-Link: der neue Tab nimmt den Sitz, der alte erfährt es', async () => {
  const name = seat(), a = createSeatLock(), b = createSeatLock();
  let stolen = 0;
  await a.claim(name, { stolen: () => stolen++ });
  assert.equal(await b.claim(name, { steal: true, stolen: () => assert.fail('der neue Tab behält den Sitz') }), true);
  await settle();
  assert.equal(stolen, 1);
  assert.equal(await b.claim(name, { steal: true }), true, 'sich selbst nimmt kein Tab den Sitz');
  b.release();
});

await test('ohne Web Locks bleibt alles wie bisher', async () => {
  const name = seat();
  assert.equal(await createSeatLock(null).claim(name), true);
  assert.equal(await createSeatLock(null).claim(name), true);
  const refusing = { request: () => Promise.reject(new Error('SecurityError')) };
  assert.equal(await createSeatLock(refusing).claim(name), true);
});

console.log(`\n${count} Sitz-Sperren-Tests bestanden`);
