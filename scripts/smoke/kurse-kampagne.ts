import assert from 'node:assert/strict';
import { BASICS_TASKS } from '../../src/lib/basics.ts';
import { base, at, ok, section, known, watch, square, move } from '../smoke-lib.ts';

// Grundkurs: Lernen-Seite verlinkt ihn, erste Aufgabe lösen (e2-e4), Fortschritt wird gespeichert
await section('Grundkurs, Kartenkurs, Kampagne', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const page = watch(await ctx.newPage(), 'basics');
  await page.goto(base + '#learn');
  await page.waitForFunction(() => document.title === 'Lernen – Gambit Ascend');
  await page.getByRole('link', { name: /Grundkurs/ }).first().click();
  await page.waitForURL(/#puzzles\/basics/);
  await page.waitForFunction(() => document.title === 'Grundkurs – Gambit Ascend' && document.activeElement?.tagName === 'H1');
  ok('Dokumenttitel folgt der Route, Fokus auf der Überschrift');
  assert.equal(await page.getByRole('button', { name: 'Ausprobieren' }).count(), 0, 'Grundkurs: kein Ausprobieren-Knopf');
  await square(page, 'e2').waitFor();
  await move(page, 'e2', 'e4');
  await page.waitForFunction(() => (localStorage.getItem('s27:basics') ?? '').includes('basics-pieces-pawn'), null, { timeout: 10_000 });
  ok('Grundkurs: Aufgabe gelöst und gespeichert');
  at('Kartenkurs');
  // Kartenkurs: Aufgabe startet sofort, Brett ist bedienbar
  await page.goto(base + '#puzzles/tutorial');
  await page.locator('.board.can').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Ausprobieren' }).count(), 0, 'Kartenkurs: kein Ausprobieren-Knopf');
  ok('Kartenkurs: Aufgabe sofort bedienbar, kein Ausprobieren');
  // Aufgabe groß über dem Brett, Figur und Zielfeld markiert; Vorführung (Geisterzug) läuft beim Laden, danach „Jetzt du“, „Nochmal zeigen“ wiederholt sie
  await page.locator('.task-big').waitFor();
  await page.locator('.sq.task-piece').waitFor();
  await page.locator('.sq.task-to').waitFor();
  await page.locator('.demo-msg').filter({ hasText: 'Jetzt du' }).waitFor();
  await page.getByRole('button', { name: 'Nochmal zeigen' }).click();
  await page.locator('.demo-msg').filter({ hasText: 'Schau zu' }).waitFor();
  assert.equal(await page.locator('.board.can').count(), 0, 'Vorführung: Brett gesperrt');
  await page.locator('.demo-msg').filter({ hasText: 'Jetzt du' }).waitFor();
  await page.locator('.board.can').waitFor();
  ok('Kartenkurs: Aufgabe groß, Markierung, Vorführung und Nochmal zeigen');
  at('Grundkurs-Abschluss');
  // Fertiger Grundkurs öffnet auf dem Abschluss; „Nochmal von vorn“ startet bei Aufgabe 1 und lässt den Fortschritt stehen
  const all = JSON.stringify(BASICS_TASKS.map((t) => t.id));
  await page.evaluate((v) => localStorage.setItem('s27:basics', v), all);
  await page.goto(base + '#puzzles/basics');
  await page.reload();
  await page.getByRole('heading', { name: 'Grundkurs geschafft' }).waitFor();
  assert.equal(await page.locator('.board').count(), 0, 'Abschluss zeigt kein Brett');
  assert.equal(await page.locator('.done-box a.btn-primary').count(), 1, 'genau ein nächster Schritt');
  await page.getByRole('button', { name: 'Nochmal von vorn' }).click();
  await page.locator('.board.can').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('s27:basics')), all, 'Fortschritt bleibt erhalten');
  ok('Grundkurs: Abschluss statt Aufgabe 1, Nochmal von vorn behält den Fortschritt');
  at('Kampagnen-Abschluss');
  // Fertige Kampagne öffnet auf demselben Abschluss, startet keine Partie; „Nochmal von vorn“ zeigt die Kapitel
  await page.evaluate(() => localStorage.setItem('s27:campaign', '8'));
  await page.goto(base + '#campaign');
  await page.reload();
  await page.getByRole('heading', { name: 'Kampagne geschafft' }).waitFor();
  assert.equal(await page.locator('.board').count(), 0, 'Kampagnen-Abschluss startet keine Partie');
  assert.equal(await page.locator('.done-box a.btn-primary').count(), 1, 'Kampagne: genau ein nächster Schritt');
  await page.getByRole('button', { name: 'Nochmal von vorn' }).click();
  await page.locator('.chapters').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('s27:campaign')), '8', 'Kampagnenstand bleibt erhalten');
  ok('Kampagne: Abschluss statt Partie, Nochmal von vorn zeigt die Kapitel');
  await ctx.close();
});
