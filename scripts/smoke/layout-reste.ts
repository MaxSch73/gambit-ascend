import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { leaderboardOwnText, leaderboardRuleText, t } from '../../src/lib/i18n.ts';
import { SUPABASE, returning, withOnlineBuild } from '../smoke-online.ts';
import { LEADERBOARD_OPPONENTS } from '../../src/lib/rankedOpen.ts';
import { STEP_MS, base, browser, at, ok, section, known, watch, square, settled, shot } from '../smoke-lib.ts';

const tr = t('de');
const DE = { locale: 'de-DE', serviceWorkers: 'block' } as const;
const WIDE = 'W'.repeat(20); // längste erlaubte Länge, ohne Umbruchstelle

/** Was an den Treffern von `sel` nicht ohne Scrollen ganz und unverdeckt zu sehen ist (leer = alles gut). */
const hidden = (page: Page, sel: string) => page.locator(sel).evaluateAll((els) => els.flatMap((el) => {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return []; // nicht angezeigt
  const seen = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
    && [r.top + 2, r.top + r.height / 2, r.bottom - 2].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
  return seen ? [] : [`${el.textContent?.trim()} (${Math.round(r.top)}–${Math.round(r.bottom)})`];
}));

const startBot = async (page: Page) => {
  await page.goto(base);
  await page.getByRole('button', { name: tr.startMatch }).click();
  await square(page, 'e2').waitFor();
  await settled(page);
};

await section('Gegnerkarten, Fokusmodus, lange Namen', async () => {
  const ctx = await known({ ...DE, viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(`localStorage.setItem('s27:name', '${WIDE}')`);
  const page = watch(await ctx.newPage(), 'layout');
  await startBot(page);
  const chips = '.a-opp .chip, .opp-flat .chip';
  assert.equal(await page.locator(chips).filter({ visible: true }).count(), 3, 'nicht alle drei Gegnerkarten angezeigt');
  assert.deepEqual(await hidden(page, chips), [], 'Gegnerkarten bei 1440×900 nicht ohne Scrollen sichtbar');
  ok('1440×900: Karten des Gegners ohne Scrollen sichtbar');

  // Name ganz lesbar: nichts abgeschnitten, ganz in seiner Leiste bzw. Spalte
  const cut = () => page.locator('.strip .name, .rail .who').filter({ hasText: WIDE, visible: true }).evaluateAll((els) => !els.length || els.some((el) => {
    const r = el.getBoundingClientRect(), box = el.closest('.strip, .rail')!.getBoundingClientRect();
    return el.scrollWidth > el.clientWidth || r.right > box.right || r.bottom > box.bottom;
  }));
  for (const [width, height] of [[360, 640], [390, 664], [844, 390], [1440, 900]]) {
    at(`lange Namen ${width}×${height}`);
    await page.setViewportSize({ width, height });
    await settled(page);
    assert.equal(await cut(), false, `Name bei ${width}×${height} abgeschnitten`);
  }
  ok('Name mit 20 breiten Zeichen in der Spielerleiste ganz lesbar');

  await page.keyboard.press('f');
  const exit = page.getByRole('button', { name: new RegExp('^' + tr.focusExit) });
  await exit.waitFor();
  for (const [width, height] of [[360, 640], [390, 664], [844, 390], [700, 900], [800, 600], [1100, 700], [1440, 900]]) {
    at(`Fokusmodus ${width}×${height}`);
    await page.setViewportSize({ width, height });
    await settled(page);
    const under = await exit.evaluate((button) => {
      const a = button.getBoundingClientRect();
      return ['.strip', '.board', '.a-abil', '.a-moves', '.a-actions'].flatMap((sel) => [...document.querySelectorAll(sel)].flatMap((el) => {
        const b = el.getBoundingClientRect();
        return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1 ? [sel] : [];
      }));
    });
    assert.deepEqual(under, [], `Fokusmodus ${width}×${height}: Knopf liegt über der Partie`);
    assert.deepEqual(await hidden(page, '.focus-exit, .a-opp .strip, .a-me .strip'), [], `Fokusmodus ${width}×${height}`);
    if (width === 800) {
      assert.deepEqual(await hidden(page, '.a-abil'), [], `Fähigkeitenleiste im Fokusmodus ${width}×${height} nicht ganz sichtbar`);
      assert.ok((await page.locator('.board').boundingBox())!.width >= 240, 'Brett unter 240 px');
      await shot(page, 'fokus-800x600');
    }
  }
  ok('Fokusmodus: „Fokus beenden“ verdeckt nichts');

  const draft = watch(await ctx.newPage(), 'draft');
  await draft.goto(base + '#bot');
  await draft.getByRole('radio', { name: new RegExp(tr.formatDraft) }).click();
  await draft.locator('.page-actions .btn-primary').click();
  const side = draft.locator('.side-name').filter({ hasText: WIDE });
  await side.first().waitFor();
  for (const [width, height] of [[360, 640], [1440, 900]]) {
    await draft.setViewportSize({ width, height });
    await settled(draft);
    assert.deepEqual(await side.evaluateAll((els) => els.map((el) => el.scrollWidth > el.clientWidth)), [false], `Name in der Kartenwahl bei ${width}×${height} abgeschnitten`);
  }
  ok('Langer Name auch in der Kartenwahl ganz lesbar');
  await ctx.close();
});

await section('Trennungshinweis', async () => {
  const ctx = await known({ ...DE, viewport: { width: 390, height: 664 } });
  const host = watch(await ctx.newPage(), 'host');
  await host.goto(base + '?net=local#online');
  await host.getByRole('button', { name: 'Raum erstellen' }).click();
  await host.waitForURL(/#room=/);
  const link = await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
  const guest = watch(await ctx.newPage(), 'guest');
  await guest.goto(link);
  await host.getByRole('button', { name: tr.startMatch }).click();
  await square(host, 'e2').waitFor();
  await guest.locator('.board').waitFor();
  await guest.close({ runBeforeUnload: true });
  await host.bringToFront();
  await host.locator('.warn').waitFor();
  for (const [width, height] of [[390, 664], [360, 640], [844, 390], [1440, 900]]) {
    at(`Trennungshinweis ${width}×${height}`);
    await host.setViewportSize({ width, height });
    await settled(host);
    assert.equal(await host.evaluate(() => scrollY), 0);
    assert.deepEqual(await hidden(host, '.warn'), [], `Trennungshinweis bei ${width}×${height} nicht ganz sichtbar`);
  }
  ok('Trennungshinweis ohne Scrollen ganz sichtbar');
  await ctx.close();
});

await section('Rätselnamen, Bot-Wahl, Rush-Ende', async () => {
  const ctx = await known({ ...DE, viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const page = watch(await ctx.newPage(), 'layout-handy');
  await page.goto(base + '#puzzles');
  await page.locator('.strip .pill').first().waitFor();
  const names = await page.locator('.strip .pill .pn').allTextContents();
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], 'Rätsel mit gleichem Namen');
  assert.deepEqual(await page.locator('.strip .pill .pn').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)), [], 'Rätselname abgeschnitten');
  ok('Rätselliste: eindeutige Namen');

  await page.goto(base + '#bot');
  await page.locator('.bot-card').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
  // Ein Wort, das über zwei Zeilen läuft, hat mehr als ein Rechteck
  const broken = await page.locator('main').evaluate((main) => {
    const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const bad: string[] = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const word of n.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
      const range = document.createRange();
      range.setStart(n, word.index);
      range.setEnd(n, word.index + word[0].length);
      if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) bad.push(word[0]);
    }
    return bad;
  });
  assert.deepEqual(broken, [], 'Bot-Wahl bei 360 px: umbrochene Wörter');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Bot-Wahl läuft seitlich über');
  ok('Bot-Wahl bei 360 px: kein Wort bricht um');

  for (const [width, height] of [[360, 640], [390, 664], [844, 390]]) {
    at(`Rush-Ende ${width}×${height}`);
    const rush = watch(await ctx.newPage(), 'rush');
    await rush.setViewportSize({ width, height });
    await rush.clock.install();
    await rush.goto(base + '#puzzles/rush');
    await rush.getByRole('button', { name: 'Start' }).click();
    await rush.locator('.board.can').waitFor();
    await rush.clock.fastForward(600_000);
    await rush.getByRole('heading', { name: tr.rushOver }).waitFor();
    await settled(rush);
    assert.deepEqual(await hidden(rush, '.mode-box h2, .mode-box .big-num, .mode-box .prompt, .mode-box .next-btn'), [], `Rush-Ende bei ${width}×${height} verdeckt`);
    await rush.close();
  }
  ok('Rush-Ende ohne Scrollen ganz sichtbar');
  await ctx.close();
});

await section('Startseite mit gesicherter Partie, Bot-Kacheln', async () => {
  const ctx = await known({ ...DE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = watch(await ctx.newPage(), 'layout-start');
  await startBot(page);
  await square(page, 'e2').click();
  await square(page, 'e4').click();
  await page.goto(base);
  await page.reload();
  await page.locator('.home > .opt .mini').waitFor();
  for (const [width, height] of [[390, 844], [360, 800]]) {
    at(`Start ${width}×${height}`);
    await page.setViewportSize({ width, height });
    await settled(page);
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.deepEqual(await hidden(page, '#start-bot'), [], `„Partie starten“ bei ${width}×${height} nicht ganz sichtbar`);
  }
  ok('Startseite mit gesicherter Partie: „Partie starten“ ohne Scrollen ganz sichtbar');

  // Jede Kachel: Stufe in einer Zeile, die Zahl darunter, ohne Trennpunkt
  for (const [route, tile] of [['', '.home .bot'], ['#bot', '.bot-card']]) {
    await page.goto(base + route);
    await page.locator(tile).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 360, 390, 414]) {
      at(`Bot-Kacheln ${route || 'Startseite'} bei ${width}`);
      await page.setViewportSize({ width, height: 844 });
      await settled(page);
      const bad = await page.locator(tile).evaluateAll((tiles) => tiles.flatMap((el) => {
        const lines = (sel: string) => {
          const node = el.querySelector(sel);
          if (!node) return null;
          const range = document.createRange();
          range.selectNodeContents(node);
          const r = [...range.getClientRects()];
          return { rows: new Set(r.map((x) => Math.round(x.top))).size, top: r[0].top, fits: node.scrollWidth <= el.clientWidth };
        };
        const level = lines('.lvl'), elo = lines('.num');
        const good = level && elo && level.rows === 1 && elo.rows === 1 && level.top < elo.top && level.fits && !el.textContent!.includes('·');
        return good ? [] : [el.textContent!.trim()];
      }));
      assert.deepEqual(bad, [], `Bot-Kacheln bei ${width} px (${route || 'Startseite'})`);
    }
  }
  ok('Bot-Kacheln von 320 bis 414 px: Stufe über der Zahl, ohne Punkt');
  await ctx.close();
});

// Die Rangliste ist pausiert (src/lib/rankedOpen.ts): eigener Build mit offenem Schalter
await section('Rangliste am Handy', () => withOnlineBuild(async (online) => {
  const ctx = await browser.newContext({ ...DE, viewport: { width: 360, height: 640 } });
  try {
    ctx.setDefaultTimeout(STEP_MS);
    await returning(ctx, true);
    const rows = [WIDE, 'Maximiliane Wolfgang', 'Pip'].map((name, i) => ({ id: String(i), name, rating: 2499 - i, games: 1500, wins: 500, draws: 500, losses: 500 }));
    await ctx.route(SUPABASE + '/**', (route) => {
      const url = route.request().url();
      return route.fulfill({ json: url.includes('/rpc/leaderboard') ? rows : url.includes('/rpc/my_opponent_count') ? 7 : null });
    });
    const page = watch(await ctx.newPage(), 'leaderboard-handy');
    await page.goto(online + '#leaderboard');
    await page.locator('.lb tbody tr').first().waitFor();
    await page.getByText(leaderboardRuleText(LEADERBOARD_OPPONENTS, 'de')).waitFor();
    await page.getByText(leaderboardOwnText(7, LEADERBOARD_OPPONENTS, false, 'de')).waitFor();
    await settled(page);
    await shot(page, 'rangliste-handy');
    const size = await page.locator('.lb-wrap').evaluate((el) => [el.scrollWidth, el.clientWidth, document.documentElement.scrollWidth, innerWidth]);
    assert.ok(size[0] <= size[1] && size[2] <= size[3], `Rangliste breiter als der Bildschirm (${size.join(', ')})`);
    // Namen ganz lesbar, Bilanz sichtbar
    assert.deepEqual(await page.locator('.lb tbody td:nth-child(2)').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)), [], 'Name abgeschnitten');
    assert.deepEqual(await hidden(page, '.lb tbody tr:first-child td:last-child'), [], 'Bilanz nicht sichtbar');
  } finally {
    await ctx.close();
  }
}, [{
  name: 'ranked-open', enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('/src/lib/rankedOpen.ts')) return code.replace('= false', '= true');
  },
}]));
ok('Rangliste bei 360 px passt in die Breite');
