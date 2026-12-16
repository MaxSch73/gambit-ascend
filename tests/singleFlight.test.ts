// Ein Ablauf je Schlüssel gleichzeitig (src/lib/singleFlight.ts), Grundlage für das Betreten gewerteter Partien.
// node --no-warnings tests/singleFlight.test.ts
import assert from 'node:assert/strict';
import { singleFlight } from '../src/lib/singleFlight.ts';

let count = 0;
const test = async (name: string, fn: () => Promise<void>) => { await fn(); count++; console.log('ok ' + name); };
const defer = <T,>() => { let res!: (v: T) => void, rej!: (e: unknown) => void; const p = new Promise<T>((a, b) => { res = a; rej = b; }); return { p, res, rej }; };

await test('Warteschlange: zweiter Takt mit derselben Partie, während der erste noch lädt, startet nichts Neues', async () => {
  // Nachbau des Fehlers: poll_queue liefert bis zu 2 Minuten dieselbe ID; dauert loadMatch länger als 2 s, lief enterRanked doppelt
  // und registrierte einen zweiten Schlüssel, den register_key verwirft (Partie nicht gewertet).
  const keys: string[] = [];
  const load = defer<void>();
  const enter = singleFlight((id: string) => id, async (id: string) => { await load.p; keys.push('key-for-' + id + '-' + keys.length); });
  const a = enter('m1');
  const b = enter('m1'); // nächster Takt der Warteschlange
  assert.equal(a, b, 'derselbe laufende Ablauf');
  load.res();
  await Promise.all([a, b]);
  assert.deepEqual(keys, ['key-for-m1-0'], 'genau ein Schlüssel');
});

await test('Nach dem Ende darf derselbe Schlüssel wieder laufen; andere Schlüssel laufen parallel', async () => {
  let runs = 0;
  const f = singleFlight((k: string) => k, async () => { runs++; });
  await f('a');
  await f('a');
  await Promise.all([f('x'), f('y')]);
  assert.equal(runs, 4);
});

await test('Fehler geben den Schlüssel frei und erreichen jeden Wartenden', async () => {
  let n = 0;
  const f = singleFlight(() => 'k', async () => { n++; if (n === 1) throw new Error('netz'); return n; });
  const [r1, r2] = await Promise.allSettled([f(), f()]);
  assert.equal(r1.status, 'rejected');
  assert.equal(r2.status, 'rejected');
  assert.equal(await f(), 2, 'nächster Versuch läuft neu');
});

console.log(`\n${count} Tests ok`);
