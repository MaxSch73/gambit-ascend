import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { t } from '../../src/lib/i18n.ts';
import { base, at, ok, section, known, newContext, watch, square, move, settled } from '../smoke-lib.ts';

// Kleine Handys, hoch und quer: Reaktionen, Ergebnisdialog, Kartenwahl und Zugliste liegen im Bild oder lassen sich scrollen.
const tr = t('de');
const SIZES = [[360, 640], [844, 390]] as const;
const phone = { locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true } as const;

/** Der Kasten liegt ganz im Fenster und wird von keinem Vorfahren beschnitten; was er nicht zeigt, lässt sich in ihm scrollen. */
async function inView(box: Locator, what: string) {
  await box.waitFor();
  await settled(box.page());
  const bad = await box.evaluate((el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return `ragt aus dem Fenster (${Math.round(r.left)}, ${Math.round(r.top)} bis ${Math.round(r.right)}, ${Math.round(r.bottom)})`;
    const corners = [[r.left + 6, r.top + 6], [r.right - 6, r.top + 6], [r.left + 6, r.bottom - 6], [r.right - 6, r.bottom - 6]];
    if (!corners.every(([x, y]) => el.contains(document.elementFromPoint(x, y)))) return 'ist beschnitten oder verdeckt';
    if (el.scrollWidth > el.clientWidth) return 'ist breiter als sein Kasten';
    if (el.scrollHeight > el.clientHeight + 1 && !/auto|scroll/.test(getComputedStyle(el).overflowY)) return 'lässt sich nicht scrollen';
    return null;
  });
  assert.equal(bad, null, `${what}: ${bad}`);
}

await section('Reaktionen, Ergebnis und Zugliste auf kleinen Handys', async () => {
  const ctx = await known(phone);
  const host = watch(await ctx.newPage(), 'dialoge-host');
  await host.goto(base + '?net=local#online');
  await host.getByRole('button', { name: 'Raum erstellen' }).click();
  await host.waitForURL(/#room=/);
  const guest = watch(await ctx.newPage(), 'dialoge-gast');
  await guest.goto(await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue());
  await host.getByRole('button', { name: 'Weitere Optionen' }).click();
  await host.getByRole('radio', { name: 'Weiß' }).click();
  await host.getByRole('button', { name: 'Partie starten' }).click();
  await square(host, 'e2').waitFor();
  await square(guest, 'e7').waitFor();
  await move(host, 'e2', 'e4');
  await guest.getByRole('button', { name: 'e4', exact: true }).waitFor();
  await move(guest, 'e7', 'e5');
  await host.getByRole('button', { name: 'e5', exact: true }).waitFor();

  for (const [width, height] of SIZES) {
    const size = `${width}×${height}`;
    at(size + ', Reaktionen');
    await host.setViewportSize({ width, height });
    await host.getByRole('button', { name: tr.emotesLabel, exact: true }).click();
    const menu = host.getByRole('dialog', { name: tr.emotesLabel });
    await inView(menu, size + ', Reaktionen-Menü');
    await host.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
  }

  at('844×390, Blätterknöpfe der Zugliste');
  const nav = host.locator('.movelist .nb:visible');
  assert.ok(await nav.count() >= 2, 'keine Blätterknöpfe');
  for (const b of await nav.all()) {
    const hit = await b.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 3)) && el.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 3)); });
    assert.ok(hit, `844×390: Blätterknopf „${await b.getAttribute('aria-label')}“ verdeckt oder abgeschnitten`);
  }
  await host.getByRole('button', { name: tr.navPrevAria }).click();
  await host.getByRole('button', { name: tr.toLive }).waitFor();
  await ctx.close();
});

await section('Ergebnisdialog auf kleinen Handys', async () => {
  // Die erste Partie hat den höchsten Ergebnisdialog
  const ctx = await newContext(phone);
  const page = watch(await ctx.newPage(), 'dialoge-ergebnis');
  await page.goto(base);
  await page.getByRole('button', { name: 'Erste Partie' }).click();
  await square(page, 'e2').waitFor();
  await page.getByRole('button', { name: '⋯ Partie' }).click();
  const sheet = page.getByRole('dialog', { name: 'Partie' });
  await sheet.getByRole('button', { name: tr.resign }).click();
  await sheet.getByRole('button', { name: tr.confirmResign }).click();
  const result = page.getByRole('dialog', { name: tr.resultAria });
  for (const [width, height] of SIZES) {
    const size = `${width}×${height}`;
    at(size);
    await page.setViewportSize({ width, height });
    await inView(result, size + ', Ergebnisdialog');
  }
  await ctx.close();
});

await section('Kartenwahl am Handy', async () => {
  const ctx = await known(phone);
  const page = watch(await ctx.newPage(), 'dialoge-karten');
  await page.goto(base);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const slot of ['evo', 'hero', 'champ']) {
      at(`${width}×${height}, Platz ${slot}`);
      await page.locator('.slot.' + slot).click();
      const sheet = page.getByRole('dialog', { name: tr.homeCardsName });
      const first = sheet.getByRole('radio').first();
      await first.waitFor();
      await settled(page);
      const seen = await first.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 3)); });
      assert.ok(seen, `${width}×${height}, Platz ${slot}: erste Karte nicht sichtbar`);
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'detached' });
    }
  }
  ok('Kleine Handys: Reaktionen, Ergebnis, Kartenwahl und Zugliste hoch und quer');
  await ctx.close();
});
