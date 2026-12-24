import assert from 'node:assert/strict';
import { legalActions, sameAction, sqName } from '../../src/core/chess.ts';
import { t } from '../../src/lib/i18n.ts';
import { buildPuzzleState } from '../../src/lib/puzzles.ts';
import { POOL, RUSH_LIVES, rushOrder } from '../../src/lib/rushPuzzles.ts';
import { base, at, ok, section, known, watch, move, shot } from '../smoke-lib.ts';

// Rush-Ende nach drei Fehlern nennt die Leben als Grund, nicht die Uhr (Zeitablauf: layout-reste)
await section('Rush-Ende ohne Leben', async () => {
  // Fester Zufall: die Seite spielt dieselbe Rätselfolge wie hier gerechnet; Start lädt das zweite Rätsel
  const order = rushOrder(POOL, () => 0);
  for (const [lang, locale, title] of [['de', 'de-DE', 'Keine Leben mehr'], ['en', 'en-US', 'Out of lives']] as const) {
    at(`Rush ohne Leben, ${lang}`);
    const ctx = await known({ locale, serviceWorkers: 'block', viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { Math.random = () => 0; });
    const page = watch(await ctx.newPage(), 'rush-ende');
    await page.goto(base + '#puzzles/rush');
    await page.getByRole('button', { name: t(lang).rushStart }).click();
    for (let i = 1; i <= RUSH_LIVES; i++) {
      const puzzle = order[i];
      const bad = legalActions(buildPuzzleState(puzzle.setup)).find((a) => a.t === 'move' && !a.promo && !puzzle.steps[0].accept.some((x) => sameAction(x, a)));
      assert.ok(bad?.t === 'move');
      await page.locator(`.rush-lives[aria-label^="${RUSH_LIVES - i + 1} "]`).waitFor();
      await page.locator('.board.can').waitFor();
      await move(page, sqName(bad.from), sqName(bad.to));
    }
    await page.getByRole('heading', { name: title }).waitFor();
    assert.equal(await page.getByRole('heading', { name: t(lang).rushOver }).count(), 0, 'Grund „Zeit“ trotz verlorener Leben');
    await shot(page, `rush-ohne-leben-${lang}`);
    await ctx.close();
  }
  ok('Rush-Ende nach drei Fehlern nennt die Leben, DE und EN');
});
