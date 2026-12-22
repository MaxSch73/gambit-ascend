import assert from 'node:assert/strict';
import { at, base, hostWhite, known, move, ok, section, shot, square, watch } from '../smoke-lib.ts';

// Online in zwei Tabs: Gastgeber öffnet Raum, Gast tritt per Link bei, Weiß zieht, Schwarz sieht den Zug
await section('Online-Partie und Zuschauer', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const host = watch(await ctx.newPage(), 'host');
  await host.goto(base + '?net=local#online'); // Online-Zwischenseite (auf der Startseite nur mobil und im Spielen-Menü verlinkt)
  await host.getByRole('button', { name: 'Raum erstellen' }).click();
  await host.waitForURL(/#room=/);
  const link = await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
  const guest = watch(await ctx.newPage(), 'guest');
  await guest.goto(link);
  await hostWhite(host);
  const start = host.getByRole('button', { name: 'Partie starten' });
  await start.waitFor();
  await host.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Partie starten');
    return b && !(b as HTMLButtonElement).disabled;
  });
  at('Raum offen, Partie starten');
  await start.click();
  await square(host, 'e2').waitFor();
  await square(guest, 'e7').waitFor();
  await move(host, 'e2', 'e4');
  await guest.waitForFunction(() => document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 10_000 });
  ok('Online-Partie in zwei Tabs: Zug kommt beim Gast an');

  at('Zuschauer');
  // Zuschauer: dritter Tab per #watch=<raum>, sieht den Stand und den nächsten Zug; Spieler sehen die Zahl
  const code = new URL(link).hash.match(/room=([a-z0-9]+)/)![1];
  const watcher = watch(await ctx.newPage(), 'watch');
  await watcher.goto(base + '?net=local#watch=' + code);
  await watcher.waitForFunction(() => document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label')?.includes(','));
  await host.getByText('1 schaut zu').waitFor({ timeout: 10_000 });
  await guest.getByText('1 schaut zu').waitFor({ timeout: 10_000 });
  await move(guest, 'e7', 'e5');
  await watcher.waitForFunction(() => document.querySelector('.board [aria-label^="e5"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 10_000 });
  await move(watcher, 'g1', 'f3'); // Zuschauer kann nicht ziehen
  // Gegenprobe statt Pause: Der nächste echte Zug kommt danach an; wäre g1-f3 durchgegangen, stünde er schon da
  await move(host, 'd2', 'd4');
  for (const p of [guest, watcher]) {
    await p.waitForFunction(() => document.querySelector('.board [aria-label^="d4"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 10_000 });
    for (const [sq, occupied] of [['g1', true], ['f3', false]] as const) assert.equal((await square(p, sq).getAttribute('aria-label'))!.includes(','), occupied, 'Zuschauer darf nicht ziehen: ' + sq);
  }
  ok('Zuschauer: sieht Züge, kann nicht ziehen, Spieler sehen die Zahl');

  // Vom Gastgeber kommt im Zuschauer-Kanal nichts mehr an (wie ein Handy im Hintergrund): Unterbrechung sichtbar, danach geht es weiter
  const lost = watcher.getByText('Übertragung unterbrochen');
  await host.evaluate(() => {
    const send = BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage = function (m) { if (!this.name.includes('-watch') || !(window as any).silent) send.call(this, m); };
    (window as any).silent = true;
  });
  await lost.waitFor();
  await shot(watcher, 'zuschauer-unterbrochen');
  await host.evaluate(() => { (window as any).silent = false; });
  await lost.waitFor({ state: 'detached' });
  ok('Zuschauer: unterbrochene Übertragung sichtbar, danach wieder da');
  await ctx.close();
});
