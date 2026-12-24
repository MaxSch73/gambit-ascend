import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { evoChargingText, forfeitCountdownText, t } from '../../src/lib/i18n.ts';
import { at, base, known, move, ok, section, settled, shot, square, watch } from '../smoke-lib.ts';

// Partiebildschirm am Handy: Einstellungen-Symbol, Kopfzeile, Übergabe-Dialog, Trennungstext, Ergebnistabelle mit langen Namen.
const WIDE = 'W'.repeat(20);
const WIDTHS = [360, 390];

/** Kopfzeile bleibt eine Zeile im Fenster, das Einstellungen-Symbol ist mindestens 44×44 px. */
async function header(page: Page, what: string) {
  await settled(page);
  const bad = await page.locator('header.top').evaluate((el) => {
    const found: string[] = [];
    const items = [...el.querySelectorAll('.logo, .conn, .tools button')].filter((e) => e.checkVisibility());
    const mid = items.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    if (Math.max(...mid) - Math.min(...mid) > 8) found.push('bricht um');
    if (items.some((e) => e.getBoundingClientRect().right > innerWidth + 0.5) || document.documentElement.scrollWidth > innerWidth) found.push('läuft über');
    const s = el.querySelector('.nm-btn')!.getBoundingClientRect();
    if (s.width < 43.5 || s.height < 43.5) found.push(`Einstellungen ${s.width}×${s.height}`);
    return found;
  });
  assert.deepEqual(bad, [], what);
}

for (const lang of ['de', 'en'] as const) {
  const tr = t(lang);
  await section('Partiebildschirm am Handy, ' + lang, async () => {
    const ctx = await known({ locale: lang === 'de' ? 'de-DE' : 'en-US', serviceWorkers: 'block', viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(`localStorage.setItem('s27:name', '${WIDE}')`);
    const host = watch(await ctx.newPage(), 'partie-host');
    await host.goto(base + '?net=local#online');
    await host.getByRole('button', { name: tr.onlineCreate }).click();
    await host.waitForURL(/#room=/);
    const guest = watch(await ctx.newPage(), 'partie-gast');
    // zwei verschiedene Namen: bei gleichen zeigt die Partie „Weiß“ und „Schwarz“
    await guest.addInitScript(`localStorage.setItem('s27:name', '${'M'.repeat(20)}')`);
    await guest.goto(await host.getByRole('textbox', { name: tr.inviteLinkAria, exact: true }).inputValue());
    await host.getByRole('button', { name: tr.lobbyMore }).click();
    await host.getByRole('radio', { name: tr.white, exact: true }).click();
    await host.getByRole('button', { name: tr.startMatch }).click();
    await square(host, 'e2').waitFor();
    await square(guest, 'e7').waitFor();
    await move(host, 'e2', 'e4');
    await guest.getByRole('button', { name: 'e4', exact: true }).waitFor();

    for (const width of WIDTHS) {
      at(`${width} px, Kopfzeile`);
      await host.setViewportSize({ width, height: 740 });
      await header(host, `${lang} ${width} px`);
      await shot(host, `kopfzeile-${lang}-${width}`);
    }
    await host.setViewportSize({ width: 360, height: 740 });

    at('Ladung der Evolution');
    const evo = host.locator('.bar .tile.evo');
    await evo.click();
    await host.locator('.aim.evo', { hasText: evoChargingText(0, 4, lang) }).waitFor();
    await shot(host, `ladung-${lang}`);
    await evo.click();

    at('Übergabe-Dialog');
    await host.getByRole('button', { name: tr.gameMenu }).click();
    await host.getByRole('button', { name: tr.handoverBtn }).click();
    const dialog = host.getByRole('dialog', { name: tr.handoverBtn });
    await dialog.waitFor();
    await host.waitForFunction(() => document.activeElement?.matches('.handover .btn-primary'));
    await shot(host, `uebergabe-${lang}`);
    // Außerhalb des Dialogs nimmt nichts den Fokus an; am Ende der Reihe geht er höchstens an den Browser (body)
    const inside = () => host.evaluate(() => !!document.activeElement?.closest('.handover') || document.activeElement === document.body);
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await host.keyboard.press(key);
      assert.ok(await inside(), `${key}: Fokus verlässt den Übergabe-Dialog`);
    }
    await host.evaluate(() => document.querySelector<HTMLElement>('.menu-open')!.focus());
    assert.ok(await inside(), 'Fokus lässt sich hinter den Übergabe-Dialog setzen');
    await host.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await host.waitForFunction(() => document.activeElement?.matches('.menu-open'));

    at('Trennung');
    await guest.close();
    const gone = host.locator('p.warn');
    await gone.waitFor();
    assert.match((await gone.textContent())!.trim(), new RegExp('^' + forfeitCountdownText(0, lang).replace('0', '\\d+') + '$'));
    await shot(host, `trennung-${lang}`);

    at('Ergebnistabelle');
    await host.getByRole('button', { name: tr.gameMenu }).click();
    const sheet = host.getByRole('dialog', { name: tr.gameMenuTitle });
    await sheet.getByRole('button', { name: tr.resign }).click();
    await sheet.getByRole('button', { name: tr.confirmResign }).click();
    const result = host.getByRole('dialog', { name: tr.resultAria });
    for (const width of WIDTHS) {
      await host.setViewportSize({ width, height: 740 });
      await result.waitFor();
      await settled(host);
      const cut = await result.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const cells = [...el.querySelectorAll('.card-stats :is(th, td)')];
        const out = cells.filter((c) => { const r = c.getBoundingClientRect(); return r.left < box.left || r.right > box.right; }).length;
        return { out, scrolls: el.scrollWidth > el.clientWidth };
      });
      assert.equal(await result.locator('.card-stats thead th').filter({ hasText: WIDE }).count(), 1, 'langer Name fehlt in der Tabelle');
      assert.deepEqual({ out: cut.out, scrolls: cut.scrolls }, { out: 0, scrolls: false }, `${lang} ${width} px: Ergebnistabelle abgeschnitten`);
      await shot(host, `ergebnis-${lang}-${width}`);
    }
    ok(`Partiebildschirm am Handy (${lang})`);
    await ctx.close();
  });
}
