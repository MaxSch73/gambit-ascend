import assert from 'node:assert/strict';
import { base, at, ok, section, known, watch, square } from '../smoke-lib.ts';

// Ganze Partie nur mit der Tastatur: Pfeile bewegen auf dem Brett nur den Fokus, außerhalb blättern sie im Zugverlauf
await section('Partie per Tastatur', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), 'keyboard');
  await page.goto(base + '#local');
  await page.locator('.page-actions .btn-primary').click(); // Spiegelpartie mit den gewürfelten, durch PIN_PAGE festen Karten
  await square(page, 'e2').waitFor();
  const history = page.locator('.hist-bar');
  const onBoard = () => page.evaluate(() => !!document.activeElement?.matches('.board .sq'));
  const tabToBoard = async (key: 'Tab' | 'Shift+Tab') => {
    for (let i = 0; i < 30 && !(await onBoard()); i++) await page.keyboard.press(key);
    assert.ok(await onBoard(), 'Brett per Tab nicht erreichbar');
  };
  // Vom fokussierten Feld mit den Pfeiltasten zum Zielfeld (Weiß unten)
  const goTo = async (to: string) => {
    const from = await page.evaluate(() => document.activeElement!.getAttribute('aria-label')!.slice(0, 2));
    const dx = to.charCodeAt(0) - from.charCodeAt(0), dy = Number(to[1]) - Number(from[1]);
    for (let i = 0; i < Math.abs(dy); i++) await page.keyboard.press(dy > 0 ? 'ArrowUp' : 'ArrowDown');
    for (let i = 0; i < Math.abs(dx); i++) await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    assert.equal(await history.count(), 0, `Pfeiltasten auf dem Weg nach ${to} blättern im Zugverlauf`);
    assert.match((await page.evaluate(() => document.activeElement!.getAttribute('aria-label'))) ?? '', new RegExp('^' + to), `Fokus nicht auf ${to}`);
  };
  const play = async (from: string, to: string) => {
    await goTo(from);
    await page.keyboard.press('Enter');
    await goTo(to);
    await page.keyboard.press('Enter');
    await page.waitForFunction((sq) => /^.., (?!Zug möglich)/.test(document.querySelector(`.board [aria-label^="${sq}"]`)?.getAttribute('aria-label') ?? ''), to);
  };

  await tabToBoard('Tab');
  await play('e2', 'e4');
  await play('e7', 'e5');
  await play('f1', 'c4');
  await play('b8', 'c6');
  ok('Tastatur: vier Züge, der Zugverlauf bleibt stehen');

  // Karteneinsatz: Bollwerk (die festgelegten Karten) auf den Turm h1, „Einsetzen“ und Figurenwahl nur per Tastatur
  at('Karteneinsatz per Tastatur');
  const use = page.getByRole('button', { name: /Bollwerk einsetzen/ });
  const tabToUse = async () => {
    for (let i = 0; i < 30 && !(await use.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
  };
  await tabToUse(); // mehrere Türme: erst werden sie markiert
  await tabToBoard('Shift+Tab');
  await goTo('h1');
  await page.keyboard.press('Enter');
  await tabToUse(); // ohne Ziel: der zweite Druck spielt die Fähigkeit
  await page.locator('.a-moves').getByText(/Bollwerk/).first().waitFor();
  await tabToBoard('Shift+Tab');
  await play('g8', 'f6');
  await play('g1', 'f3');
  assert.equal(await history.count(), 0, 'Zugverlauf steht nicht mehr am Ende');
  ok('Tastatur: Karteneinsatz und weitere Züge');

  // Außerhalb des Bretts blättern die Pfeile weiter durch den Verlauf
  at('Verlauf außerhalb des Bretts');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press('ArrowLeft');
  await history.waitFor();
  await page.keyboard.press('ArrowRight');
  await history.waitFor({ state: 'detached' });
  ok('Tastatur: außerhalb des Bretts blättern die Pfeile im Verlauf');
  await ctx.close();
});
