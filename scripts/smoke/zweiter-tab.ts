import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { at, base, boardText, hostWhite, known, move, ok, section, square, watch } from '../smoke-lib.ts';

// Zweiter Tab desselben Spielers (#130): Er sagt nur Bescheid, ändert nichts und übernimmt erst, wenn der erste zu ist.
await section('Zweiter Tab', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const host = watch(await ctx.newPage(), 'tab-host');
  await host.goto(base + '?net=local#online');
  await host.getByRole('button', { name: 'Raum erstellen' }).click();
  await host.waitForURL(/#room=/);
  const link = await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
  const guest = watch(await ctx.newPage(), 'tab-guest');
  await guest.goto(link);
  await hostWhite(host);
  await host.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Partie starten');
    return b && !(b as HTMLButtonElement).disabled;
  });
  await host.getByRole('button', { name: 'Partie starten' }).click();
  await square(guest, 'e7').waitFor();
  await move(host, 'e2', 'e4');
  const has = (page: Page, sq: string) =>
    page.waitForFunction((s) => document.querySelector(`.board [aria-label^="${s}"]`)?.getAttribute('aria-label')?.includes(','), sq);
  await has(guest, 'e4');
  const code = new URL(link).hash.match(/room=([a-z0-9]+)/)![1];
  // Ohne `at` und `seenAt`: die erneuert der laufende erste Tab jede Sekunde
  const saved = () => guest.evaluate((k) => {
    const raw = localStorage.getItem(k);
    if (!raw) return null;
    const { at: _at, seenAt: _seenAt, ...rest } = JSON.parse(raw);
    return JSON.stringify(rest);
  }, `s27:match:${code}:g`);
  const before = await saved();
  assert.ok(before, 'Gast-Stand ist gespeichert');
  const blocked = (page: Page) => page.getByRole('alert').filter({ hasText: 'in einem anderen Tab offen' }).waitFor();

  at('Link ein zweites Mal geöffnet');
  const second = watch(await ctx.newPage(), 'tab-second');
  await second.goto(link);
  await blocked(second);
  assert.equal(await second.locator('.board').count(), 0, 'der zweite Tab spielt nicht mit');
  assert.equal(await saved(), before, 'gespeicherter Stand bleibt unberührt');
  await move(guest, 'e7', 'e5');
  await has(host, 'e5');
  ok('Zweiter Tab: Hinweis, Partie im ersten Tab läuft weiter');

  at('Tab dupliziert'); // window.open kopiert wie „Tab duplizieren“ den sessionStorage
  const [copy] = await Promise.all([ctx.waitForEvent('page'), host.evaluate(() => void window.open(location.href))]);
  watch(copy, 'tab-copy');
  await blocked(copy);
  await copy.close();
  ok('Duplizierter Tab des Gastgebers: Hinweis');

  at('Neuladen ohne zweiten Tab');
  await second.getByRole('button', { name: 'Verlassen' }).click();
  await guest.reload();
  await has(guest, 'e5');
  await move(host, 'g1', 'f3');
  await has(guest, 'f3');
  ok('Neuladen gilt nicht als zweiter Tab');

  at('erster Tab zu');
  await second.goto(link);
  await blocked(second);
  const board = await boardText(guest);
  await guest.close();
  await has(second, 'f3');
  assert.equal(await boardText(second), board);
  await move(second, 'b8', 'c6');
  await has(host, 'c6');
  await move(host, 'b1', 'c3');
  await has(second, 'c3');
  ok('Nach dem Schließen des ersten Tabs geht die Partie im zweiten weiter');
  await ctx.close();
});
