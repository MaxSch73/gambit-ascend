import assert from 'node:assert/strict';
import { sqName } from '../../src/core/chess.ts';
import { dailyPuzzle, dayNumber } from '../../src/lib/rushPuzzles.ts';
import { at, base, known, move, ok, section, shot, watch } from '../smoke-lib.ts';

// Belohnungen: gesperrt mit Bedingung, nach dem Erfolg gemeldet, wählbar und nach dem Neuladen noch gewählt
await section('Belohnungen', async () => {
  // Ein Tag, dessen Tagesrätsel mit einem einzigen Zug gelöst ist
  const day = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i, 12)))
    .find((d) => { const p = dailyPuzzle(d); return p.steps.length === 1 && p.steps[0].accept[0].t === 'move' && !p.steps[0].accept[0].promo; })!;
  const solution = dailyPuzzle(day).steps[0].accept[0];
  assert.ok(solution.t === 'move');
  const ctx = await known({ locale: 'de-DE', timezoneId: 'UTC', serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const page = watch(await ctx.newPage(), 'belohnungen');
  await page.clock.setFixedTime(day);
  const pick = (name: string) => page.getByRole('radio', { name, exact: true });

  await page.goto(base + '#settings');
  for (const name of ['Fantasy', 'RhosGFX', 'Meer']) assert.ok(await pick(name).isDisabled(), name + ' ist ohne Erfolg wählbar');
  for (const name of ['Merida', 'Chessnut', 'Cburnett', 'Nussbaum', 'Schiefer', 'Turnier']) assert.ok(await pick(name).isEnabled(), name + ' ist nicht mehr frei wählbar');
  await page.getByText('Das Tagesrätsel sieben Tage in Folge gelöst.').waitFor();
  await shot(page, 'einstellungen-gesperrt');
  ok('Belohnungen: gesperrt mit Bedingung, bisherige Sets und Bretter frei');

  at('siebter Tag in Folge');
  await page.evaluate((v) => localStorage.setItem('s27:daily', v), JSON.stringify({ day: dayNumber(day) - 1, streak: 6 }));
  await page.goto(base + '#puzzles/daily');
  await page.reload();
  await page.locator('.board.can').waitFor();
  await move(page, sqName(solution.from), sqName(solution.to));
  const note = page.locator('.reward');
  await note.getByText('Brett „Meer“').waitFor();
  await shot(page, 'tagesraetsel-freigeschaltet');
  await note.getByRole('link', { name: 'Einstellungen' }).click();
  await pick('Meer').click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.board), 'sea');
  assert.ok(await pick('Fantasy').isDisabled(), 'Fantasy hängt an der Kampagne, nicht an der Serie');

  at('Fortschritt von früher');
  await page.evaluate(() => { localStorage.setItem('s27:campaign', '8'); localStorage.setItem('s27:rushBest', '10'); });
  await page.reload();
  await pick('RhosGFX').click();
  await pick('Fantasy').click();
  await page.reload();
  assert.equal(await pick('Fantasy').getAttribute('aria-checked'), 'true', 'Wahl übersteht das Neuladen nicht');
  assert.equal(await pick('Meer').getAttribute('aria-checked'), 'true', 'Brett übersteht das Neuladen nicht');
  await shot(page, 'einstellungen-frei');
  ok('Belohnungen: Tagesserie meldet das Brett, Kampagne und Rush-Rekord schalten Figuren frei');
  await ctx.close();
});
