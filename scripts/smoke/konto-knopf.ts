import assert from 'node:assert/strict';
import { t } from '../../src/lib/i18n.ts';
import { STEP_MS, at, browser, ok, section, shot, watch } from '../smoke-lib.ts';
import { SUPABASE, USER, returning, withOnlineBuild } from '../smoke-online.ts';

// Konto-Knopf am Handy: Symbol vor der Zahl, ganzer Name für Screenreader; „vorläufig“ nur bei vorläufiger Wertung (Kopf, Konto-Fenster, Bot-Wahl).
await section('Konto-Knopf', () => withOnlineBuild(async (base) => {
  for (const lang of ['de', 'en'] as const) for (const provisional of [true, false]) {
    const tr = t(lang), what = lang + (provisional ? '-vorlaeufig' : '-sicher');
    at(what);
    const ctx = await browser.newContext({ locale: lang === 'de' ? 'de-DE' : 'en-US', serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    ctx.setDefaultTimeout(STEP_MS);
    await returning(ctx, true);
    const rd = provisional ? 350 : 50;
    await ctx.addInitScript(`localStorage.setItem('s27:botElo', '{"rating":1400,"rd":${rd},"vol":0.06,"games":30}')`);
    await ctx.route(SUPABASE + '/**', (route) => route.fulfill({
      json: route.request().url().includes('/rest/v1/profiles') ? { id: USER.id, name: 'Anna', rating: 1200, rd, games: 30, wins: 10, draws: 10, losses: 10 } : null,
    }));
    const page = watch(await ctx.newPage(), 'konto-knopf');
    const tip = provisional ? tr.ratingProvisional : null;
    await page.goto(base + '#bot');
    const bot = page.locator('main .rating b');
    await bot.waitFor();
    assert.equal(await bot.getAttribute('title'), tip, what + ': Tooltip bei der Bot-Wahl');

    const acct = page.locator('header.top .acct');
    const label = (lang === 'de' ? 'Konto: Anna, Wertung 1200' : 'Account: Anna, score 1200') + (provisional ? ', ' + tr.ratingProvisionalWord : '');
    await page.locator('header.top').getByRole('button', { name: label, exact: true }).waitFor();
    assert.equal(await acct.locator('b').getAttribute('title'), tip, what + ': Tooltip im Kopf');
    const icon = await acct.locator('.ico').boundingBox(), num = await acct.locator('b').boundingBox();
    assert.ok(icon && num && icon.width > 0 && icon.x + icon.width <= num.x, what + ': kein Konto-Symbol vor der Zahl');
    await shot(page, 'kopf-' + what);

    await acct.click();
    const rating = page.getByRole('dialog').locator('.stats b').first();
    await rating.waitFor();
    assert.equal(await rating.getAttribute('title'), tip, what + ': Tooltip im Konto-Fenster');
    await shot(page, 'konto-' + what);

    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 720 });
    assert.equal(await acct.locator('.ico').isVisible(), false, what + ': Symbol nur am Handy');
    await ctx.close();
  }
}));
ok('Konto-Knopf: Symbol und Ansage am Handy, „vorläufig“ nur bei vorläufiger Wertung');
