import assert from 'node:assert/strict';
import { base, at, ok, section, known, watch } from '../smoke-lib.ts';

// Desktop-Kopfzeile: wenige Elemente, Einstellungen mit Kacheln (Pfeiltasten), Regeln-Drawer unter der Kopfzeile
await section('Desktop-Kopfzeile', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  const page = watch(await ctx.newPage(), 'header');
  await page.goto(base);
  const head = page.locator('header.top');
  await head.getByRole('button', { name: 'Einstellungen' }).waitFor();
  const n = await head.locator('button, a').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).length);
  assert.ok(n - 1 <= 7, `Kopfzeile hat ${n - 1} Elemente neben dem Logo`); // das Logo zählt nicht mit
  assert.equal(await head.getByRole('button', { name: 'Regeln' }).count(), 0, 'Regeln gehören nur in Partie und Kartenwahl');
  await head.getByRole('button', { name: 'Einstellungen' }).click();
  assert.equal(await page.getByRole('link', { name: 'Alle Einstellungen' }).count(), 1);
  assert.equal(await page.getByRole('link', { name: 'Feedback geben' }).count(), 1);
  const board = page.getByRole('radiogroup', { name: 'Brett' });
  const radios = board.getByRole('radio');
  const on = () => radios.evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-checked') === 'true'));
  const first = await on();
  await radios.nth(first).focus();
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await on(), first, 'Pfeiltaste wählt keine andere Brett-Kachel');
  assert.equal(await board.isVisible(), true, 'Menü schließt nach der Wahl');
  await page.keyboard.press('Escape');
  at('Regeln-Drawer');
  await page.goto(base + '#learn');
  await page.getByRole('button', { name: /^Regeln/ }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Regeln' });
  await sheet.waitFor();
  const [hb, sb] = [await head.boundingBox(), await sheet.boundingBox()];
  assert.ok(hb && sb && sb.y >= hb.y + hb.height - 1, 'Drawer überdeckt die Kopfzeile');
  assert.equal(await head.evaluate((el) => (el as HTMLElement).inert), true, 'Kopfzeile nicht inert');
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'detached' });
  assert.equal(await head.evaluate((el) => (el as HTMLElement).inert), false, 'Kopfzeile bleibt inert');
  ok('Kopfzeile: wenige Elemente, Kacheln per Pfeiltasten, Regeln-Drawer unter der Kopfzeile');
  await ctx.close();
});
