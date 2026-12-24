// Erzeugt die PNG-Bilder in public/ (App-Icons, Vorschaubild für geteilte Links) mit Playwright: Icons aus public/icon.svg, Vorschaubild aus dem Aufstieg.
// Nur nach Änderungen am Icon oder am Vorschaubild nötig: `npm run build && npm run images`, Ergebnis committen.
// Ein festes Bild reicht: Einladungs- und Replay-Links stecken im #-Teil der URL, den Link-Vorschauen nie sehen.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const pub = (f: string) => new URL('../public/' + f, import.meta.url);
const icon = readFileSync(pub('icon.svg'), 'utf8');
const iconUrl = 'data:image/svg+xml;base64,' + Buffer.from(icon).toString('base64');

const browser = await chromium.launch({ channel: 'chrome' }); // installiertes Chrome, kein Browser-Download (auch auf GitHub-Runnern vorhanden)
const page = await browser.newPage();

for (const size of [192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0"><img src="${iconUrl}" width="${size}" height="${size}" style="display:block">`);
  writeFileSync(pub(`icon-${size}.png`), await page.screenshot({ omitBackground: true }));
}

// 1200×630 ist das gängige Format für Link-Vorschauen (Open Graph, Messenger). Motiv: der Aufstieg aus dem Build in `dist/`,
// Runde 1 mit gespielter Karte. Bedienelemente und Texte weichen dem Namen des Spiels.
const server = await preview({ preview: { port: 4199, strictPort: true }, logLevel: 'error' });
const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', viewport: { width: 1200, height: 630 } });
const shop = await context.newPage();
await shop.goto(server.resolvedUrls!.local[0]);
await shop.addStyleTag({ content: `
  header, footer, .skip, .ascent > :not(canvas) { visibility: hidden !important; }
  .ascent { position: fixed !important; inset: 0; min-height: 630px !important; z-index: 9; }` });
await shop.locator('.ascent .card').evaluate((el: HTMLElement) => el.click());
await shop.locator('.ascent .goal').waitFor({ state: 'attached' });
await shop.evaluate(async () => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;z-index:10;left:60px;top:0;bottom:0;width:470px;display:grid;align-content:center;color:var(--art-plum)';
  el.innerHTML = `<b style="font:400 88px/1 'Dela Gothic One';letter-spacing:-.02em">Gambit<br>Ascend</b>
    <span style="margin-top:26px;font:600 31px/1.3 var(--ui)">Chess, but a card can get you out of checkmate.</span>
    <span style="margin-top:30px;display:flex;gap:10px;font:700 20px/1 var(--ui);color:var(--on-mech)">
      ${[['evo', 'Evolution'], ['hero', 'Hero'], ['champ', 'Champion']].map(([k, n]) => `<i style="font-style:normal;padding:11px 15px;border:3px solid var(--art-cream);border-radius:10px;background:var(--card-${k});box-shadow:0 0 0 2px var(--art-ink),3px 4px 0 2px var(--art-ink)">${n}</i>`).join('')}
    </span>`;
  document.body.append(el);
  await document.fonts.ready;
});
await shop.waitForTimeout(800);
writeFileSync(pub('og.png'), await shop.screenshot());
await server.close();

await browser.close();
console.log('public/icon-192.png, public/icon-512.png, public/og.png geschrieben');
