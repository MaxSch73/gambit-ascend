import assert from 'node:assert/strict';
import { encodeReplay } from '../../src/lib/replay.ts';
import { base, at, ok, section, known, newContext, watch, shot } from '../smoke-lib.ts';

// Ungültige Links und nicht mehr fortsetzbare Gesicherte Partien werden erklärt, die 404-Seite führt zum Spiel.
await section('Ungültige Links, alte Partien, 404', async () => {
  const none = { evo: null, hero: null, champ: null };
  const token = encodeReplay({ w: none, b: none, actions: [{ t: 'move', from: 12, to: 28 }] });
  const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  // regelwidriger Zug und fremder Fingerabdruck: aus älterer Version, nicht nachspielbar
  const old = Buffer.from(JSON.stringify({ ...payload, h: '0'.repeat(16), actions: [[0, 12, 36]] })).toString('base64url');
  const stored = JSON.stringify({ v: 1, r: old, names: null, me: null, format: 'free', tc: 'none' });

  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const page = watch(await ctx.newPage(), 'alt');
  at('ungültiger Replay-Link');
  await page.goto(base + '#replay=kaputt');
  await page.getByRole('alert').filter({ hasText: 'Dieser Link zur Partie ist ungültig' }).waitFor();
  at('alter Replay-Link');
  await page.evaluate((h) => { location.hash = h; }, '#replay=' + old);
  await page.getByRole('alert').filter({ hasText: 'älteren Version der Regeln' }).waitFor();

  at('alter, noch nachspielbarer Replay-Link');
  await page.goto(base + '#replay=' + Buffer.from(JSON.stringify({ ...payload, h: '0'.repeat(16) })).toString('base64url'));
  await page.getByRole('note').filter({ hasText: 'älteren Version der Regeln' }).waitFor();

  at('alte Gesicherte Partie');
  await page.evaluate((v) => localStorage.setItem('s27:saved', v), stored);
  await page.goto(base);
  await page.reload();
  await page.getByText('Deine gesicherte Partie stammt aus einer älteren Version').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('s27:saved')), stored, 'still gelöscht');
  await page.getByRole('button', { name: 'Gesicherte Partie entfernen' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('s27:saved')), null);

  at('beschädigte Gesicherte Partie (kein JSON)');
  const broken = '{"v":1,"r":"abgeschn';
  await page.evaluate((v) => localStorage.setItem('s27:saved', v), broken);
  await page.reload();
  await page.getByRole('alert').filter({ hasText: 'Deine gesicherte Partie ist beschädigt' }).waitFor();
  await shot(page, 'beschaedigt-de');
  assert.equal(await page.evaluate(() => localStorage.getItem('s27:saved')), broken, 'still überschrieben oder gelöscht');
  await page.getByRole('button', { name: 'Gesicherte Partie entfernen' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('s27:saved')), null);
  await page.getByRole('alert').waitFor({ state: 'detached' });
  await ctx.close();

  at('404-Seite');
  const plain = await newContext({ serviceWorkers: 'block' });
  const lost = watch(await plain.newPage(), '404');
  await lost.goto(base + '404.html');
  await lost.getByRole('heading', { name: 'Seite nicht gefunden' }).waitFor();
  assert.equal(await lost.getByRole('link', { name: 'Zum Spiel' }).getAttribute('href'), '/gambit-ascend/');
  await plain.close();
  ok('Ungültige Links und alte Partien werden erklärt, 404-Seite führt zum Spiel');
});
