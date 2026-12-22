import assert from 'node:assert/strict';
import type { BrowserContext, BrowserContextOptions, Page } from 'playwright';
import { formatName, t } from '../../src/lib/i18n.ts';
import { encodeReplay, REPLAY_HASH_PREFIX } from '../../src/lib/replay.ts';
import { STEP_MS, base, at, browser, ok, section, known, watch, square, settled, shot } from '../smoke-lib.ts';
import { SUPABASE, USER, returning, withOnlineBuild } from '../smoke-online.ts';

// Schmales Fenster, große Browser-Schrift und 400 % Zoom: nichts endet außerhalb des Fensters, das Brett behält seine Größe,
// Tippflächen sind hoch genug.
const tr = t('de');
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const phone = { locale: 'de-DE', serviceWorkers: 'block', hasTouch: true, isMobile: true, reducedMotion: 'reduce' } as const;

/** Neue Seite mit Browser-Schriftgröße `font` (32 = 200 %), nicht Seitenzoom. */
async function open(ctx: BrowserContext, name: string, font: number) {
  const page = watch(await ctx.newPage(), name);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: font, fixed: Math.round(font * 13 / 16) } });
  return page;
}
async function start(opts: BrowserContextOptions, name: string, font = 16) {
  const ctx = await known(opts);
  return { ctx, page: await open(ctx, name, font) };
}

/** Was links oder rechts aus dem Fenster ragt (auch wenn overflow es nur abschneidet) oder als Text nicht in seinen Kasten passt. */
async function inside(page: Page, what: string, shortened = '') {
  at(what);
  await settled(page);
  const bad = await page.evaluate((shortened) => {
    const width = document.documentElement.clientWidth;
    const found: string[] = [];
    const shown = (e: Element) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('.sr, [inert]') && e.getBoundingClientRect().width > 0;
    const say = (e: Element, how: string) => found.push(`${how}: ${e.tagName.toLowerCase()}.${e.classList[0] ?? ''} „${(e.textContent ?? '').trim().slice(0, 30)}“`);
    // Waagrecht scrollbare Leisten dürfen weiterlaufen
    const scrolls = (e: Element) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; return false; };
    for (const e of document.body.querySelectorAll('*')) {
      if (e.closest('svg') && e.tagName !== 'svg') continue;
      if (!shown(e) || (shortened && e.matches(shortened))) continue;
      const r = e.getBoundingClientRect();
      // Blätter (Dialoge) scrollen selbst, dürfen dabei aber auch nicht waagrecht überlaufen
      if ((r.right > width + 0.5 || r.left < -0.5) && !scrolls(e)) say(e, `ragt hinaus (${Math.round(r.left)} bis ${Math.round(r.right)})`);
      const h = e as HTMLElement;
      if (h.clientWidth > 1 && h.scrollWidth > h.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && e.tagName !== 'INPUT') say(e, 'abgeschnitten oder seitlich zu scrollen');
      if (e.matches('button:not(.back-btn)')) {
        const range = document.createRange();
        range.selectNodeContents(e);
        if (range.getBoundingClientRect().width > r.width + 2) say(e, 'Text läuft aus dem Knopf');
      }
    }
    return found.slice(0, 5);
  }, shortened);
  assert.deepEqual(bad, [], what);
}

/** Tippflächen: mindestens 44 px hoch, Brettfelder (durch die Brettbreite begrenzt) mindestens 24 px. */
async function tappable(page: Page, what: string) {
  at(what + ', Tippflächen');
  await settled(page);
  const bad = await page.evaluate(() => [...document.querySelectorAll('button, a[href], select, summary, [role=switch], input:not([type=checkbox])')].flatMap((e) => {
    if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('.sr, [inert]')) return [];
    // Ein Kästchen in seiner Beschriftung trifft man auf der ganzen Zeile
    const r = (e.closest('label') ?? e).getBoundingClientRect();
    if (r.width <= 1) return [];
    // Die Punkte der Bewertungskurve liegen so dicht, dass 44 px benachbarte Züge verdecken würden
    const min = e.matches('.sq, .dot') ? 24 : 44;
    // Ein ::after darf die Tippfläche über das Sichtbare hinaus vergrößern
    const after = getComputedStyle(e, '::after');
    const grows = after.content !== 'none' && after.position === 'absolute';
    const height = Math.max(r.height, (grows && e.clientHeight - parseFloat(after.top) - parseFloat(after.bottom)) || 0);
    const width = Math.max(r.width, (grows && e.clientWidth - parseFloat(after.left) - parseFloat(after.right)) || 0);
    // Punkte der Kurve: auch die Breite zählt erst ab der vergrößerten Fläche
    return height >= min - 0.5 && width >= 23.5 ? [] : [`${Math.round(r.width)}×${Math.round(r.height)} ${e.tagName.toLowerCase()}.${e.classList[0] ?? ''} „${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 25)}“`];
  }).slice(0, 8));
  assert.deepEqual(bad, [], what + ': zu kleine Tippflächen');
}

/** Bildschirme und Dialoge ab der Startseite; `check` läuft auf jedem. */
async function tour(page: Page, check: (what: string) => Promise<void>) {
  await page.goto(base);
  await page.getByRole('button', { name: tr.startMatch, exact: true }).waitFor();
  await check('Startseite');
  await page.locator('.slot.evo').click();
  await page.getByRole('dialog').waitFor();
  await check('Kartenblatt');
  await page.keyboard.press('Escape');
  await page.locator('nav.tabs').getByRole('button', { name: tr.navLearn }).click();
  await check('Menü Lernen');
  await page.keyboard.press('Escape');
  await page.locator('nav.tabs').getByRole('button', { name: tr.navMore }).click();
  await check('Menü Mehr');
  await page.keyboard.press('Escape');
  for (const hash of ['bot', 'local', 'online', 'learn', 'campaign', 'settings', 'puzzles', 'puzzles/rush']) {
    await page.goto(base + '#' + hash);
    await page.locator('main h1').waitFor();
    await check('#' + hash);
  }
  await page.goto(base + '#learn');
  await page.locator('main .row').click();
  await page.getByRole('dialog', { name: tr.rules }).waitFor();
  await check('Regeln');
  const close = await page.getByRole('dialog', { name: tr.rules }).getByRole('button', { name: tr.close }).boundingBox();
  assert.ok(close && close.y >= 0, 'Regeln: „Schließen“ liegt über dem Fenster');
  await page.keyboard.press('Escape');
  await page.goto(base);
  await page.getByRole('button', { name: tr.startMatch, exact: true }).click();
  await square(page, 'e2').waitFor();
  await check('Partie');
  const opp = page.locator('.a-opp .icons');
  if (await opp.isVisible()) {
    await opp.click();
    await page.getByRole('dialog').waitFor();
    await check('Gegnerkarten');
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: tr.gameMenu }).click();
  const sheet = page.getByRole('dialog', { name: tr.gameMenuTitle });
  await sheet.waitFor();
  await check('Partiemenü');
  await sheet.getByRole('button', { name: tr.resign }).click();
  await sheet.getByRole('button', { name: tr.confirmResign }).click();
  await page.getByRole('dialog', { name: tr.resultAria }).waitFor();
  await check('Ergebnis');
  // Abwechselnd wählen: Kartenwahl als eigener Bildschirm
  for (const format of ['draft', 'free'] as const) {
    await page.goto(base + '#local');
    await page.reload();
    await page.getByRole('radio', { name: formatName(format, 'de') }).click();
    await page.locator('.page-actions .btn-primary').click();
    // Der Knopf der Einrichtungsseite ist weg, sobald die Kartenwahl steht
    await page.getByRole('radiogroup', { name: tr.formatLabel }).waitFor({ state: 'detached' });
    await page.locator('.picker-wrap, .draft, main .board').first().waitFor();
    await check('Kartenwahl ' + format);
  }
}

/** Warteraum, Online-Partie und Reaktionen-Menü; `check` läuft auf jedem. */
async function room(ctx: BrowserContext, page: Page, font: number, check: (what: string) => Promise<void>) {
  await page.goto(base + '?net=local#online');
  await page.locator('main .btn-primary').click();
  await page.waitForURL(/#room=/);
  await check('Warteraum');
  const guest = await open(ctx, 'raum-gast', font);
  await guest.goto(await page.locator('input[readonly]').first().inputValue());
  await page.getByRole('button', { name: tr.lobbyMore }).click();
  await page.getByRole('radio', { name: tr.white, exact: true }).click();
  await check('Warteraum mit Gast');
  await page.getByRole('button', { name: tr.startMatch, exact: true }).click();
  await square(page, 'e2').waitFor();
  await check('Online-Partie');
  await page.getByRole('button', { name: tr.emotesLabel, exact: true }).click();
  await check('Reaktionen');
}

await section('Schmales Fenster (320 px)', async () => {
  const { ctx, page } = await start({ ...phone, viewport: { width: 320, height: 568 } }, 'schmal');
  await tour(page, async (what) => { await inside(page, '320 px, ' + what); await tappable(page, '320 px, ' + what); });
  await ctx.close();
});

await section('200 % Schrift bei 390 px', async () => {
  const { ctx, page } = await start({ ...phone, viewport: { width: 390, height: 844 } }, 'grosse-schrift', 32);
  await tour(page, (what) => inside(page, '200 %, ' + what));
  await ctx.close();
});

await section('200 % Schrift im Raum', async () => {
  const { ctx, page } = await start({ ...phone, viewport: { width: 390, height: 844 } }, 'grosse-schrift-raum', 32);
  await room(ctx, page, 32, (what) => inside(page, '200 %, ' + what));
  await ctx.close();
});

await section('Tippflächen quer und im Raum', async () => {
  const { ctx, page } = await start({ ...phone, viewport: { width: 844, height: 390 } }, 'tippen-quer');
  await room(ctx, page, 16, (what) => tappable(page, '844×390, ' + what));
  at('844×390, Bot-Partie');
  await page.goto(base);
  await page.getByRole('button', { name: tr.startMatch, exact: true }).click();
  await square(page, 'e2').waitFor();
  await tappable(page, '844×390, Bot-Partie');
  const chip = page.locator('.opp-flat .chip').first();
  await chip.waitFor();
  assert.ok(await chip.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 3)); }), '844×390: Gegnerkarten abgeschnitten');
  at('844×390, Fokus-Modus');
  await page.keyboard.press('f');
  await page.locator('.focus-exit').waitFor();
  await tappable(page, '844×390, Fokus-Modus');
  await ctx.close();
});

await section('400 % Zoom', async () => {
  // 1280×1024 bei 400 % entspricht 320×256 CSS-px
  const { ctx, page } = await start({ locale: 'de-DE', serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 320, height: 256 } }, 'zoom');
  await page.goto(base);
  await page.getByRole('button', { name: tr.startMatch, exact: true }).click();
  for (const what of ['Partie', 'Rätsel']) {
    at('400 %, ' + what);
    if (what === 'Rätsel') await page.goto(base + '#puzzles/daily');
    await page.locator('.board').waitFor({ state: 'attached' });
    await settled(page);
    const board = await page.locator('.board').boundingBox();
    assert.ok(board && board.width >= 240 && board.height >= 240, `400 %, ${what}: Brett nur ${Math.round(board?.width ?? 0)} px`);
    assert.ok(await page.evaluate(() => document.scrollingElement!.scrollHeight > innerHeight), what + ': Seite scrollt nicht');
    await inside(page, '400 %, ' + what);
  }
  await ctx.close();
});

await section('Tippflächen in der Analyse', async () => {
  const { ctx, page } = await start({ ...phone, viewport: { width: 390, height: 844 } }, 'tippen-analyse');
  // Held eingesetzt und Dame eingestellt: die Kurve hat Kartenmarken, Fehlerpunkte und Schlüsselmomente
  const none = { evo: null, hero: null, champ: null };
  const mv = (u: string) => ({ t: 'move' as const, from: sq(u.slice(0, 2)), to: sq(u.slice(2)) });
  const token = encodeReplay({
    w: { ...none, hero: 'r' }, b: none,
    actions: [{ t: 'hero', from: sq('a1') }, mv('e7e5'), mv('e2e4'), mv('b8c6'), mv('d1h5'), mv('g8f6'), mv('h5e5'), mv('c6e5'), mv('b1c3'), mv('f8c5')],
  });
  await page.goto(base + REPLAY_HASH_PREFIX + token);
  await page.locator('.ana .moments button').first().waitFor();
  for (const what of ['.play', '.dot', '.mchip']) assert.ok(await page.locator('.ana ' + what).count(), 'Analyse ohne ' + what);
  await inside(page, '390 px, Analyse', '.moves'); // die Zugliste ist hier eine waagrechte Leiste
  await tappable(page, '390 px, Analyse');
  await shot(page, 'analyse-tippen');
  await ctx.close();
});

await section('Tippflächen im Kontofenster', () => withOnlineBuild(async (online) => {
  for (const signedIn of [false, true]) {
    const ctx = await browser.newContext({ ...phone, viewport: { width: 320, height: 568 } });
    ctx.setDefaultTimeout(STEP_MS);
    await returning(ctx, signedIn);
    await ctx.route(SUPABASE + '/**', (route) => route.fulfill({
      json: route.request().url().includes('/rest/v1/profiles') ? { id: USER.id, name: 'Anna', rating: 1200, rd: 350, games: 0, wins: 0, draws: 0, losses: 0 } : null,
    }));
    const page = watch(await ctx.newPage(), 'konto-tippen');
    await page.goto(online);
    await page.locator('header.top .acct').click();
    const dialog = page.locator('.panel[role=dialog]');
    await dialog.waitFor();
    if (!signedIn) await dialog.getByRole('tab', { name: tr.accSignIn }).click();
    else await dialog.getByRole('button', { name: tr.accDelete }).waitFor();
    const what = '320 px, Konto ' + (signedIn ? 'angemeldet' : 'abgemeldet');
    await inside(page, what, '.acct, .acct .lbl');
    await tappable(page, what);
    await shot(page, signedIn ? 'konto-angemeldet' : 'konto-anmelden');
    if (signedIn) {
      await dialog.getByRole('button', { name: tr.accDelete }).click();
      await tappable(page, what + ', Löschen');
    }
    await ctx.close();
  }
}));

// Der Kontoknopf erscheint nur im Build mit Konto-Dienst
await section('Kontoknopf mit breitem Namen', () => withOnlineBuild(async (online) => {
  const ctx = await browser.newContext({ ...phone, viewport: { width: 844, height: 390 } });
  ctx.setDefaultTimeout(STEP_MS);
  await returning(ctx, true);
  await ctx.route(SUPABASE + '/**', (route) => route.fulfill({
    json: route.request().url().includes('/rest/v1/profiles') ? { id: USER.id, name: 'W'.repeat(20), rating: 1200, rd: 350, games: 0, wins: 0, draws: 0, losses: 0 } : null,
  }));
  const page = watch(await ctx.newPage(), 'breiter-name');
  await page.goto(online);
  await page.locator('header.top').getByRole('button', { name: /1200/ }).waitFor();
  await page.getByRole('button', { name: tr.startMatch, exact: true }).click();
  await square(page, 'e2').waitFor();
  // Ein so breiter Name wird mit „…“ gekürzt, aber innerhalb des Fensters
  await inside(page, '844×390, Partie', '.acct, .acct .lbl, .name');
  await page.locator('header.top').getByRole('button', { name: tr.rules }).waitFor();
  const header = await page.locator('header.top').boundingBox();
  assert.ok(header && header.height < 70, 'Kopfzeile bricht um: ' + header?.height);
  await ctx.close();
}));
ok('Schmal, große Schrift, Zoom: alles im Fenster, Brett mindestens 240 px, Tippflächen groß genug');
