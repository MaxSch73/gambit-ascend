import assert from 'node:assert/strict';
import { base, at, ok, section, known, watch, square, move } from '../smoke-lib.ts';

// Kleine Handys: Die Seite bleibt bei jedem Zug stehen, nur die Zugliste scrollt mit, auch beim Zurückblättern
await section('Zugliste am Handy', async () => {
  const files = [...'abcdefgh'];
  const plies = [...files.map((f) => [f, 2, 3]), ['a', 3, 4], ['b', 3, 4]] // zehn Züge: je ein Bauernschritt pro Seite
    .flatMap(([f, from, to]) => [[`${f}${from}`, `${f}${to}`], [`${f}${9 - Number(from)}`, `${f}${9 - Number(to)}`]]);
  for (const [width, height] of [[360, 640], [375, 667], [390, 664]]) {
    const size = `${width}×${height}`;
    at(size);
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width, height }, hasTouch: true, isMobile: true });
    const page = watch(await ctx.newPage(), 'movelist-' + size);
    await page.goto(base + '#local');
    await page.getByRole('radio', { name: /^Spiegelpartie/ }).click();
    await page.getByRole('button', { name: 'Partie starten' }).click();
    await square(page, 'a2').waitFor();
    const currentVisible = () => page.waitForFunction(() => {
      const cur = document.querySelector('.moves .mv.cur')?.getBoundingClientRect();
      const list = document.querySelector('.moves')!.getBoundingClientRect();
      return !!cur && cur.left >= list.left - 1 && cur.right <= list.right + 1 && cur.top >= list.top - 1 && cur.bottom <= list.bottom + 1;
    });
    for (const [i, [from, to]] of plies.entries()) {
      at(`${size}, Halbzug ${i + 1}`);
      await move(page, from, to);
      await page.locator('.moves button.mv').nth(i).waitFor({ state: 'attached' });
      await currentVisible();
      assert.equal(await page.evaluate(() => window.scrollY), 0, `${size}: Seite nach Halbzug ${i + 1} gescrollt`);
    }
    assert.ok(await page.locator('.moves').evaluate((el) => el.scrollWidth > el.clientWidth), `${size}: Zugliste läuft gar nicht über`);
    at(size + ', zurückblättern');
    const prev = page.locator('.movelist .nb:not(.desk)').first();
    for (let i = 1; i < plies.length; i++) await prev.click();
    await currentVisible();
    await ctx.close();
  }
  ok('Zugliste am Handy: Seite bleibt stehen, aktueller Zug bleibt sichtbar');
});
