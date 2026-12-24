import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from 'playwright';
import { base, at, ok, section, known, watch, square, move, settled, shot } from '../smoke-lib.ts';
import { THEMES } from '../../src/lib/looks.ts';

// Hilfstechnik in der Partie: Überschrift, Sprunglink, Ansagen ohne Figurensymbole, abschaltbare Taste „F“, und axe ohne Befund.
// axe-core ist nur eine devDependency und wird erst hier in die Seite gegeben, nie ins ausgelieferte Bundle.
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const SYMBOLS = /[★♔-♟⚡]/;

const found: string[] = [];
async function axe(page: Page, where: string) {
  at('axe: ' + where);
  await settled(page);
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(AXE);
  const violations = await page.evaluate(async () => {
    type Violation = { id: string; nodes: { target: unknown[]; failureSummary?: string }[] };
    const { run } = (window as unknown as { axe: { run: () => Promise<{ violations: Violation[] }> } }).axe;
    return (await run()).violations.map((v) => v.id + ': ' + v.nodes.slice(0, 4).map((n) => String(n.target) + ' (' + n.failureSummary?.split(String.fromCharCode(10))[1]?.trim() + ')').join(' | '));
  });
  found.push(...violations.map((v) => where + ': ' + v));
}

// Auf den getönten Karten (Verlauf) urteilt axe nicht über den Kontrast. Darum hier: Hintergründe von außen nach innen,
// darauf die Schrift mit ihrer Deckkraft, alles auf ein Pixel gemalt.
const contrasts = (page: Page, selector: string) => page.locator(selector).evaluateAll((els) => els.filter((el) => el.getClientRects().length).map((el) => {
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
  const chain: Element[] = [];
  for (let e: Element | null = el; e; e = e.parentElement) chain.unshift(e);
  const luminance = () => [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)]
    .map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const paint = (color: string, alpha: number) => { ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); };
  let opacity = 1;
  for (const e of chain) {
    const s = getComputedStyle(e);
    opacity *= Number(s.opacity); // blasst nur die Schrift ab: strenger als das Auge, nie milder
    paint(s.backgroundColor, 1);
    // Tönung als einfarbiger Verlauf (Karten): die erste Farbe gilt
    const tint = e.matches('.card') && s.backgroundImage.match(/(rgba?|color|oklab)\([^()]*\)/)?.[0];
    if (tint) paint(tint, 1);
  }
  const bg = luminance();
  paint(getComputedStyle(el).color, opacity);
  const fg = luminance();
  return { text: el.textContent!.trim() || el.querySelector('[data-c]')?.getAttribute('data-c'), ratio: Math.round(((Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)) * 100) / 100 };
}));
/** „Volle Regel“ an Karten und die Chips des Gegners mit ihrem Zustand */
async function contrast(page: Page, where: string) {
  const all = await contrasts(page, 'summary, .chip .cnt, .chip .sh, .chip .ti, .icons .ir');
  found.push(...all.filter((c) => c.ratio < 4.5).map((c) => where + ': Kontrast ' + c.ratio + ' „' + c.text + '“'));
  return all.length;
}

/** Text aller Live-Regionen */
const announced = (page: Page) => page.locator('[aria-live], [role="status"], [role="alert"]').allTextContents().then((t) => t.join(' | '));
const said = (page: Page, start: string) =>
  page.waitForFunction((s) => [...document.querySelectorAll('[aria-live]')].some((el) => el.textContent!.startsWith(s)), start);
const focusMode = (page: Page) => page.evaluate(() => document.documentElement.classList.contains('focus'));

/** Zu zweit (Spiegelpartie, durch PIN_PAGE feste Karten) */
async function localGame(page: Page) {
  await page.goto(base + '#local');
  await page.locator('.page-actions .btn-primary').click();
  await square(page, 'e2').waitFor();
}

await section('Semantik: Überschrift, Sprunglink, Ansagen, Taste „F“', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), 'semantik');

  at('Sprunglink');
  await page.goto(base);
  const url = page.url();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Zum Inhalt springen' });
  assert.ok(await skip.evaluate((el) => el === document.activeElement), 'der erste Tab-Stopp ist nicht der Sprunglink');
  const box = (await skip.boundingBox())!;
  assert.ok(box.x >= 0 && box.y >= 0, 'der fokussierte Sprunglink ist nicht im Bild');
  await shot(page, 'sprunglink');
  await page.keyboard.press('Enter');
  assert.ok(await page.evaluate(() => document.activeElement === document.querySelector('main')), 'der Sprunglink setzt den Fokus nicht auf den Inhalt');
  assert.equal(page.url(), url, 'der Sprunglink wechselt die Adresse');
  ok('Semantik: Sprunglink zum Inhalt');

  at('Überschrift');
  await localGame(page);
  assert.match(await page.getByRole('heading', { level: 1 }).innerText(), /^Partie: .+ gegen .+$/, 'die Hauptüberschrift der Partie nennt nicht, wer spielt');
  ok('Semantik: die Partie hat eine aussagekräftige Hauptüberschrift');

  at('Ansage nach einer Fähigkeit');
  const use = page.getByRole('button', { name: /Bollwerk einsetzen/ });
  await use.click();
  await square(page, 'h1').click();
  await use.click();
  await said(page, 'Weiß:');
  assert.match(await announced(page), /Weiß: Bollwerk/, 'die Fähigkeit wird nicht angesagt');
  assert.doesNotMatch(await announced(page), SYMBOLS, 'Ansage mit Symbol');
  await move(page, 'g8', 'f6');
  await said(page, 'Schwarz: Sf6');
  assert.doesNotMatch(await announced(page), SYMBOLS, 'Ansage mit Symbol');
  ok('Semantik: Ansagen ohne Figurensymbole');

  at('Taste F');
  // Auf einem Brettfeld mit Tastaturfokus gilt die Taste nicht
  const leaveBoard = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await leaveBoard();
  await page.keyboard.press('f');
  assert.ok(await focusMode(page), 'F schaltet den Fokus-Modus nicht ein');
  await page.keyboard.press('f');
  assert.ok(!(await focusMode(page)), 'F schaltet den Fokus-Modus nicht aus');
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.getByRole('switch', { name: 'Fokus-Modus mit der Taste F umschalten' }).click();
  await shot(page, 'einstellungen-taste-f');
  await page.keyboard.press('Escape');
  await page.keyboard.press('f');
  assert.ok(!(await focusMode(page)), 'abgeschaltete Taste F schaltet trotzdem');
  await page.reload();
  await page.goto(base);
  await page.getByRole('button', { name: /^Partie fortsetzen/ }).click();
  await square(page, 'e2').waitFor();
  await page.keyboard.press('f');
  assert.ok(!(await focusMode(page)), 'Abschalten übersteht das Neuladen nicht');
  ok('Semantik: die Taste „F“ ist abschaltbar');
  await ctx.close();
});

// Ein Abschnitt je Brett und Ansicht: axe braucht Zeit, und jeder Abschnitt hat seine eigene Grenze.
async function axeSection(name: string, theme: string, width: number, height: number, run: (page: Page) => Promise<void>) {
  await section(name, async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width, height } });
    await ctx.addInitScript((t) => localStorage.setItem('s27:board', t), theme);
    await run(watch(await ctx.newPage(), 'axe'));
    assert.deepEqual(found.splice(0), [], 'axe und Kontrast');
    await ctx.close();
    ok(name);
  });
}

for (const [theme, width, height] of [['walnut', 1280, 800], ['slate', 1280, 800], ['tournament', 390, 844], ['slate', 390, 844]] as const) {
  const where = theme + ' ' + width;
  await axeSection('axe: Partie zu zweit, ' + where, theme, width, height, async (page) => {
    await localGame(page);
    await axe(page, where + ' Start');
    await shot(page, 'partie-' + theme + '-' + width);
    if (width > 1000) { // volle Regel aufgeklappt
      await page.locator('.rail summary').first().click();
      await axe(page, where + ' Regel offen');
      assert.ok(await contrast(page, where), 'nichts für die Kontrastprüfung gefunden');
      await page.keyboard.press('Tab'); // Fokus aus der Karte, sonst bliebe sie hervorgehoben
    }
    await page.getByRole('button', { name: 'Regeln', exact: true }).click();
    await page.getByRole('dialog').waitFor();
    await axe(page, where + ' Regeln');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    for (const [from, to] of [['e2', 'e4'], ['f7', 'f5'], ['e4', 'f5'], ['g7', 'g6'], ['f5', 'g6'], ['g8', 'f6']]) await move(page, from, to);
    await axe(page, where + ' Mittelspiel');
    await contrast(page, where + ' Mittelspiel');
    await page.getByRole('button', { name: '⋯ Partie' }).click();
    await axe(page, where + ' Partie-Menü');
    await page.getByRole('button', { name: 'Aufgeben' }).click();
    await page.getByRole('button', { name: 'Wirklich aufgeben?' }).click();
    const result = page.getByRole('dialog', { name: 'Partieergebnis' });
    await result.waitFor();
    await axe(page, where + ' Ergebnis');
    await shot(page, 'ergebnis-' + theme + '-' + width);
    await result.getByRole('button', { name: 'Schließen' }).click();
    await page.locator('.verdict, .plays').first().waitFor();
    await axe(page, where + ' Analyse');
  });
}

// Bot-Partie: die Karten des Gegners als Chips bzw. Icon-Zeile
for (const [theme, width, height] of [['walnut', 390, 844], ['slate', 414, 896], ['slate', 1280, 800], ['tournament', 1280, 800], ['walnut', 1280, 800], ['sea', 390, 844]] as const) {
  const where = theme + ' ' + width;
  await axeSection('axe: Bot-Partie, ' + where, theme, width, height, async (page) => {
    await page.goto(base);
    await page.getByRole('button', { name: 'Partie starten' }).click();
    await square(page, 'e2').waitFor();
    await axe(page, where + ' Start');
    assert.ok(await contrast(page, where), 'keine Gegnerkarten für die Kontrastprüfung');
    await move(page, 'e2', 'e4');
    await page.waitForFunction(() => document.querySelector('.status')?.textContent?.trim() === 'Du bist am Zug');
    await axe(page, where);
    await contrast(page, where);
    await shot(page, 'bot-' + theme + '-' + width);
    await page.locator('.chip:visible, .icons:visible').last().click();
    await page.getByRole('dialog').waitFor();
    await axe(page, where + ' Kartenblatt');
    await contrast(page, where + ' Kartenblatt');
    await page.keyboard.press('Escape');
    await page.keyboard.press('f');
    await page.locator('.focus-exit').waitFor();
    await axe(page, where + ' Fokus-Modus');
  });
}

// „Volle Regel“ steht auch auf den Einrichtungsseiten, dort in der gedämpften Farbe
for (const theme of THEMES) {
  await axeSection('Kontrast: Bot-Einrichtung, ' + theme, theme, 1280, 800, async (page) => {
    await page.goto(base + '#bot');
    await page.locator('summary').first().waitFor();
    assert.ok(await contrast(page, 'Bot-Einrichtung ' + theme), 'keine „Volle Regel“ auf der Einrichtungsseite');
  });
  await axeSection('axe: Menüseiten, ' + theme, theme, 1280, 800, async (page) => {
    for (const hash of ['', '#local', '#online', '#learn', '#campaign', '#puzzles', '#settings']) {
      await page.goto(base + hash);
      await page.locator('main h1').waitFor();
      await axe(page, theme + ' ' + (hash || 'Startseite'));
    }
    await page.goto(base);
    await page.locator('.slot.evo').click();
    await page.getByRole('dialog').waitFor();
    await axe(page, theme + ' Kartenwahl');
  });
}
