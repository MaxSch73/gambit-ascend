import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Action, Loadout } from '../../src/core/chess.ts';
import { encodeReplay } from '../../src/lib/replay.ts';
import { base, at, ok, section, known, watch, square, settled } from '../smoke-lib.ts';

// Am Handy gibt es keine Kartenspalte: Hinweis und gegnerischer Karteneinsatz stehen statt der Statuszeile im ersten Bildschirm.
// Fester Stand als Gesicherte Partie, damit keine Züge erspielt werden müssen.
await section('Kartenmeldung in der Statuszeile am Handy', async () => {
  const white = { evo: 'p', hero: 'p', champ: 'k' } as const;
  const black = { evo: 'n', hero: 'b', champ: 'q' } as const;
  const e2 = 12;
  const saved = (w: Loadout, b: Loadout, actions: Action[], bot: boolean) => JSON.stringify({
    v: 1, r: encodeReplay({ w, b, actions }), names: bot ? ['Pip', 'Gast'] : null,
    me: bot ? 'b' : null, format: 'free', tc: 'none', ...(bot ? { bot: 'pip' } : {}),
  });
  const open = async (size: { width: number; height: number }, game: string) => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: size, hasTouch: true, isMobile: true });
    await ctx.addInitScript((g) => localStorage.setItem('s27:saved', g), game);
    const page = watch(await ctx.newPage(), 'meldung-' + size.width);
    await page.goto(base);
    await page.getByRole('button', { name: /^Partie fortsetzen/ }).click();
    await square(page, 'e2').waitFor();
    return { ctx, page };
  };
  // ganz im ersten Bildschirm und in einer Live-Region, das Brett in voller Breite
  const shown = async (page: Page, text: string) => {
    const line = page.locator('[aria-live="polite"] p', { hasText: text });
    await line.waitFor();
    await settled(page);
    const { width, height } = page.viewportSize()!;
    const box = (await line.boundingBox())!;
    assert.ok(box.y >= 0 && box.y + box.height <= height, `${width}×${height}: „${text}“ nicht im ersten Bildschirm (${Math.round(box.y + box.height)} px)`);
    assert.ok((await page.locator('.board').boundingBox())!.width >= width - 5, `${width}×${height}: Brett nicht in voller Breite`);
  };
  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
    at(`${size.width}×${size.height}: Hinweis`);
    const { ctx, page } = await open(size, saved(white, black, [], false));
    await shown(page, 'Jetzt einsetzbar: Schildträger');
    assert.ok(await page.locator('p.status').isHidden(), 'Statuszeile neben dem Hinweis');
    at(`${size.width}×${size.height}: Karteneinsatz`);
    await page.locator('.a-abil .tile.hero').click();
    await square(page, 'e2').click();
    // Ohne click(): die gewählte Kachel ragt am kurzen Handy unten hinaus, Playwright würde erst die Seite scrollen
    await page.locator('.a-abil .tile.hero').dispatchEvent('click');
    await shown(page, 'Weiß hat Schildträger eingesetzt');
    await shown(page, 'Sein Bauer und seine Nachbarn');
    await ctx.close();
  }
  // Kurzes Handy: Einsatz und eigener Hinweis stehen zugleich an; nur der Einsatz erscheint, sonst rutscht das Brett
  at('360×640: Einsatz und Hinweis zugleich');
  const both = await open({ width: 360, height: 640 }, saved(white, white, [{ t: 'hero', from: e2 }], false));
  await shown(both.page, 'Weiß hat Schildträger eingesetzt');
  await both.page.locator('.a-abil .tile.hero.ready').waitFor();
  await settled(both.page);
  assert.equal(await both.page.locator('.news p').count(), 1, 'zwei Kartenmeldungen am kurzen Handy');
  await both.ctx.close();
  at('gegen Bot');
  const bot = await open({ width: 390, height: 844 }, saved(white, black, [{ t: 'hero', from: e2 }], true));
  await shown(bot.page, 'Pip hat Schildträger eingesetzt');
  await bot.ctx.close();
  at('Spiegelpartie');
  const mirror = await open({ width: 390, height: 844 }, saved(white, white, [], false));
  await shown(mirror.page, 'Jetzt einsetzbar: Schildträger');
  await mirror.ctx.close();
  ok('Kartenmeldung am Handy: Hinweis und gegnerischer Einsatz statt der Statuszeile, auch gegen Bot und in der Spiegelpartie');
});
