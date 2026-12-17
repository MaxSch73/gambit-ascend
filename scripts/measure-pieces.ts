// Misst die Schärfe der Figuren auf WQHD (Ticket #85, Eltern #66). Ändert keinen Produktcode.
// Aufruf: `npx vite build && node --no-warnings scripts/measure-pieces.ts [Ausgabeordner]`
// Je Figurenset (merida, chessnut, cburnett) x Skalierung (1, 1.25, 1.5) x Zeitpunkt (stand, anim, danach):
// Bildschirm = 2560 x 1440 physische Pixel (CSS-Fenster = 2560 / Skalierung, wie unter Windows), Zug g1-f3.
// Je Aufnahme: Ausschnitt um den Springer in Originalauflösung (<set>-<dpr>-<zeit>.png), 4x vergrößert ohne Glättung,
// (Zusatz: scale-Animation auf dem Bild, nur als Zahl.) Dazu Messwerte (Brüche der Gerätepixel-Lage, Kantenenergie) als Tabelle auf stdout und in messwerte.json.
// Kantenenergie = Summe |Gradient| der Helligkeit im Ausschnitt; "Ref" = dieselbe Figur, per Page-Skript auf ganze
// Gerätepixel gerundet. Verhältnis < 1 heißt: die echte Darstellung ist weicher als die pixelgenaue.
import { chromium, type Page } from 'playwright';
import { preview } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

const outDir = process.argv[2] ?? 'docs/measure/wqhd';
mkdirSync(outDir, { recursive: true });
const server = await preview({ preview: { port: 4297, strictPort: true, open: false }, logLevel: 'warn' });
const browser = await chromium.launch({ channel: 'chrome' });
const zoomPage = await (await browser.newContext()).newPage();

type Clip = { x: number; y: number; width: number; height: number };
const Z = 4;

/** PNG-Ausschnitt (Bytes) -> Kantenenergie und 4x vergrößertes PNG (nearest neighbour). */
async function analyse(png: Buffer): Promise<{ energy: number; zoomed: Buffer }> {
  const url = 'data:image/png;base64,' + png.toString('base64');
  const r = await zoomPage.evaluate(async ([src, z]) => {
    const img = new Image();
    img.src = src as string;
    await img.decode();
    const w = img.width, h = img.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, h).data;
    const L = (i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let e = 0;
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      e += Math.abs(L(i + 4) - L(i)) + Math.abs(L(i + w * 4) - L(i));
    }
    const o = document.createElement('canvas');
    o.width = w * (z as number); o.height = h * (z as number);
    const og = o.getContext('2d')!;
    og.imageSmoothingEnabled = false;
    og.drawImage(img, 0, 0, o.width, o.height);
    return { energy: e, data: o.toDataURL('image/png').split(',')[1] };
  }, [url, Z] as const);
  return { energy: r.energy, zoomed: Buffer.from(r.data, 'base64') };
}

/** Rechteck des Springers (g1/f3) in CSS-Pixeln: Bild + 6 px Rand. */
const imgRect = (p: Page) => p.evaluate(() => {
  const el = document.querySelector('.pc.mark img') as HTMLImageElement;
  const r = el.getBoundingClientRect();
  const dpr = devicePixelRatio;
  return { x: r.x, y: r.y, w: r.width, h: r.height, dpr, boardPx: document.querySelector('.board')!.getBoundingClientRect().width * dpr };
});

async function shot(p: Page, name: string, ref = false): Promise<{ energy: number; fx: number; fy: number; sq: number }> {
  const r = await imgRect(p);
  // Clip in ganzen Gerätepixeln um das Bild, damit der Ausschnitt in Originalauflösung vorliegt
  const x0 = Math.floor((r.x * r.dpr) - 8) / r.dpr, y0 = Math.floor((r.y * r.dpr) - 8) / r.dpr;
  const clip: Clip = { x: x0, y: y0, width: Math.ceil(r.w * r.dpr + 16) / r.dpr, height: Math.ceil(r.h * r.dpr + 16) / r.dpr };
  const png = await p.screenshot({ clip });
  const a = await analyse(png);
  if (!ref) writeFileSync(`${outDir}/${name}.png`, a.zoomed);
  return { energy: a.energy, fx: +((r.x * r.dpr) % 1).toFixed(2), fy: +((r.y * r.dpr) % 1).toFixed(2), sq: +(r.boardPx / 8).toFixed(2) };
}

/** Dieselbe Figur auf ganze Gerätepixel gerundet (nur Messhilfe, Seite danach unverändert). */
async function snapped(p: Page, name: string) {
  const old = await p.evaluate(() => {
    const pc = document.querySelector('.pc.mark') as HTMLElement;
    const board = document.querySelector('.board') as HTMLElement;
    const b = board.getBoundingClientRect(), r = pc.getBoundingClientRect(), d = devicePixelRatio;
    const old = pc.style.transform;
    const x = Math.round(r.x * d) / d - b.x, y = Math.round(r.y * d) / d - b.y;
    pc.style.transform = `translate(${x}px, ${y}px)`;
    return old;
  });
  const m = await shot(p, name, true);
  await p.evaluate((o) => { (document.querySelector('.pc.mark') as HTMLElement).style.transform = o; }, old);
  return m.energy;
}

const rows: Record<string, unknown>[] = [];
for (const set of ['merida', 'chessnut', 'cburnett'] as const) {
  for (const dpr of [1, 1.25, 1.5]) {
    const ctx = await browser.newContext({
      viewport: { width: Math.round(2560 / dpr), height: Math.round(1440 / dpr) },
      deviceScaleFactor: dpr, locale: 'de-DE', serviceWorkers: 'block',
    });
    await ctx.addInitScript((s) => { localStorage.setItem('s27:pieces', s); }, set);
    const p = await ctx.newPage();
    await p.goto('http://localhost:4297/', { waitUntil: 'load' });
    await p.getByRole('button', { name: 'Partie starten' }).first().click();
    await p.locator('.board [aria-label^="g1"]').waitFor();
    await p.waitForTimeout(800);
    // Springer markieren, damit er nach dem Zug (gleiches Element) wiederzufinden ist
    await p.evaluate(() => {
      const g1 = document.querySelector('.board [aria-label^="g1"]') as HTMLElement;
      const b = g1.getBoundingClientRect();
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      const pc = [...document.querySelectorAll('.pc')].find((e) => {
        const r = e.getBoundingClientRect();
        return Math.abs(r.x + r.width / 2 - cx) < 2 && Math.abs(r.y + r.height / 2 - cy) < 2;
      });
      pc!.classList.add('mark');
    });
    const tag = `${set}-${dpr}`;
    const ref0 = await snapped(p, `${tag}-stand`);
    const stand = await shot(p, `${tag}-stand`);
    // Zug g1-f3 mit echter (Compositor-)Animation, per CDP auf 2 % Tempo gedehnt, Aufnahme etwa in der Mitte
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.02 });
    await p.locator('.board [aria-label^="g1"]').click();
    await p.locator('.board [aria-label^="f3"]').click();
    await p.waitForTimeout(2500);
    const info = await p.evaluate(() => {
      const anims = document.querySelector('.pc.mark')!.getAnimations();
      return { n: anims.length, dur: anims[0]?.effect?.getTiming().duration, t: anims[0]?.currentTime };
    });
    const mid = await shot(p, `${tag}-anim`);
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
    await p.evaluate(() => { for (const a of document.querySelector('.pc.mark')!.getAnimations()) a.finish(); });
    await p.waitForTimeout(150);
    const after = await shot(p, `${tag}-danach`);
    const ref1 = await snapped(p, `${tag}-danach`);
    // Zusatz: scale-Animation auf dem Bild (wie evo-lift in PieceView.svelte), laufend gegen dieselbe Skalierung statisch
    await p.evaluate(() => {
      (document.querySelector('.pc.mark img') as HTMLElement).animate([{ scale: 1 }, { scale: 1.12, offset: 0.5 }, { scale: 1 }], { duration: 6000 });
    });
    await p.waitForTimeout(2900);
    const sc = await shot(p, `${tag}-scale`, true);
    await p.evaluate(() => {
      const i = document.querySelector('.pc.mark img') as HTMLElement;
      i.getAnimations().forEach((a) => a.cancel());
      i.style.scale = '1.12';
    });
    await p.waitForTimeout(150);
    const scRef = await shot(p, `${tag}-scale-ref`, true);
    await p.evaluate(() => { (document.querySelector('.pc.mark img') as HTMLElement).style.scale = ''; });
    rows.push({
      set, dpr, animationen: info.n, dauerMs: info.dur, mitteMs: info.t, feldPx: stand.sq,
      stand: { fx: stand.fx, fy: stand.fy, energie: Math.round(stand.energy), ref: Math.round(ref0), verhaeltnis: +(stand.energy / ref0).toFixed(3) },
      anim: { fx: mid.fx, fy: mid.fy, energie: Math.round(mid.energy) },
      scale: { laufend: Math.round(sc.energy), statisch: Math.round(scRef.energy), verhaeltnis: +(sc.energy / scRef.energy).toFixed(3) },
      danach: { fx: after.fx, fy: after.fy, energie: Math.round(after.energy), ref: Math.round(ref1), verhaeltnis: +(after.energy / ref1).toFixed(3) },
    });
    await ctx.close();
  }
}
writeFileSync(`${outDir}/messwerte.json`, JSON.stringify(rows, null, 1));
console.table(rows.map((r: any) => ({
  set: r.set, dpr: r.dpr, feldPx: r.feldPx,
  'stand frac': `${r.stand.fx}/${r.stand.fy}`, 'stand v': r.stand.verhaeltnis,
  'anim frac': `${r.anim.fx}/${r.anim.fy}`, 'anim E': r.anim.energie,
  'danach frac': `${r.danach.fx}/${r.danach.fy}`, 'danach v': r.danach.verhaeltnis, 'scale v': r.scale.verhaeltnis,
})));
await browser.close(); await server.close();
