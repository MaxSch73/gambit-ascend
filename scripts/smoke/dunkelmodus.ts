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
  for (const hash of ['', '#bot', '#learn', '#online', '#puzzles', '#leaderboard', '#settings']) {
    await page.goto(base + hash);
    await page.locator('main h1').first().waitFor();
    await check(page, 'axe-' + (hash.slice(1) || 'home'));
  }
  await page.goto(base + '#local');
  await page.locator('.page-actions .btn-primary').click();
  await page.locator('.board .sq').first().waitFor();
  await check(page, 'axe-partie');
  for (const path of ['datenschutz.html', 'impressum.html']) {
    await page.goto(base + path);
    await check(page, 'axe-' + path.split('.')[0]);
  }
  ok('axe im Dunkeln ohne Befund');
  await ctx.close();
});
