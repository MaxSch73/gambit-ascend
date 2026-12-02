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

  // Online in zwei Tabs: Gastgeber öffnet Raum, Gast tritt per Link bei, Weiß zieht, Schwarz sieht den Zug
  {
    const ctx = await browser.newContext({ locale: 'de-DE', serviceWorkers: 'block' });
    const host = watch(await ctx.newPage(), 'host');
    await host.goto(base + '?net=local#online'); // Online-Zwischenseite (auf der Startseite nur mobil und im Spielen-Menü verlinkt)
    await host.getByRole('button', { name: 'Raum erstellen' }).click();
    await host.waitForURL(/#room=/);
    const link = await host.getByRole('textbox', { name: /Einladungslink|Link/ }).inputValue();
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

  assert.deepEqual(errors, [], 'Fehler in der Seite');
  console.log('\nSmoke-Test ok');
} finally {
  await browser.close();
  await server.close();
}
