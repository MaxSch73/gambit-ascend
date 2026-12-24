import assert from 'node:assert/strict';
import { legalActions, sameAction, sqName } from '../../src/core/chess.ts';
import { TUTORIAL_PUZZLES, buildPuzzleState } from '../../src/lib/puzzles.ts';
import { base, at, ok, section, known, watch, settled, move, shot } from '../smoke-lib.ts';

// Rätsel, Kurse und Rush am Handy: Rückmeldung, Start, Uhr und Brett stehen ohne Scrollen im Bild (hoch und quer)
await section('Rätsel am Handy', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const page = watch(await ctx.newPage(), 'raetsel-handy');
  // Ganz im Bild und in der Mitte nicht verdeckt (auch nicht von der Tab-Leiste)
  const inView = async (sel: string, what: string) => {
    await page.locator(sel).first().waitFor();
    await settled(page);
    assert.ok(await page.locator(sel).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      // auch knapp über der Unterkante: dort liegt am Handy die Tab-Leiste
      return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
        && [r.y + r.height / 2, r.bottom - 3].every((y) => el.contains(document.elementFromPoint(r.x + r.width / 2, y)));
    }), `${what} nicht ohne Scrollen sichtbar`);
  };
  const task = TUTORIAL_PUZZLES.find((p) => p.steps.length === 1 && p.steps[0].accept[0].t === 'move')!;
  const right = task.steps[0].accept[0];
  const wrong = legalActions(buildPuzzleState(task.setup)).find((a) => a.t === 'move' && !task.steps[0].accept.some((x) => sameAction(x, a)));
  assert.ok(right.t === 'move' && wrong?.t === 'move');
  await page.goto(base);
  await page.evaluate((v) => localStorage.setItem('s27:solved', v), JSON.stringify(TUTORIAL_PUZZLES.filter((p) => p !== task).map((p) => p.id)));
  await page.goto(base + '#puzzles/tutorial');
  await page.locator('.board.can').waitFor();
  const margin = await page.locator('.task-big').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return Math.min(...[...range.getClientRects()].flatMap((r) => [r.left, innerWidth - r.right]));
  });
  assert.ok(margin >= 12, `Aufgabentext nur ${margin} px vom Rand`);
  await move(page, sqName(wrong.from), sqName(wrong.to));
  await inView('.fb.wrong', 'Rückmeldung nach falschem Zug');
  await inView('.board', 'Brett für den nächsten Versuch');
  await move(page, sqName(right.from), sqName(right.to));
  await inView('.fb.ok', 'Rückmeldung nach richtigem Zug');
  await inView('.fb.ok .next-btn', 'Weiter-Knopf');
  ok('Rätsel bei 390×664: Rückmeldung und Weiter ohne Scrollen, Aufgabentext mit Rand');

  at('Rush hochkant und quer');
  for (const [width, height] of [[390, 664], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.goto(base + '#puzzles/rush');
    await page.reload();
    await inView('.mode-box .next-btn', `Rush-Start bei ${width}×${height}`);
    await page.getByRole('button', { name: 'Start' }).click();
    await page.locator('.board.can').waitFor();
    for (const sel of ['.rush-time', '.rush-lives', '.board']) await inView(sel, `${sel} im Rush bei ${width}×${height}`);
  }
  ok('Rush: Start sichtbar, danach Uhr, Leben und Brett im Bild');

  at('Querformat');
  for (const route of ['tutorial', 'basics', 'daily', 'rush', '']) {
    await page.goto(base + '#puzzles' + (route && '/' + route));
    await page.reload();
    await page.locator('.board').waitFor();
    await settled(page);
    const bad = await page.evaluate(() => {
      const boxes = ['.pz-top', '.task-big', '.mode-box', '.board', '.abar', '.side'].flatMap((sel) => {
        const r = document.querySelector('.pz-page ' + sel)?.getBoundingClientRect();
        return r && r.width && r.height ? [{ sel, r }] : [];
      });
      const hit = boxes.flatMap((a, i) => boxes.slice(i + 1)
        .filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1)
        .map((b) => a.sel + ' über ' + b.sel));
      const width = document.querySelector('.board')!.getBoundingClientRect().width;
      return [...hit, ...(width >= 260 ? [] : [`Brett ${width} px`]), ...(document.documentElement.scrollWidth > innerWidth ? ['Überlauf'] : [])];
    });
    assert.deepEqual(bad, [], `844×390 #puzzles/${route}`);
  }
  ok('Querformat 844×390: Brett mindestens 260 px, nichts überlappt');

  at('Kleines Querformat');
  for (const [width, height] of [[667, 375], [640, 360]]) {
    await page.setViewportSize({ width, height });
    for (const route of ['tutorial', 'basics', 'daily', '', 'rush']) {
      const where = `bei ${width}×${height} #puzzles/${route}`;
      await page.goto(base + '#puzzles' + (route && '/' + route));
      await page.reload();
      await inView('.board', `Brett ${where}`);
      if (route === 'rush') {
        await inView('.mode-box .next-btn', `Rush-Start ${where}`);
        await page.getByRole('button', { name: 'Start' }).click();
        await page.locator('.board.can').waitFor();
        for (const sel of ['.board', '.rush-time', '.rush-lives']) await inView(sel, `${sel} im laufenden Rush ${where}`);
      }
      await inView('.pz-page .back-btn', `Zurück ${where}`);
      const board = (await page.locator('.pz-page .board').boundingBox())!.width;
      assert.ok(board >= 260, `Brett ${board} px ${where}`);
      await shot(page, `raetsel-${width}x${height}-${route || 'alle'}`);
    }
  }
  ok('Querformat 667×375 und 640×360: ganzes Brett und Zurück ohne Scrollen, auch im laufenden Rush');
  await ctx.close();
});
