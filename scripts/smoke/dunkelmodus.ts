import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Page } from 'playwright';
import { at, base, known, newContext, ok, section, settled, shot, watch } from '../smoke-lib.ts';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const DARK = 'rgb(15, 25, 48)', LIGHT = 'rgb(221, 230, 228)';
const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const becomes = (page: Page, color: string) => page.waitForFunction((c) => getComputedStyle(document.body).backgroundColor === c, color);

await section('Darstellung: Einstellung und Gerät', async () => {
  const ctx = await known({ locale: 'de-DE', colorScheme: 'light' });
  const page = watch(await ctx.newPage(), 'darstellung');
  // Der erste Zustand, den ein Bild zeigen kann: beim Entstehen von <body>, vor dem Skript der App
  await page.addInitScript(() => new MutationObserver((_, o) => {
    if (document.body) { (window as unknown as { first?: string }).first = document.documentElement.dataset.scheme; o.disconnect(); }
  }).observe(document, { childList: true, subtree: true }));
  await page.goto(base + '#settings');
  const choose = page.getByRole('combobox', { name: 'Darstellung' });
  assert.equal(await choose.inputValue(), 'auto');
  assert.equal(await ground(page), LIGHT);

  at('Gerät schaltet um');
  await page.emulateMedia({ colorScheme: 'dark' });
  await becomes(page, DARK);
  await page.waitForFunction(() => document.querySelector('meta[name="theme-color"]')!.getAttribute('content') === '#0f1930');
  await page.emulateMedia({ colorScheme: 'light' });
  await becomes(page, LIGHT);
  at('Browserleiste behält die Tönung des Brett-Themes');
  const bar = () => page.evaluate(() => [document.querySelector('meta[name="theme-color"]')!.getAttribute('content'), getComputedStyle(document.documentElement).getPropertyValue('--table').trim()]);
  await page.locator('.pick button', { hasText: 'Schiefer' }).click();
  await choose.selectOption('light'); // dieselbe Darstellung wie bisher, nur fest gewählt
  const [color, table] = await bar();
  assert.equal(color, table);
  assert.notEqual(color, '#dde6e4');
  await page.locator('.pick button', { hasText: 'Nussbaum' }).click();
  await choose.selectOption('auto');
  ok('Automatisch folgt dem Gerät auch während der Benutzung');

  at('Dunkel wählen und neu laden');
  await choose.selectOption('dark');
  await becomes(page, DARK);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);
  await page.reload();
  await choose.waitFor();
  assert.equal(await page.evaluate(() => (window as unknown as { first?: string }).first), 'dark', 'helles Aufblitzen beim Laden');
  assert.equal(await choose.inputValue(), 'dark');
  assert.equal(await ground(page), DARK);
  for (const path of ['impressum.html', 'privacy.html']) {
    await page.goto(base + path);
    assert.equal(await ground(page), DARK, path);
  }
  ok('Dunkel bleibt nach dem Neuladen, offline ohne Aufblitzen, auch auf den Rechtsseiten');
  await ctx.close();
});

await section('Darstellung: axe im Dunkeln', async () => {
  const check = async (page: Page, name: string) => {
    at(name);
    await settled(page);
    await page.addScriptTag({ content: AXE });
    const found = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: { run(o: object): Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe;
      return (await axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => v.id + ': ' + v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(', '));
    });
    assert.deepEqual(found, [], name);
    await shot(page, name);
  };
  // Die CSP verbietet Inline-Skripte, axe braucht darum bypassCSP
  const opts = { locale: 'de-DE', colorScheme: 'dark', bypassCSP: true, serviceWorkers: 'block' } as const;
  const fresh = await newContext(opts);
  const first = watch(await fresh.newPage(), 'dunkel-neu');
  await first.goto(base);
  await first.locator('.ascent .card').waitFor();
  await check(first, 'aufstieg');
  await fresh.close();

  const ctx = await known(opts);
  const page = watch(await ctx.newPage(), 'dunkel');
  for (const hash of ['', '#bot', '#learn', '#online', '#puzzles', '#leaderboard', '#stats', '#campaign', '#settings']) {
    await page.goto(base + hash);
    await page.locator('main h1').first().waitFor();
    await check(page, 'axe-' + (hash.slice(1) || 'home'));
  }
  await page.goto(base + '#local');
  await page.locator('.page-actions .btn-primary').click();
  await page.locator('.board .sq').first().waitFor();
  await check(page, 'axe-partie');
  await page.getByRole('button', { name: 'Regeln', exact: true }).click();
  await check(page, 'axe-regeln');
  await page.goto('about:blank'); // die offene Partie verlassen
  await page.goto(base + '#bot');
  await page.getByRole('radio', { name: /Abwechselnd wählen/ }).click();
  await page.locator('.page-actions .btn-primary').click();
  await page.locator('.draft').first().waitFor();
  await check(page, 'axe-abwechselnd');
  await page.goto('about:blank');
  await page.goto(base + '?net=local#online');
  await page.getByRole('button', { name: 'Raum erstellen' }).click();
  await page.getByText('Warte auf deinen Gegner').first().waitFor();
  await check(page, 'axe-lobby');

  at('Gewähltes unter der Maus und mit Tastaturfokus');
  await page.goto('about:blank');
  await page.goto(base + '#puzzles');
  const hint = page.locator('.ctl .btn').first();
  await hint.click();
  await hint.hover();
  await settled(page);
  assert.equal(await hint.evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(255, 201, 60)', 'dunkle Schrift auf dunklem Grund');
  await page.goto(base + '#bot');
  const here = page.locator(".menu a[aria-current='page']");
  await page.getByRole('button', { name: 'Spielen', exact: true }).focus();
  await page.keyboard.press('ArrowDown'); // öffnet das Menü, der erste Eintrag ist die aktuelle Seite
  await here.waitFor();
  assert.match(await here.evaluate((e) => getComputedStyle(e).boxShadow), /rgb\(20, 38, 74\)/, 'heller Fokusring auf Gelb');
  for (const path of ['datenschutz.html', 'impressum.html']) {
    await page.goto(base + path);
    await check(page, 'axe-' + path.split('.')[0]);
  }
  ok('axe im Dunkeln ohne Befund');
  await ctx.close();
});
