// Smoke-Test der Wartezustände: leerer Raum, voller Raum, Warteschlange.
import assert from 'node:assert/strict';
import type { Browser, BrowserContext, BrowserContextOptions, Locator, Page } from 'playwright';
import { t } from '../src/lib/i18n.ts';
import { SUPABASE, USER, returning, withOnlineBuild } from './smoke-online.ts';

// Reduzierte Bewegung: Federt ein Knopf nach dem Klick noch zurück, wiederholt Playwright den nächsten Klick und scrollt dabei selbst.
const PHONE = { locale: 'de-DE', serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true } as const;

/** Sichtbar heißt: ganz im Fenster, nicht verdeckt und ohne dass gescrollt wurde. */
async function onScreen(page: Page, target: Locator, what: string) {
  await target.waitFor();
  const seen = await target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  });
  assert.ok(seen, what + ' ist bei 375×740 nicht sichtbar');
  assert.equal(await page.evaluate(() => scrollY), 0, what + ': Seite musste scrollen');
}

/** Ein Kontext teilt sich localStorage (nötig für ?net=local): Diese Seite bekommt eigene Schlüssel wie ein eigenes Gerät,
 *  `shared` bleibt gemeinsam. */
export const ownStorage = (page: Page, prefix: string, shared = '') => page.addInitScript(`for (const f of ['getItem', 'setItem', 'removeItem']) {
  const real = Storage.prototype[f];
  Storage.prototype[f] = function (k, ...a) { return real.call(this, this === localStorage && k.startsWith('s27:') && k !== '${shared}' ? '${prefix}:' + k : k, ...a); };
}`);

export async function smokeRoom(base: string, known: (o: BrowserContextOptions) => Promise<BrowserContext>, watch: (page: Page, name: string) => Page, at: (what: string) => void) {
  const tr = t('de');
  const ctx = await known(PHONE);
  // ?net=local braucht einen gemeinsamen Kontext; Gäste bekommen eigene Speicherschlüssel wie auf eigenen Geräten
  const open = async (name: string, url: string, clock = false) => {
    const page = watch(await ctx.newPage(), name);
    await ownStorage(page, name, 's27:onboarding');
    if (clock) await page.clock.install();
    await page.goto(url);
    return page;
  };

  at('Gast in leerem Raum');
  const lonely = await open('allein', base + '?net=local#room=zzzzzz', true);
  await lonely.getByText(tr.connConnecting).first().waitFor();
  const bot = lonely.getByRole('link', { name: tr.waitPlayBot });
  assert.equal(await bot.count(), 0, 'Ausweg schon vor Ablauf der Frist');
  await lonely.clock.fastForward(10_000);
  await onScreen(lonely, lonely.getByText(tr.guestAlone), 'Erklärung für den Gast');
  await onScreen(lonely, bot, '„Gegen den Bot spielen“');
  await bot.click();
  await lonely.waitForURL(/#bot$/);
  await lonely.close();

  at('dritte Person');
  const host = await open('host', base + '?net=local#online');
  await host.getByRole('button', { name: 'Raum erstellen' }).click();
  await host.waitForURL(/#room=/);
  const link = await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
  await open('gast', link);
  const start = host.getByRole('button', { name: 'Partie starten' });
  await start.click();
  await host.locator('.board').waitFor();
  const third = await open('dritte', link);
  await onScreen(third, third.getByRole('alert').filter({ hasText: tr.errRoomBusy }), '„Raum ist voll“');
  const toWatch = third.getByRole('link', { name: tr.waitWatch });
  await onScreen(third, toWatch, '„Zuschauen“');
  await toWatch.click();
  await third.locator('.board').waitFor();
  await ctx.close();
}

/** Die Warteschlange ist pausiert (src/lib/rankedOpen.ts): eigener Build mit offenem Schalter. */
export async function smokeQueue(browser: Browser, watch: (page: Page, name: string) => Page, stepMs: number, at: (what: string) => void) {
  const tr = t('de');
  let opened = false;
  at('Build mit offener Warteschlange');
  await withOnlineBuild(async (base) => {
    assert.ok(opened, 'Schalter der Warteschlange nicht gefunden');
    const ctx = await browser.newContext(PHONE);
    try {
      ctx.setDefaultTimeout(stepMs);
      await returning(ctx, true);
      let fail = true;
      await ctx.route(SUPABASE + '/**', (route) => {
        const url = route.request().url();
        if (url.includes('/rpc/join_queue') && fail) return route.fulfill({ status: 500, json: { message: 'x' } });
        if (url.includes('/rest/v1/profiles')) return route.fulfill({ json: { id: USER.id, name: 'Smoke', rating: 1500, rd: 350, games: 0, wins: 0, draws: 0, losses: 0 } });
        return route.fulfill({ json: null });
      });
      const page = watch(await ctx.newPage(), 'queue');
      await page.clock.install();
      await page.goto(base + '#ranked');
      const search = page.getByRole('button', { name: tr.rankedSearch });

      at('Fehler der Warteschlange');
      await search.click();
      await onScreen(page, page.getByRole('alert'), 'Fehler der Warteschlange');

      at('Suchstatus');
      fail = false;
      await search.click();
      const status = page.getByRole('status').filter({ hasText: tr.rankedSearching });
      await onScreen(page, status, 'Suchstatus');
      const bot = page.getByRole('link', { name: tr.waitPlayBot });
      assert.equal(await bot.count(), 0, 'Ausweg schon vor 30 s');
      await page.clock.fastForward(30_000);
      await onScreen(page, page.getByText(tr.queueLong), 'Hinweis nach 30 s');
      await onScreen(page, bot, 'Ausweg nach 30 s');
      await bot.click();
      await page.waitForURL(/#bot$/);
    } finally {
      await ctx.close();
    }
  }, [{
    name: 'ranked-open', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/src/lib/rankedOpen.ts')) return;
      opened = true;
      return code.replace('= false', '= true');
    },
  }]);
}
