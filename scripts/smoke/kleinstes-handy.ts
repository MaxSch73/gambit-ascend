import assert from 'node:assert/strict';
import { base, at, ok, section, known, watch, square, settled, shot } from '../smoke-lib.ts';

// Kleinstes Handy 360x640: Startknopf ohne Scrollen sichtbar, kein horizontaler Überlauf, keine „Elo“-Beschriftung bei Bots
await section('Kleinstes Handy', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const page = watch(await ctx.newPage(), 'small-home');
  await page.goto(base);
  const start = page.getByRole('button', { name: 'Partie starten' });
  await start.waitFor();
  await settled(page);
  await shot(page, 'startseite-360x640');
  const box = await start.boundingBox();
  assert.ok(box && box.y >= 0 && box.y + box.height <= 640, 'Startknopf bei 360x640 nicht sichtbar');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, 'horizontaler Überlauf bei 360x640');
  assert.equal(await page.getByRole('radio', { name: /Elo/ }).count(), 0, 'Bot-Kachel nennt noch „Elo“');
  ok('Kleinstes Handy: Start sichtbar, kein Überlauf');

  at('Partie bei 360 px');
  // Partie bei 360 px: Brett randlos, Fähigkeiten-Leiste flach und sichtbar, Gegnerkarten als Icon-Zeile, kein Überlauf
  await start.click();
  await square(page, 'e2').waitFor();
  await shot(page, 'partie-360x640');
  assert.ok(((await page.locator('.board').boundingBox())?.width ?? 0) >= 355, 'Brett bei 360 px nicht in voller Breite');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, 'horizontaler Überlauf in der Partie bei 360 px');
  const tiles = await page.locator('.a-abil .tile').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  assert.ok(tiles.length === 3 && tiles.every((r) => r.height <= 56 && r.bottom <= 640), 'Fähigkeiten-Leiste bei 360x640 nicht flach im ersten Bildschirm: ' + JSON.stringify(tiles));
  // Erklärung zu Ladung/entwickelt: Evolution-Kachel per Tastatur (Fokus + Enter) und per Tippen aufklappbar, Screenreader liest sie per aria-describedby
  const evo = page.locator('.a-abil .tile.evo');
  const whyId = await evo.getAttribute('aria-describedby');
  assert.ok(whyId, 'Evolution-Kachel ohne aria-describedby');
  const why = page.locator('#' + whyId);
  assert.match((await why.textContent()) ?? '', /Ladung ist der Fortschritt/, 'Evolution-Kachel ohne beschriebene Ladungsregel');
  assert.ok(await why.isHidden(), 'Erklärung schon vor dem Aufklappen sichtbar');
  await evo.focus();
  await page.keyboard.press('Enter');
  await why.waitFor({ state: 'visible' });
  assert.equal(await evo.getAttribute('aria-expanded'), 'true');
  await evo.tap();
  await why.waitFor({ state: 'hidden' });
  await page.locator('.a-opp .icons').click();
  await page.getByRole('dialog').waitFor();
  ok('Partie bei 360 px: Brett randlos, Fähigkeiten-Leiste sichtbar, Gegnerkarten als Icon-Zeile');
  await ctx.close();
});
