import assert from 'node:assert/strict';
import { base, at, ok, section, known, watch, square, move } from '../smoke-lib.ts';

// Blinde Spieler: Zustände stehen am Feld, im Brett liegt nichts Loses, die Kartenliste ist eine Liste mit erreichbaren Knöpfen.
// Geprüft über den Accessibility-Baum (Rollen und Namen).
await section('Zustände und Kartenliste für Screenreader', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), 'screenreader');
  await page.goto(base + '#local');
  await page.locator('.page-actions .btn-primary').click(); // Spiegelpartie mit den durch PIN_PAGE festen Karten
  await square(page, 'e2').waitFor();
  const field = (name: RegExp) => page.getByRole('group', { name: 'Schachbrett' }).getByRole('button', { name });
  /** Im Brett stehen nur benannte Felder: keine Zahl und kein Text für sich. */
  const noLooseText = async () => {
    const tree = await page.locator('.board').ariaSnapshot();
    const loose = tree.split('\n').filter((l) => !/^\s*- (group|button) "/.test(l));
    assert.deepEqual(loose, [], 'loser Inhalt im Brett:\n' + tree);
  };

  at('Ladung, Held, Champion am Feld');
  await field(/Ladung 0 von \d/).first().waitFor();
  await field(/^h1, weißer Turm, .*Held verfügbar/).waitFor();
  await field(/Champion bereit in \d+ Zügen/).first().waitFor();
  await noLooseText();
  ok('Screenreader: Ladung, Held und Champion stehen am Feld');

  at('Kartenliste');
  const list = page.getByRole('list', { name: /^Karten: / }).first();
  await list.waitFor();
  assert.equal(await list.getByRole('listitem').filter({ has: page.locator('.top') }).count(), 3);
  assert.equal(await page.getByRole('option').count() + await page.getByRole('listbox').count(), 0, 'Kartenliste ist noch eine Auswahlliste');
  const buttons = list.getByRole('listitem').getByRole('button', { disabled: false });
  const n = await buttons.count();
  assert.ok(n > 0, 'kein Knopf in der Kartenliste');
  for (let i = 0; i < n; i++) {
    const button = buttons.nth(i);
    for (let t = 0; t < 40 && !(await button.evaluate((el) => el === document.activeElement)); t++) await page.keyboard.press('Tab');
    assert.ok(await button.evaluate((el) => el === document.activeElement), `Knopf ${i + 1} der Kartenliste per Tab nicht erreichbar`);
  }
  ok('Screenreader: Kartenliste ist eine Liste, ihre Knöpfe sind einzeln erreichbar');

  // Bollwerk (festgelegte Karte) auf den Turm h1: Schild. Versteinerung, Entwicklung und Kaiserin prüft tests/ui.test.ts
  at('Schild');
  const use = page.getByRole('button', { name: /Bollwerk einsetzen/ });
  await use.click();
  await square(page, 'h1').click();
  await use.click();
  await field(/^h1, .*Schild noch \d+ gegnerische/).waitFor();
  await noLooseText();
  ok('Screenreader: Schild steht am Feld');

  at('Schach');
  await move(page, 'f7', 'f5');
  await move(page, 'e2', 'e4');
  await move(page, 'g7', 'g6');
  await move(page, 'd1', 'h5');
  await move(page, 'b8', 'c6');
  await move(page, 'h5', 'g6');
  await field(/^e8, schwarzer König, .*im Schach/).waitFor();
  ok('Screenreader: Schach steht am Königsfeld');
  await ctx.close();
});
