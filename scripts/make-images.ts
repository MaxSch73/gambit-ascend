// Erzeugt die PNG-Bilder in public/ (App-Icons, Vorschaubild für geteilte Links) mit Playwright aus public/icon.svg.
// Nur nach Änderungen am Icon oder am Vorschaubild nötig: `npm run images`, Ergebnis committen.
// Ein festes Bild reicht: Einladungs- und Replay-Links stecken im #-Teil der URL, den Link-Vorschauen nie sehen.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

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

// 1200×630 ist das gängige Format für Link-Vorschauen (Open Graph, Messenger)
const squares = Array.from({ length: 64 }, (_, i) => {
  const light = (Math.floor(i / 8) + i) % 2 === 0;
  return `<div style="background:${light ? '#ead8b3' : '#916640'}"></div>`;
}).join('');
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`
<body style="margin:0;width:1200px;height:630px;background:#1b1714;color:#f1e9da;font-family:Georgia,serif;display:flex;align-items:center;overflow:hidden">
  <div style="width:520px;height:520px;margin-left:70px;display:grid;grid-template-columns:repeat(8,1fr);border-radius:6px;overflow:hidden;position:relative;flex:none">
    ${squares}
    <img src="${iconUrl}" style="position:absolute;inset:130px;width:260px;height:260px;filter:drop-shadow(0 12px 30px rgb(0 0 0 / .5))">
  </div>
  <div style="margin-left:64px">
    <div style="font-size:84px;line-height:1;letter-spacing:-1px">Gambit<br>Ascend</div>
    <div style="display:flex;gap:10px;margin:36px 0 26px">
      <span style="width:56px;height:8px;border-radius:4px;background:#d9a23a"></span>
      <span style="width:56px;height:8px;border-radius:4px;background:#2f6bd8"></span>
      <span style="width:56px;height:8px;border-radius:4px;background:#b22a40"></span>
    </div>
    <div style="font:30px/1.35 system-ui,sans-serif;color:#a3968a;max-width:500px">Schach mit Evolutionen, Helden und Champions.</div>
  </div>
</body>`);
writeFileSync(pub('og.png'), await page.screenshot());

await browser.close();
console.log('public/icon-192.png, public/icon-512.png, public/og.png geschrieben');
