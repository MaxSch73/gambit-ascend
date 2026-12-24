import assert from 'node:assert/strict';
import { base, browser, known, ok, section, settled, shot, watch } from '../smoke-lib.ts';

// Aufstieg: Neue spielen die drei Runden durch (Ziehen, Tippen, Tastatur); „Erste Partie“ ist von Anfang an ohne Scrollen da. Wiederkehrende finden ihn über die Startseite.
await section('Aufstieg: drei Runden, am Ende die erste Partie', async () => {
  for (const [width, height] of [[1280, 800], [390, 844], [360, 640]] as const) {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width, height } });
    const page = watch(await ctx.newPage(), 'aufstieg-' + width);
    await page.goto(base);
    const card = page.locator('.ascent .card'), goal = page.locator('.ascent .goal');
    await card.waitFor();
    await settled(page);
    const first = page.getByRole('button', { name: 'Erste Partie' });
    const box = (await first.boundingBox())!;
    const bottom = await page.evaluate(() => { const tabs = document.querySelector('nav.tabs')?.getBoundingClientRect(); return tabs?.height ? tabs.top : innerHeight; });
    assert.ok(box.y + box.height <= bottom, '„Erste Partie“ liegt unter der Falz');
    await shot(page, 'aufstieg-' + width);

    // Runde 1: Karte aufs Brett ziehen
    const from = (await card.boundingBox())!, scene = (await page.locator('.ascent').boundingBox())!;
    await page.mouse.move(from.x + 60, from.y + 40);
    await page.mouse.down();
    await page.mouse.move(scene.x + scene.width * (width > 720 ? .7 : .5), scene.y + (width > 720 ? 380 : 170), { steps: 6 });
    await page.mouse.up();
    await goal.first().waitFor();
    assert.deepEqual(await goal.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))), ['König e1–g3']);
    await goal.click();
    await page.getByRole('button', { name: 'Ein Stockwerk höher' }).click();
    assert.equal(await page.locator('.loud h2').textContent(), 'Entwischt.', 'Beim Schließen steht schon der Text der nächsten Runde da');
    await page.waitForFunction(() => document.querySelector('.ascent [aria-live]')?.textContent?.startsWith('Dein Turm hängt.'));

    // Runde 2 und 3 mit der Tastatur: Der Fokus wandert von selbst zum nächsten Schritt
    for (const [name, target, next] of [['Bollwerk', 'Turm a1–a8', 'Ein Stockwerk höher'], ['Rammbock', 'Turm e1–e8', 'Erste Partie']] as const) {
      const focused = (text: string) => page.waitForFunction((t) => { const e = document.activeElement; return e?.tagName === 'BUTTON' && (e.getAttribute('aria-label') ?? e.textContent ?? '').includes(t); }, text);
      await focused(name);
      await page.keyboard.press('Enter');
      await focused(target);
      await page.keyboard.press('Enter');
      await focused(next);
      if (name === 'Bollwerk') await page.keyboard.press('Enter');
    }
    assert.equal(await first.count(), 1, '„Erste Partie“ steht doppelt da');
    await shot(page, 'aufstieg-ende-' + width);
    await page.keyboard.press('Enter');
    await page.locator('.board').first().waitFor();
    await ctx.close();
  }
  for (const height of [640, 844]) { // auch auf Englisch über der Tab-Leiste
    const ctx = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', viewport: { width: height === 640 ? 360 : 390, height } });
    const page = watch(await ctx.newPage(), 'aufstieg-en');
    await page.goto(base);
    const box = (await page.getByRole('button', { name: 'First game' }).boundingBox())!, tabs = (await page.locator('nav.tabs').boundingBox())!;
    assert.ok(box.y + box.height <= tabs.y, '„First game“ liegt unter der Falz');
    await ctx.close();
  }
  ok('Aufstieg: Ziehen, Tippen und Tastatur führen bis in die erste Partie');

  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), 'aufstieg-link');
  await page.goto(base);
  await page.getByRole('link', { name: /^Aufstieg/ }).click();
  await page.locator('.ascent .card').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Erste Partie' }).count(), 0, 'Wiederkehrende sehen „Erste Partie“');
  await page.getByRole('button', { name: 'Zur Startseite' }).click();
  await page.getByRole('button', { name: 'Partie starten', exact: true }).waitFor();
  await ctx.close();
  ok('Aufstieg: Wiederkehrende kommen hin und zurück');
});
