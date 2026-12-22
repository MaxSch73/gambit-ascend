import assert from 'node:assert/strict';
import { base, pinnedWorkers, at, ok, section, known, watch, square, boardText } from '../smoke-lib.ts';

// Bot-Partie: e2-e4, danach muss der Bot antworten (Brett ändert sich ein zweites Mal)
await section('Bot-Partie, Gesicherte Partie, Layout, Partie-Sheet', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), 'bot');
  await page.goto(base);
  const resume = page.getByRole('button', { name: /^Partie fortsetzen/ });
  assert.equal(await resume.count(), 0, 'Partie fortsetzen ohne Gesicherte Partie');
  await page.getByRole('button', { name: 'Partie starten' }).click(); // Startseite: Bot vorgewählt, Karten Standardauswahl, zwei Klicks genügen
  await square(page, 'e2').waitFor();
  const before = await boardText(page);
  await square(page, 'e2').click();
  assert.equal(await square(page, 'e2').getAttribute('aria-pressed'), 'true', 'Auswahl wird nicht gemeldet');
  assert.match((await square(page, 'e4').getAttribute('aria-label')) ?? '', /Zug möglich/, 'Zielfeld wird nicht gemeldet');
  await square(page, 'e4').click();
  await page.waitForFunction(() => /^e4, (?!Zug möglich)/.test(document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label') ?? ''));
  const afterMine = await boardText(page);
  assert.notEqual(afterMine, before, 'eigener Zug kam nicht aufs Brett');
  await page.waitForFunction((prev) => [...document.querySelectorAll('.board [aria-label]')].map((e) => e.getAttribute('aria-label')).join('|') !== prev, afterMine);
  assert.ok(pinnedWorkers > 0, 'Bot-Worker nicht abgefangen, Bot-Züge wären zufällig');
  ok('Bot-Partie: Zug und Antwort, Auswahl und Zielfeld werden gemeldet');

  // Gesicherte Partie: neu laden, kein Sprung in die Partie, „Partie fortsetzen“ bringt dasselbe Brett zurück
  at('Gesicherte Partie');
  const afterBot = await boardText(page);
  await page.reload();
  await resume.click();
  await square(page, 'e2').waitFor();
  assert.equal(await boardText(page), afterBot, 'Brett nach Fortsetzen verändert');
  ok('Gesicherte Partie: neu laden und fortsetzen');

  // Desktop: drei Spalten (Karten, Brett, Zugliste), Brett samt Leisten ohne vertikales Scrollen
  at('Desktop-Layout');
  const vp = page.viewportSize();
  for (const [w, h] of [[1440, 900], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width: w, height: h });
    const x = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
    const [cards, board, moves, abil] = [await x('.a-cards'), await x('.board'), await x('.a-moves'), await x('.a-abil')];
    assert.ok(cards.x + cards.width <= board.x && board.x + board.width <= moves.x, `${w}×${h}: keine drei Spalten`);
    assert.ok(abil.y + abil.height <= h, `${w}×${h}: Brett samt Leisten passt nicht in die Fensterhöhe`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), `${w}×${h}: Seite scrollt vertikal`);
  }
  // Kartenleiste: Info-Knopf an der Evolution klappt die Erklärung zu Ladung/entwickelt per Tastatur auf, die Karte verweist per aria-describedby darauf
  {
    const card = page.locator('.rail .card.evo').first();
    const whyId = await card.getAttribute('aria-describedby');
    assert.ok(whyId, 'Evolution in der Kartenleiste ohne aria-describedby');
    const why = page.locator('#' + whyId);
    assert.ok(await why.isHidden(), 'Erklärung in der Kartenleiste schon vor dem Aufklappen sichtbar');
    await card.getByRole('button', { name: 'Ladung und „entwickelt“ erklären' }).focus();
    await page.keyboard.press('Space');
    await why.waitFor({ state: 'visible' });
    assert.match((await why.textContent()) ?? '', /Ladung ist der Fortschritt/, 'Kartenleiste erklärt die Ladung nicht');
  }
  await page.setViewportSize(vp!);
  ok('Desktop-Layout: drei Spalten ohne Scrollen bei 1440×900, 1920×1080, 2560×1440');

  // Partie-Knöpfe: kein „Menü“, Fähigkeiten-Leiste direkt unter Brett und eigener Leiste, Aufgeben und Verlassen nur im Sheet mit Bestätigung
  at('Partie-Sheet');
  assert.equal(await page.getByRole('button', { name: 'Menü', exact: true }).count(), 0, 'Knopf „Menü“ verlässt die Partie');
  assert.equal(await page.getByRole('button', { name: 'Aufgeben' }).count(), 0, 'Aufgeben liegt noch außerhalb des Sheets');
  {
    const bar = page.getByRole('group', { name: /^Deine Fähigkeiten/ });
    const [barBox, meBox, boardBox] = [await bar.boundingBox(), await page.locator('.a-me').boundingBox(), await page.locator('.board').boundingBox()];
    assert.ok(barBox && meBox && boardBox, 'Fähigkeiten-Leiste fehlt');
    assert.ok(barBox.y >= meBox.y + meBox.height - 1 && barBox.y - (meBox.y + meBox.height) < 24, 'Fähigkeiten-Leiste nicht direkt unter der eigenen Spielerleiste');
    assert.ok(Math.abs(barBox.x - boardBox.x) < 2 && Math.abs(barBox.width - boardBox.width) < 2, 'Fähigkeiten-Leiste nicht so breit wie das Brett');
  }
  const more = page.getByRole('button', { name: '⋯ Partie' });
  await more.click();
  const sheet = page.getByRole('dialog', { name: 'Partie' });
  await sheet.getByRole('button', { name: 'Aufgeben' }).click();
  await sheet.getByRole('button', { name: 'Wirklich aufgeben?' }).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await sheet.count(), 0, 'Escape schließt das Sheet nicht');
  assert.ok(await more.evaluate((el) => el === document.activeElement), 'Fokus kehrt nicht zum Knopf zurück');
  await more.click();
  await sheet.getByText('Die Partie bleibt gesichert.').waitFor();
  await sheet.getByRole('button', { name: 'Partie verlassen' }).click();
  assert.equal(await square(page, 'e2').count(), 1, 'Verlassen ohne Bestätigung');
  await sheet.getByRole('button', { name: 'Wirklich verlassen?' }).click();
  await page.getByRole('button', { name: /^Partie fortsetzen/ }).waitFor();
  ok('Partie-Sheet: Aufgeben und Verlassen mit Bestätigung, Escape, Fokus');
  await ctx.close();
});
