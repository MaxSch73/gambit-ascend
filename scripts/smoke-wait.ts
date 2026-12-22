// Smoke-Test der Wartezustände: leerer Raum, voller Raum, Warteschlange.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, BrowserContext, BrowserContextOptions, Locator, Page } from 'playwright';
import { build, preview } from 'vite';
import { t } from '../src/lib/i18n.ts';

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

/** Ein Kontext teilt sich localStorage und Web Locks (nötig für ?net=local): Diese Seite bekommt eigene Schlüssel und Sperren
 *  wie ein eigenes Gerät, `shared` bleibt gemeinsam. */
export const ownStorage = (page: Page, prefix: string, shared = '') => page.addInitScript(`const lock = LockManager.prototype.request;
LockManager.prototype.request = function (name, ...a) { return lock.call(this, '${prefix}:' + name, ...a); };
for (const f of ['getItem', 'setItem', 'removeItem']) {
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

/** Die Warteschlange ist pausiert (src/lib/rankedOpen.ts): eigener Build mit offenem Schalter und erfundenem Supabase.
 *  Derselbe Build dient dem Kontopanel, das es nur mit Supabase gibt. */
export async function smokeQueue(browser: Browser, watch: (page: Page, name: string) => Page, stepMs: number, at: (what: string) => void) {
  const tr = t('de');
  const dir = mkdtempSync(join(tmpdir(), 'ga-queue-'));
  const env = { VITE_SUPABASE_URL: 'https://smoke.supabase.co', VITE_SUPABASE_ANON_KEY: 'smoke' };
  const before = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  try {
    at('Build mit offener Warteschlange');
    let opened = false;
    await build({
      logLevel: 'error',
      build: { outDir: dir, emptyOutDir: true },
      plugins: [{
        name: 'ranked-open', enforce: 'pre',
        transform(code, id) {
          if (!id.endsWith('/src/lib/rankedOpen.ts')) return;
          opened = true;
          return code.replace('= false', '= true');
        },
      }],
    });
    assert.ok(opened, 'Schalter der Warteschlange nicht gefunden');
    const server = await preview({ build: { outDir: dir }, preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false }, logLevel: 'warn' });
    const ctx = await browser.newContext(PHONE);
    try {
      ctx.setDefaultTimeout(stepMs);
      const user = { id: '00000000-0000-4000-8000-000000000001', email: 'smoke@example.com', aud: 'authenticated', role: 'authenticated' };
      await ctx.addInitScript(`localStorage.setItem('s27:onboarding', '{"v":1,"skipped":true}');
        localStorage.setItem('sb-smoke-auth-token', JSON.stringify({ access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 1e9, expires_at: 4e9, user: ${JSON.stringify(user)} }));`);
      let fail = true;
      let name = 'Smoke', namePending = false;
      await ctx.route('https://smoke.supabase.co/**', (route) => {
        const url = route.request().url();
        if (url.includes('/rpc/join_queue') && fail) return route.fulfill({ status: 500, json: { message: 'x' } });
        if (url.includes('/rpc/name_pending')) return route.fulfill({ json: namePending });
        if (url.includes('/rest/v1/profiles')) return route.fulfill({ json: { id: user.id, name, rating: 1500, rd: 350, games: 0, wins: 0, draws: 0, losses: 0 } });
        return route.fulfill({ json: null });
      });
      const page = watch(await ctx.newPage(), 'queue');
      await page.clock.install();
      await page.goto(`http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}/#ranked`);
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
      await page.close();

      // 20 breite Zeichen, die längste erlaubte Länge ohne Umbruchstelle; Kennzahlen, Namenswahl und Knöpfe bleiben erreichbar
      name = 'W'.repeat(20);
      for (const pick of [false, true]) {
        namePending = pick;
        for (const [width, height] of [[360, 640], [844, 390]]) {
          const where = `Kontopanel${pick ? ' mit Namenswahl' : ''} bei ${width}×${height}`;
          at(where);
          const account = watch(await ctx.newPage(), 'account');
          await account.setViewportSize({ width, height });
          await account.goto(`http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}/`);
          const panel = account.locator('.panel[role=dialog]');
          if (!pick) await account.locator('header.top .acct').click(); // die Namenswahl öffnet von selbst
          await panel.getByText(name).first().waitFor();
          const bad = await panel.evaluate((el: HTMLElement) => {
            const r = el.getBoundingClientRect();
            if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return 'ragt aus dem Fenster';
            if (el.scrollWidth > el.clientWidth) return `läuft seitlich über (${el.scrollWidth} statt ${el.clientWidth})`;
            for (const c of el.querySelectorAll<HTMLElement>('button, input')) {
              c.scrollIntoView({ block: 'nearest' });
              const b = c.getBoundingClientRect();
              if (!c.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))) return 'nicht erreichbar: ' + (c.textContent || c.id || c.className);
            }
            return null;
          });
          assert.equal(bad, null, `${where}: ${bad}`);
          await account.close();
        }
      }
    } finally {
      await ctx.close();
      await server.close();
    }
  } finally {
    for (const [k, v] of before) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    rmSync(dir, { recursive: true, force: true });
  }
}
