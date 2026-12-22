// Beweis, dass zwei Browser über TURN spielen: node --no-warnings scripts/turn-probe.ts <Adresse der Seite>
// Gehört nicht in scripts/smoke/: braucht die echte Seite mit eingespielter Function „turn“ (verbraucht zwei Ausgaben).
// Nur hier erzwingt das Skript iceTransportPolicy 'relay': Direktverbindungen scheitern damit sicher, die App holt TURN
// wie hinter einem strengen Netz. Geprüft wird das gewählte ICE-Kandidatenpaar beider Seiten.
import { chromium, type Page } from 'playwright';

const url = process.argv[2];
if (!url) throw new Error('Adresse fehlt: node scripts/turn-probe.ts https://…/');
const base = url.replace(/[#?].*$/, '');

const RELAY_ONLY = `{
  const Real = window.RTCPeerConnection;
  window.__pcs = [];
  window.RTCPeerConnection = class extends Real {
    constructor(cfg) { super({ ...cfg, iceTransportPolicy: 'relay' }); window.__pcs.push(this); }
  };
  localStorage.setItem('s27:onboarding', '{"v":1,"skipped":true}');
}`;

/** Kandidatentyp und empfangene Bytes des benutzten Paars der verbundenen Verbindung. */
const selected = (page: Page) => page.evaluate(async () => {
  for (const pc of (window as any).__pcs as RTCPeerConnection[]) {
    if (pc.connectionState !== 'connected') continue;
    const stats = await pc.getStats();
    let pair: any;
    stats.forEach((s: any) => { if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId); });
    if (pair) return `${(stats.get(pair.localCandidateId) as any).candidateType}, ${pair.bytesReceived} Bytes empfangen`;
  }
  return null;
});

const browsers = await Promise.all([0, 1].map(() => chromium.launch({ channel: 'chrome' })));
try {
  const [host, guest] = await Promise.all(browsers.map(async (b) => {
    const ctx = await b.newContext({ locale: 'de-DE', serviceWorkers: 'block' });
    await ctx.addInitScript(RELAY_ONLY);
    return ctx.newPage();
  }));
  await host.goto(base + '#online');
  await host.getByRole('button', { name: 'Raum erstellen' }).click();
  await host.waitForURL(/#room=/);
  await guest.goto(host.url());
  console.log('Raum offen. Erst scheitert die Direktverbindung, das dauert bis zu einer Minute.');
  await host.getByRole('button', { name: 'Weitere Optionen' }).click();
  await host.getByRole('radio', { name: 'Weiß' }).click();
  await host.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Partie starten' && !b.disabled), null, { timeout: 240_000 });
  await host.getByRole('button', { name: 'Partie starten' }).click();
  const square = (page: Page, name: string) => page.locator(`.board [aria-label^="${name}"]`);
  const occupied = (page: Page, name: string) =>
    page.waitForFunction((n) => document.querySelector(`.board [aria-label^="${n}"]`)?.getAttribute('aria-label')?.includes(','), name, { timeout: 30_000 });
  for (const [page, other, from, to] of [[host, guest, 'e2', 'e4'], [guest, host, 'e7', 'e5']] as const) {
    await square(page, from).click();
    await square(page, to).click();
    await occupied(other, to);
  }
  for (const [name, page] of [['Gastgeber', host], ['Gast', guest]] as const) {
    const kind = await selected(page);
    console.log(`${name}: ${kind ?? 'keine Verbindung'}`);
    if (!kind?.startsWith('relay')) process.exitCode = 1;
  }
  console.log(process.exitCode ? 'FEHLER: nicht über TURN' : 'ok: beide Züge kamen über TURN an');
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
