import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { base, at, ok, section, known, watch, settled, headingFocused } from '../smoke-lib.ts';

// Startseite in einer Spalte, „Zurück“ bei Regeln und Freier Wahl, selten genutzte Lobby-Optionen eingeklappt
const left = async (l: Locator) => Math.round((await l.boundingBox())!.x);

await section('Startseite, Lobby und Zurück-Taste', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 768, height: 900 } });
  const page = watch(await ctx.newPage(), 'start');
  await page.goto(base + '#bot');
  await page.goto(base);
  // Begonnene Partie und letzter Gegner: Weiterspielen samt zweitem Block
  await page.locator('#start-bot').click();
  await page.locator('.board [aria-label^="e2"]').click();
  await page.locator('.board [aria-label^="e4"]').click();
  await page.goto(base);
  await page.reload();
  const tile = page.locator('.home > .opt .mini').first();
  await tile.waitFor();
  await settled(page);
  for (const [width, height] of [[390, 844], [768, 900], [844, 390]]) {
    at('Spalte bei ' + width);
    await page.setViewportSize({ width, height });
    const want = await left(page.locator('.home .start .loadout'));
    for (const sel of ['.home > .opt .mini', '.home .after .rowc', '.home .start .alt']) assert.equal(await left(page.locator(sel).first()), want, width + ' px: ' + sel + ' nicht in der Spalte');
  }
  at('Spalten breit');
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await left(tile), await left(page.locator('.home .start')), '1280 px: Gesicherte Partie nicht bündig');
  await page.getByRole('heading', { name: 'Außerdem heute' }).waitFor();
  const gap = (await page.getByRole('heading', { name: 'Gegner wählen' }).boundingBox())!.y - (await tile.boundingBox())!.y - (await tile.boundingBox())!.height;
  assert.ok(gap >= 16, 'Kachel stößt an die Überschrift: ' + gap);
  ok('Startseite: Blöcke in einer Spalte, Titel passend');

  at('Zurück schließt die Regeln');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '#bot');
  const tabs = page.locator('nav.tabs');
  const rules = page.getByRole('dialog');
  const openRules = async () => {
    await headingFocused(page);
    await tabs.getByRole('button', { name: 'Mehr' }).click();
    await tabs.getByRole('button', { name: 'Regeln' }).click();
    await rules.waitFor();
  };
  await openRules();
  await page.goBack();
  await rules.waitFor({ state: 'detached' });
  assert.equal(new URL(page.url()).hash, '#bot', 'Zurück hat die Seite gewechselt');
  // Per Escape geschlossen bleibt kein zusätzlicher Verlaufseintrag übrig: das nächste „Zurück“ verlässt die Seite
  await openRules();
  await page.keyboard.press('Escape');
  await rules.waitFor({ state: 'detached' });
  await page.waitForFunction(() => !history.state);
  await page.goBack();
  await page.waitForURL((u) => u.hash !== '#bot');
  ok('Zurück schließt die Regeln, die Adresse bleibt');

  // Neuladen bei offenen Regeln: deren Verlaufseintrag darf nicht als zweiter, wirkungsloser übrig bleiben
  at('Neuladen bei offenen Regeln, Menüseite');
  await page.goto(base + '#learn');
  await openRules();
  await page.reload();
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForFunction(() => !history.state);
  await page.goBack();
  await page.waitForURL((u) => u.hash !== '#learn');
  at('Neuladen bei offenen Regeln, Startseite');
  // Eigener Tab: nur so ist der Verlauf davor bekannt
  const tab = watch(await ctx.newPage(), 'start-neu');
  await tab.setViewportSize({ width: 390, height: 844 });
  await tab.goto(base + '#bot');
  await tab.goto(base);
  await tab.locator('nav.tabs').getByRole('button', { name: 'Mehr' }).click();
  await tab.locator('nav.tabs').getByRole('button', { name: 'Regeln' }).click();
  await tab.getByRole('dialog').waitFor();
  await tab.reload();
  await tab.getByRole('heading', { level: 1 }).waitFor();
  await tab.waitForFunction(() => !history.state);
  await tab.goBack();
  await tab.waitForURL(/#bot$/);
  await tab.goForward();
  await tab.waitForURL((u) => !u.hash);
  assert.equal(await tab.getByRole('dialog').count(), 0, '„Vorwärts“ öffnet die Regeln wieder');
  await tab.close();
  ok('Neuladen bei offenen Regeln: „Zurück“ und „Vorwärts“ wirken sofort');

  at('Zurück in der Freien Wahl');
  await page.goto(base + '#local');
  await page.getByRole('radio', { name: /^Freie Wahl/ }).click();
  await page.locator('.page-actions .btn-primary').click();
  const h1 = (name: string) => page.getByRole('heading', { level: 1, name }).waitFor();
  await h1('Weiß wählt seine Karten');
  await page.getByRole('button', { name: 'Weiter zu Schwarz' }).click();
  await h1('Weiß hat gewählt');
  await page.getByRole('button', { name: 'Schwarz wählt', exact: true }).click();
  await h1('Schwarz wählt seine Karten');
  await page.goBack();
  await h1('Weiß hat gewählt');
  await page.goBack();
  await h1('Weiß wählt seine Karten');
  await page.goBack();
  await page.waitForURL(/#local$/);
  await page.getByRole('radio', { name: /^Freie Wahl/ }).waitFor();
  ok('Zurück in der Freien Wahl geht Schritt für Schritt');

  at('Lobby');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '?net=local#online');
  await page.getByRole('button', { name: 'Raum erstellen' }).click();
  await page.waitForURL(/#room=/);
  const more = page.getByRole('button', { name: 'Weitere Optionen' });
  await more.waitFor();
  assert.equal(await page.getByText('Link kopieren', { exact: true }).count(), 1, '„Link kopieren“ steht nicht genau einmal da');
  const times = page.getByRole('radiogroup', { name: 'Bedenkzeit' }).getByRole('radio');
  const color = page.getByRole('radiogroup', { name: 'Deine Farbe' });
  const pos = page.getByRole('radiogroup', { name: 'Startstellung' });
  const spectator = page.getByRole('textbox', { name: 'Link zum Zuschauen' });
  assert.equal(await times.count(), 4);
  for (const l of [color, pos, spectator]) assert.equal(await l.count(), 0);
  assert.equal(await more.getAttribute('aria-expanded'), 'false');
  await more.click();
  assert.equal(await times.count(), 10);
  for (const l of [color, pos, spectator]) await l.waitFor();
  // Eine gewählte seltene Bedenkzeit bleibt auch eingeklappt sichtbar
  await times.filter({ hasText: '30+0' }).click();
  await more.click();
  assert.equal(await times.count(), 5);
  assert.equal(await times.filter({ hasText: '30+0' }).getAttribute('aria-checked'), 'true');
  ok('Lobby: seltene Optionen eingeklappt, „Link kopieren“ einmal');
  await ctx.close();
});
