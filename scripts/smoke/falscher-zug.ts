import assert from 'node:assert/strict';
import { BASICS_TASKS } from '../../src/lib/basics.ts';
import { legalActions, sameAction, sqName } from '../../src/core/chess.ts';
import { buildPuzzleState } from '../../src/lib/puzzles.ts';
import { dailyPuzzle } from '../../src/lib/rushPuzzles.ts';
import { base, newContext, at, ok, section, watch, move } from '../smoke-lib.ts';

// Falscher Zug: Feld blinkt rot; Grundkurs nennt den Grund, Tägliches Rätsel den allgemeinen Satz, Rush nur das Aufblinken
await section('Falscher Zug', async () => {
  const ctx = await newContext({ locale: 'de-DE', serviceWorkers: 'block' });
  // Der rote Rand steht nur kurz (700 ms, in Rush nur bis zum nächsten Rätsel); ein Beobachter in der Seite merkt ihn sich, damit eine langsame CI ihn nicht verpasst
  await ctx.addInitScript(() => {
    new MutationObserver(() => { if (document.querySelector('.sq.flash')) (window as unknown as { flashSeen: boolean }).flashSeen = true; })
      .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  const page = watch(await ctx.newPage(), 'wrong');
  const flashSeen = (timeout: number) => page.waitForFunction(() => (window as unknown as { flashSeen?: boolean }).flashSeen === true, null, { timeout });
  const resetFlash = async () => {
    await page.locator('.sq.flash').waitFor({ state: 'detached' }); // ein noch stehender Rand vom letzten Teil setzte den Merker sonst gleich wieder
    await page.evaluate(() => { (window as unknown as { flashSeen?: boolean }).flashSeen = false; });
  };
  await page.goto(base);
  const kingId = 'basics-pieces-king';
  await page.evaluate((v) => localStorage.setItem('s27:basics', v), JSON.stringify(BASICS_TASKS.filter((t) => t.id !== kingId).map((t) => t.id)));
  await page.goto(base + '#puzzles/basics');
  await page.reload();
  await move(page, 'e4', 'd4');
  await page.waitForFunction(() => document.getAnimations().some((a) => (a.effect as KeyframeEffect | null)?.target?.classList.contains('pc')), null, { timeout: 2000 });
  await flashSeen(2000);
  await page.locator('.fb.wrong').filter({ hasText: 'd4' }).waitFor();
  ok('Grundkurs: König d4 statt d5 blinkt rot und nennt den Grund');

  at('Tägliches Rätsel');
  const daily = dailyPuzzle(new Date());
  const st = buildPuzzleState(daily.setup);
  const bad = legalActions(st).find((a) => a.t === 'move' && !a.promo && !daily.steps[0].accept.some((ok) => sameAction(ok, a)));
  assert.ok(bad && bad.t === 'move');
  await page.goto(base + '#puzzles/daily');
  await resetFlash();
  await move(page, sqName(bad.from), sqName(bad.to));
  await flashSeen(2000);
  await page.locator('.fb.wrong').filter({ hasText: 'zurückgenommen' }).waitFor();
  ok('Tägliches Rätsel: falscher Zug blinkt rot, allgemeiner Satz');

  at('Puzzle Rush');
  await page.goto(base + '#puzzles/rush');
  await page.getByRole('button', { name: 'Start' }).click();
  await resetFlash();
  let flashed = false;
  for (let i = 0; i < 24 && !flashed; i++) {
    await page.locator('.board.can .sq.own').first().waitFor(); // erst wenn das Brett Züge annimmt (Gegenzug/Animation vorbei)
    const owns = page.locator('.board .sq.own');
    await owns.nth(i % (await owns.count())).click(); // reihum andere Figuren, falls eine keinen Zug hat
    await page.locator('.board [aria-pressed="true"]').waitFor({ timeout: 2000 }).catch(() => {}); // Ziele erst zählen, wenn die Auswahl angekommen ist
    const tgt = page.locator('.board .sq.move, .board .sq.cap').last(); // letzter Zielzug: seltener die Lösung als der erste
    if (await tgt.count()) await tgt.click();
    flashed = await flashSeen(700).then(() => true, () => false);
    if (!flashed) await page.keyboard.press('Escape');
  }
  assert.ok(flashed, 'Rush: kein Aufblinken');
  assert.equal(await page.locator('.fb.wrong').count(), 0, 'Rush: kein Erklärkasten');
  ok('Rush: falscher Zug blinkt rot, kein Erklärkasten');
  await ctx.close();
});
