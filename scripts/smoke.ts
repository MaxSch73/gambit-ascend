// Smoke-Test im echten Browser gegen den fertigen Build: Bot-Partie und Online-Partie in zwei Tabs (`?net=local`).
// Aufruf nach `npm run build`: `npm run smoke` (anderer Build-Ordner: `npm run smoke -- .claude/dist-x`).
// Nutzt das installierte Chrome (auf GitHub-Runnern vorhanden), lädt also keinen Browser herunter.
import assert from 'node:assert/strict';
import { chromium, type Page } from 'playwright';
import { preview } from 'vite';

const outDir = process.argv[2] ?? 'dist';
const server = await preview({ build: { outDir }, preview: { port: 4299, strictPort: true, open: false }, logLevel: 'warn' });
const base = 'http://localhost:4299/';
const browser = await chromium.launch({ channel: 'chrome' });
const errors: string[] = [];

function watch(page: Page, name: string) {
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  // CSP-Verstöße (Meta-Tag aus vite.config.ts) landen als Konsolenfehler
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  return page;
}
const square = (page: Page, name: string) => page.locator(`.board [aria-label^="${name}"]`);
const boardText = (page: Page) =>
  page.locator('.board [aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join('|'));

async function move(page: Page, from: string, to: string) {
  await square(page, from).click();
  await square(page, to).click();
}

try {
  // Bot-Partie: e2-e4, danach muss der Bot antworten (Brett ändert sich ein zweites Mal)
  {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block' });
    const page = watch(await ctx.newPage(), 'bot');
    await page.goto(base);
    await page.getByRole('button', { name: 'Partie starten' }).click(); // Startseite: Bot vorgewählt, Karten Standardauswahl, zwei Klicks genügen
    await square(page, 'e2').waitFor();
    const before = await boardText(page);
    await move(page, 'e2', 'e4');
    await page.waitForFunction(() => document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label')?.includes(','));
    const afterMine = await boardText(page);
    assert.notEqual(afterMine, before, 'eigener Zug kam nicht aufs Brett');
    await page.waitForFunction((prev) => [...document.querySelectorAll('.board [aria-label]')].map((e) => e.getAttribute('aria-label')).join('|') !== prev, afterMine, { timeout: 15_000 });
    console.log('ok Bot-Partie: Zug und Antwort');
    await ctx.close();
  }

  // Handy 375x812: Bot, Bedenkzeit und Start ohne Scrollen sichtbar (nicht von Tab-Leiste verdeckt), Bot-Partie startet von dort
  {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const page = watch(await ctx.newPage(), 'mobile-home');
    await page.goto(base);
    const start = page.getByRole('button', { name: 'Partie starten' });
    await start.waitFor();
    await page.waitForTimeout(1200); // Auftrittsanimation
    for (const [what, loc] of [
      ['Bot-Wahl', page.getByRole('radio', { name: /Kasimir/ })],
      ['Bedenkzeit', page.getByRole('radio', { name: '10+0' })],
      ['Start', start],
    ] as const) {
      const box = await loc.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= 812, `${what} nicht im Viewport`);
      const top = await loc.evaluate((el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && el.contains(hit); });
      assert.ok(top, `${what} verdeckt`);
    }
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    assert.equal(await page.getByRole('heading', { name: 'Evolution, Held, Champion' }).count(), 0, 'Kartenfächer gehört nach Lernen');
    assert.ok(await page.getByRole('region', { name: /Einführung|startklar/i }).count() > 0 || await page.locator('.hub').count() > 0, 'Einführung fehlt unter dem Start');
    await start.click();
    await square(page, 'e2').waitFor();
    console.log('ok Handy-Startseite: Bot, Zeit, Start ohne Scrollen, Partie startet');
    await ctx.close();
  }

  // Online in zwei Tabs: Gastgeber öffnet Raum, Gast tritt per Link bei, Weiß zieht, Schwarz sieht den Zug
  {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block' });
    const host = watch(await ctx.newPage(), 'host');
    await host.goto(base + '?net=local#online'); // Online-Zwischenseite (auf der Startseite nur mobil und im Spielen-Menü verlinkt)
    await host.getByRole('button', { name: 'Raum erstellen' }).click();
    await host.waitForURL(/#room=/);
    const link = await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
    const guest = watch(await ctx.newPage(), 'guest');
    await guest.goto(link);
    const start = host.getByRole('button', { name: 'Als Weiß starten' });
    await start.waitFor();
    await host.waitForFunction(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Als Weiß starten');
      return b && !(b as HTMLButtonElement).disabled;
    }, null, { timeout: 15_000 });
    await start.click();
    await square(host, 'e2').waitFor();
    await square(guest, 'e7').waitFor();
    await move(host, 'e2', 'e4');
    await guest.waitForFunction(() => document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 10_000 });
    console.log('ok Online-Partie in zwei Tabs: Zug kommt beim Gast an');

    // Zuschauer: dritter Tab per #watch=<raum>, sieht den Stand und den nächsten Zug; Spieler sehen die Zahl
    const code = new URL(link).hash.match(/room=([a-z0-9]+)/)![1];
    const watcher = watch(await ctx.newPage(), 'watch');
    await watcher.goto(base + '?net=local#watch=' + code);
    await watcher.waitForFunction(() => document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 15_000 });
    await host.getByText('1 schaut zu').waitFor({ timeout: 10_000 });
    await guest.getByText('1 schaut zu').waitFor({ timeout: 10_000 });
    await move(guest, 'e7', 'e5');
    await watcher.waitForFunction(() => document.querySelector('.board [aria-label^="e5"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 10_000 });
    const before = await boardText(watcher);
    await move(watcher, 'g1', 'f3'); // Zuschauer kann nicht ziehen
    await watcher.waitForTimeout(300);
    assert.equal(await boardText(watcher), before, 'Zuschauer darf nicht ziehen');
    console.log('ok Zuschauer: sieht Züge, kann nicht ziehen, Spieler sehen die Zahl');
    await ctx.close();
  }

  // Grundkurs: Lernen-Seite verlinkt ihn, erste Aufgabe lösen (e2-e4), Fortschritt wird gespeichert
  {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block' });
    const page = watch(await ctx.newPage(), 'basics');
    await page.goto(base + '#learn');
    await page.getByRole('link', { name: /Grundkurs/ }).first().click();
    await page.waitForURL(/#puzzles\/basics/);
    await page.getByRole('button', { name: 'Ausprobieren' }).click();
    await square(page, 'e2').waitFor();
    await move(page, 'e2', 'e4');
    await page.waitForFunction(() => (localStorage.getItem('s27:basics') ?? '').includes('basics-pieces-pawn'), null, { timeout: 10_000 });
    console.log('ok Grundkurs: Aufgabe gelöst und gespeichert');
    await ctx.close();
  }

  // Rangliste: scheitert die Abfrage, erscheinen Fehlertext und „Erneut versuchen“ (auch ohne VITE_SUPABASE_* im Build: dann scheitert schon der Client)
  {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block' });
    const page = watch(await ctx.newPage(), 'leaderboard');
    await page.route('**/rest/v1/rpc/leaderboard*', (r) => r.abort());
    await page.goto(base + '#leaderboard');
    await page.getByRole('alert').filter({ hasText: 'konnte nicht geladen werden' }).waitFor({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await page.getByRole('alert').filter({ hasText: 'konnte nicht geladen werden' }).waitFor({ timeout: 10_000 });
    console.log('ok Rangliste: Fehlerfall zeigt Hinweis und Erneut versuchen');
    await ctx.close();
  }

  assert.deepEqual(errors, [], 'Fehler in der Seite');
  console.log('\nSmoke-Test ok');
} finally {
  await browser.close();
  await server.close();
}
