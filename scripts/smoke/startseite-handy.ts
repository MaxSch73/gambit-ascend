import assert from 'node:assert/strict';
import { base, at, ok, section, known, watch, square, settled, shot } from '../smoke-lib.ts';

// Handy 375x812: Bot, Bedenkzeit und Start ohne Scrollen sichtbar (nicht von Tab-Leiste verdeckt), Bot-Partie startet von dort
await section('Handy-Startseite', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const page = watch(await ctx.newPage(), 'mobile-home');
  await page.goto(base);
  const start = page.getByRole('button', { name: 'Partie starten' });
  await start.waitFor();
  await settled(page);
  await shot(page, 'startseite-375x812');
  // Ausgeliefert wird Englisch (index.html), bei deutscher Oberfläche stellt die App die Seitensprache um
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'de', 'Seitensprache bei deutscher Oberfläche');
  at('Startseite geladen, Sichtbarkeit');
  for (const [what, loc] of [
    ['Bot-Wahl', page.getByRole('radio', { name: /Kasimir/ })],
    ['Bedenkzeit', page.getByRole('radio', { name: '10+0' })],
    ['Start', start],
  ] as const) {
    const box = await loc.boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 812, `${what} nicht im Viewport`);
    const top = await loc.evaluate((el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && el.contains(hit); });
    assert.ok(top, `${what} verdeckt`);
  }
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.equal(await page.getByRole('heading', { name: 'Evolution, Held, Champion' }).count(), 0, 'Kartenfächer gehört nach Lernen');
  at('Partie starten');
  await start.click();
  await square(page, 'e2').waitFor();
  ok('Handy-Startseite: Bot, Zeit, Start ohne Scrollen, Partie startet');
  await ctx.close();
});
