// Smoke-Test für den Service Worker: Erstbesuch, kurz darauf ein Deploy, dann läuft der HTTP-Cache ab.
// Eigener Server statt `vite preview`, weil GitHub Pages alles mit max-age=600 ausliefert und genau das den Fehler auslöst.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import type { Browser, Page } from 'playwright';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

/** Zweiter Build: gleiche App, aber das Hauptskript heißt anders und das alte fehlt, wie nach einem Deploy. */
function nextBuild(outDir: string) {
  const dir = mkdtempSync(join(tmpdir(), 'ga-deploy-'));
  cpSync(outDir, dir, { recursive: true });
  const main = readdirSync(join(dir, 'assets')).find((f) => /^main-.*\.js$/.test(f));
  assert.ok(main, 'Hauptskript im Build nicht gefunden');
  renameSync(join(dir, 'assets', main), join(dir, 'assets', 'main-deploy2.js'));
  const rewrite = (file: string, change: (s: string) => string) => writeFileSync(file, change(readFileSync(file, 'utf8')));
  for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    if (/\.(html|js)$/.test(f)) rewrite(join(dir, f), (s) => s.replaceAll(main, 'main-deploy2.js'));
  }
  rewrite(join(dir, 'sw.js'), (s) => s.replace(/^const VERSION = .*;/, 'const VERSION = "deploy2";'));
  return dir;
}

export async function smokeUpdate(browser: Browser, outDir: string, watch: (page: Page, name: string) => Page, stepMs: number, at: (what: string) => void) {
  const next = nextBuild(outDir);
  let live = outDir;
  const missing: string[] = [];
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname; // nicht dekodieren: %2f würde aus dem Ordner führen
    const file = join(live, path === '/' ? 'index.html' : path);
    if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
      missing.push(path);
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const ctx = await browser.newContext({ locale: 'de-DE' });
  ctx.setDefaultTimeout(stepMs);
  try {
    const page = watch(await ctx.newPage(), 'update');
    const start = page.getByRole('button', { name: 'Erste Partie' });
    await page.goto(url);
    await start.waitFor();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);

    at('Deploy eingespielt, Umschalten');
    live = next;
    await page.reload();
    // Auf der Startseite schaltet die neue Version von selbst um; beim Aktivieren löscht sie den alten Cache
    // (evaluate statt waitForFunction: das wartet asynchrone Bedingungen nicht ab; catch: die Seite lädt dabei neu)
    let keys = '';
    for (const end = Date.now() + stepMs; keys !== 'ga-deploy2' && Date.now() < end; await page.waitForTimeout(100)) {
      keys = await page.evaluate(async () => (await caches.keys()).join()).catch(() => '');
    }
    assert.equal(keys, 'ga-deploy2', 'Neue Version hat nicht übernommen');

    at('HTTP-Cache abgelaufen');
    // Statt zehn Minuten zu warten: Seite schließen (sonst hält Chrome Skripte im Speicher), dann den HTTP-Cache leeren
    const later = watch(await ctx.newPage(), 'update-neu');
    await page.close();
    await (await ctx.newCDPSession(later)).send('Network.clearBrowserCache');
    missing.length = 0;
    await later.goto(url);
    await later.getByRole('button', { name: 'Erste Partie' }).waitFor({ timeout: 10_000 }).catch(() => {
      assert.fail('Leere Seite nach einem Deploy, nicht gefunden: ' + missing.join(', '));
    });
    assert.deepEqual(missing, [], 'Fehlende Dateien nach einem Deploy');
    assert.equal(await later.locator('script[src*="main-deploy2.js"]').count(), 1, 'Nach dem Deploy läuft noch die alte Version');

    at('offline neu laden');
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    await later.reload();
    await later.getByRole('button', { name: 'Erste Partie' }).waitFor({ timeout: 10_000 });
    console.log('ok Update: nach Deploy und abgelaufenem HTTP-Cache läuft die neue Version, auch offline');
  } finally {
    await ctx.close();
    server.closeAllConnections();
    server.close();
    rmSync(next, { recursive: true, force: true });
  }
}
