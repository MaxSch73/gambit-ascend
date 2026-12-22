import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { base, at, ok, section, known, watch, square, move } from '../smoke-lib.ts';

await section('Kontrastmodus: Brett', async () => {
  for (const colorScheme of ['dark', 'light'] as const) {
    at(colorScheme);
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', forcedColors: 'active', colorScheme });
    const page = watch(await ctx.newPage(), 'kontrast');
    await page.goto(base + '#local');
    await page.locator('.page-actions .btn-primary').click();
    await move(page, 'd2', 'd4');
    await move(page, 'e7', 'e5');
    await square(page, 'd4').click(); // Auswahl mit Zug- (d5) und Schlagziel (e5)
    await page.mouse.move(0, 0);
    const look = (name: string) => square(page, name).evaluate((el) => {
      const s = getComputedStyle(el), a = getComputedStyle(el, '::after');
      return [s.backgroundColor, s.backgroundImage, s.boxShadow, a.content, a.backgroundColor, a.backgroundImage].join(' / ');
    });
    const [light, dark, sel, to, cap, last] = [await look('a4'), await look('a3'), await look('d4'), await look('d5'), await look('e5'), await look('e7')];
    assert.notEqual(light, dark, `${colorScheme}: helle und dunkle Felder sehen gleich aus`);
    assert.ok(![light, dark].includes(sel), `${colorScheme}: Auswahl ist nicht erkennbar`);
    assert.ok(![light, dark].includes(to), `${colorScheme}: Zugziel ist nicht erkennbar`);
    assert.ok(![light, dark, to].includes(cap), `${colorScheme}: Schlagziel ist nicht erkennbar`);
    assert.ok(![light, dark, sel].includes(last), `${colorScheme}: letzter Zug ist nicht erkennbar`);
    const plain = await look('a1');
    await page.keyboard.press('Tab'); // Tastaturmodus, damit der Fokusring gilt
    await square(page, 'a1').focus();
    assert.notEqual(await look('a1'), plain, `${colorScheme}: Fokus ist nicht erkennbar`);
    await ctx.close();
  }
  ok('Kontrastmodus: Felder, Auswahl, Ziele, letzter Zug und Fokus unterscheidbar, hell und dunkel');
});

// Was den Fokus hat: Feldname auf dem Brett, sonst Rolle bzw. Klasse
const focused = (page: Page) => page.evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return 'body';
  if (el.matches('.board .sq')) return el.getAttribute('aria-label')!.slice(0, 2);
  if (el.getAttribute('role') === 'menuitem') return 'menuitem ' + el.getAttribute('aria-label');
  return el.id || el.className.toString().split(' ').filter((c) => !c.startsWith('svelte-')).join('.') || el.tagName;
});
const focusIs = async (page: Page, want: RegExp, message: string) => {
  const until = Date.now() + 3000;
  while (!want.test(await focused(page)) && Date.now() < until) await page.waitForTimeout(50);
  assert.match(await focused(page), want, message);
};

await section('Fokus: Umwandlung und Ergebnis', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), 'fokus');
  await page.goto(base + '#local');
  await page.locator('.page-actions .btn-primary').click();
  for (const [from, to] of [['b2', 'b4'], ['a7', 'a5'], ['b4', 'a5'], ['h7', 'h6'], ['a5', 'a6'], ['h6', 'h5'], ['a6', 'b7'], ['h5', 'h4']]) await move(page, from, to);
  await square(page, 'b7').press('Enter');
  await square(page, 'a8').press('Enter');
  await focusIs(page, /^menuitem Dame$/, 'Umwandlung nimmt den Fokus nicht');
  await page.keyboard.press('ArrowDown');
  await focusIs(page, /^menuitem (?!Dame)/, 'Pfeil runter wechselt den Eintrag nicht');
  await page.keyboard.press('ArrowUp');
  await focusIs(page, /^menuitem Dame$/, 'Pfeil hoch wechselt nicht zurück');
  await page.keyboard.press('ArrowUp'); // am Ende geht es am anderen weiter
  await focusIs(page, /^menuitem (?!Dame)/, 'Pfeiltasten laufen nicht um');
  await page.keyboard.press('Escape');
  await focusIs(page, /^b7$/, 'Escape gibt den Fokus nicht an den Bauern zurück');
  assert.equal(await page.getByRole('menu').count(), 0, 'Escape schließt die Umwandlung nicht');
  await square(page, 'a8').press('Enter');
  await focusIs(page, /^menuitem Dame$/, 'Umwandlung nimmt den Fokus beim zweiten Mal nicht');
  await page.keyboard.press('Enter');
  await focusIs(page, /^a8$/, 'nach der Wahl liegt der Fokus nicht auf dem Zielfeld');
  ok('Umwandlung: Fokus, Pfeiltasten, Escape, Rückgabe');

  // Ergebnis nach Aufgabe: der Auslöser liegt im geschlossenen Blatt
  at('Ergebnis');
  await page.getByRole('button', { name: '⋯ Partie' }).press('Enter');
  await page.getByRole('button', { name: 'Aufgeben' }).press('Enter');
  await page.getByRole('button', { name: 'Wirklich aufgeben?' }).press('Enter');
  await focusIs(page, /^result-h$/, 'Ergebnis nimmt den Fokus nicht');
  await page.keyboard.press('Escape');
  await focusIs(page, /menu-open|^[a-h][1-8]$/, 'Escape am Ergebnis lässt den Fokus fallen');
  // „Ergebnis“ öffnet erneut und verschwindet dabei: dann zurück aufs Brett
  await page.getByRole('button', { name: 'Ergebnis', exact: true }).press('Enter');
  await focusIs(page, /^result-h$/, 'erneut geöffnetes Ergebnis nimmt den Fokus nicht');
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).press('Enter');
  await focusIs(page, /^[a-h][1-8]$|^btn$/, 'Schließen am Ergebnis lässt den Fokus fallen');
  ok('Ergebnis: nimmt den Fokus und gibt ihn zurück');
  await ctx.close();
});

await section('Fokus: Reaktionen und Übergabe', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const a = watch(await ctx.newPage(), 'fokus-a');
  await a.goto(base + '?net=local#online');
  await a.getByRole('button', { name: 'Raum erstellen' }).click();
  await a.waitForURL(/#room=/);
  const link = await a.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
  const b = watch(await ctx.newPage(), 'fokus-b');
  await b.goto(link);
  await a.getByRole('button', { name: 'Weitere Optionen' }).click();
  await a.getByRole('radio', { name: 'Weiß' }).click();
  await a.getByRole('button', { name: 'Partie starten' }).click(); // wartet, bis der Gast da ist
  await square(a, 'e2').waitFor();

  at('Übergabe');
  await a.getByRole('button', { name: '⋯ Partie' }).press('Enter');
  await a.getByRole('button', { name: 'Auf anderem Gerät fortsetzen' }).press('Enter');
  const handover = a.getByRole('dialog', { name: 'Auf anderem Gerät fortsetzen' });
  await focusIs(a, /^btn-primary$/, 'Übergabe nimmt den Fokus nicht');
  await a.keyboard.press('Escape');
  await handover.waitFor({ state: 'detached' });
  await focusIs(a, /menu-open/, 'Übergabe gibt den Fokus nicht zurück');
  ok('Übergabe: nimmt den Fokus, Escape, Rückgabe');

  at('Reaktionen');
  const trigger = a.getByRole('button', { name: 'Reaktionen', exact: true });
  const pop = a.getByRole('dialog', { name: 'Reaktionen' });
  await trigger.press('Enter');
  await focusIs(a, /^item$/, 'Reaktionen nehmen den Fokus nicht');
  await a.keyboard.press('Escape');
  await pop.waitFor({ state: 'detached' });
  await focusIs(a, /^btn(\.|$)/, 'Escape gibt den Fokus nicht an „Reaktionen“ zurück');
  await a.keyboard.press('Enter');
  await focusIs(a, /^item$/, 'Reaktionen nehmen den Fokus beim zweiten Mal nicht');
  await a.keyboard.press('Enter'); // danach ist der Knopf für die Abklingzeit gesperrt
  await pop.waitFor({ state: 'detached' });
  await focusIs(a, /^btn(\.|$)/, 'nach der Reaktion liegt der Fokus nicht auf „Reaktionen“');
  ok('Reaktionen: Fokus, Escape, Rückgabe auch an den gesperrten Knopf');

  // Escape schließt nur den obersten Dialog
  at('Reaktionen über dem Ergebnis');
  await b.getByRole('button', { name: '⋯ Partie' }).click();
  await b.getByRole('button', { name: 'Aufgeben' }).click();
  await b.getByRole('button', { name: 'Wirklich aufgeben?' }).click();
  const result = a.getByRole('dialog', { name: 'Partieergebnis' });
  await result.waitFor();
  await focusIs(a, /^result-h$/, 'Ergebnis nimmt den Fokus nicht');
  await trigger.and(a.locator('[aria-disabled="false"]')).press('Enter');
  await pop.waitFor();
  await a.keyboard.press('Escape');
  await pop.waitFor({ state: 'detached' });
  assert.equal(await result.count(), 1, 'Escape in den Reaktionen schließt auch das Ergebnis');
  ok('Escape schließt nur den obersten Dialog');
  await ctx.close();
});
