import assert from 'node:assert/strict';
import { base, newContext, at, ok, section, watch, headingFocused } from '../smoke-lib.ts';

// Kopfmenü: genau Spielen, Lernen, Rangliste; Lernen führt zu allen fünf Übungen, alte Rätsel-Routen bleiben gültig
await section('Kopfmenü und Tab-Leiste', async () => {
  const ctx = await newContext({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  const page = watch(await ctx.newPage(), 'nav');
  await page.goto(base);
  const nav = page.locator('header.top nav.grps');
  await nav.getByRole('button', { name: 'Spielen' }).waitFor();
  const items = await nav.locator(':scope > .lk, :scope > .nm > .nm-btn').allInnerTexts();
  assert.deepEqual(items.map((x) => x.trim()).slice(0, 2), ['Spielen', 'Lernen'], 'Kopfmenü: Spielen, Lernen, dann (mit Konto-Dienst) Rangliste');
  assert.equal(await nav.getByText('Rätsel', { exact: true }).count(), 0, 'eigenes Rätsel-Menü ist noch da');
  const learn = nav.getByRole('button', { name: 'Lernen' });
  const targets: [string, RegExp, string][] = [
    ['Grundkurs', /#puzzles\/basics/, 'Grundkurs – Gambit Ascend'], ['Kartenkurs', /#puzzles\/tutorial/, 'Kartenkurs – Gambit Ascend'],
    ['Kampagne', /#campaign/, 'Kampagne – Gambit Ascend'], ['Tagesrätsel', /#puzzles\/daily/, 'Tagesrätsel – Gambit Ascend'], ['Puzzle Rush', /#puzzles\/rush/, 'Puzzle Rush – Gambit Ascend'],
  ];
  await learn.focus();
  await page.keyboard.press('ArrowDown'); // Pfeiltaste öffnet das Menü und fokussiert den ersten Eintrag
  assert.equal(await page.locator('.menu a').count(), 5, 'Lernen-Menü hat nicht genau fünf Einträge');
  for (const [name, url, title] of targets) {
    at('Lernen-Menü: ' + name);
    if ((await page.locator('.menu a').count()) === 0) await learn.click();
    await page.locator('.menu a', { hasText: name }).first().click();
    await page.waitForURL(url);
    await page.waitForFunction((tt) => document.title === tt, title);
    assert.equal(await learn.evaluate((el) => el.closest('.nm')?.classList.contains('cur')), true, name + ': Lernen nicht markiert');
    await headingFocused(page);
    await learn.click();
    await page.locator('.menu a').first().waitFor();
    assert.equal(await page.locator('.menu a[aria-current="page"]').count(), 1, name + ': aria-current am aktiven Punkt');
    await page.keyboard.press('Escape');
  }
  // Alte Rätsel-Liste bleibt per Adresse erreichbar
  await page.goto(base + '#puzzles');
  await page.waitForFunction(() => document.title === 'Rätsel – Gambit Ascend');
  ok('Kopfmenü: Spielen, Lernen mit fünf Einträgen, alte Routen gültig');
  at('Tab-Leiste');
  // Handy: Tab-Leiste Spielen, Lernen, Mehr; Lernen öffnet dieselben fünf Einträge
  await page.setViewportSize({ width: 390, height: 844 });
  const tabs = page.locator('nav.tabs');
  assert.deepEqual((await tabs.locator(':scope > a, :scope > .nm > .nm-btn').allInnerTexts()).map((x) => x.trim()), ['Spielen', 'Lernen', 'Mehr']);
  await headingFocused(page);
  await tabs.getByRole('button', { name: 'Lernen' }).click();
  await page.locator('.tabs .menu a').first().waitFor();
  assert.equal(await page.locator('.tabs .menu a').count(), 5, 'Tab-Leiste: Lernen-Menü');
  ok('Tab-Leiste: Spielen, Lernen, Mehr');
  await ctx.close();
});
