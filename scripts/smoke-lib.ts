// Gemeinsames für die Abschnitte des Smoke-Tests (scripts/smoke/): Server, Browser, feste Karten und Bot-Züge, Helfer.
import { chromium, type BrowserContextOptions, type Page } from 'playwright';
import { preview } from 'vite';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { t } from '../src/lib/i18n.ts';

export const outDir = process.argv.find((a) => a.startsWith('--dist='))?.slice(7) ?? 'dist';
// Keine Wartezeit ohne Grenze: ein Schritt endet nach STEP_MS, ein Abschnitt (auch Start von Server und Browser) nach SECTION_MS.
// STEP_MS liegt darunter, damit die Meldung die Ursache nennt.
export const STEP_MS = 15_000;
const SECTION_MS = 60_000;
async function within<T>(run: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([run, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`nach ${SECTION_MS / 1000} s nicht fertig`)), SECTION_MS);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

// Freier Port: Läufe in mehreren Worktrees dürfen gleichzeitig stattfinden
export const server = await within(preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false }, logLevel: 'warn' }));
export const base = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}/`;
export const browser = await within(chromium.launch({ channel: 'chrome' }));
export const errors: string[] = [];

// Karten und Bot-Züge sind festgelegt, jeder Lauf spielt also dieselben Partien; die App bleibt dafür unverändert.
// Seite: Math.random mit festem Startwert. Die 16 Byte der Nonces (makeNonce, daraus die gewürfelten Karten) sind konstant, online je Tab
// eine eigene Konstante in Öffnungsreihenfolge; die übrigen Zufallswerte (Kennungen, Raumcode) bleiben echt.
// Bot-Worker: dasselbe Math.random, und performance.now zählt nur die Aufrufe, damit das Zeitbudget der Suche nicht von der Rechnerlast abhängt.
const PIN_RANDOM = `{ let a = 1; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }\n`;
const PIN_PAGE = PIN_RANDOM + `{
  let tab = 7;
  if (location.search.includes('net=local')) localStorage.setItem('smoke:tab', tab = Number(localStorage.getItem('smoke:tab') ?? 0) + 1);
  const real = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = (x) => x.byteLength === 16 ? x.fill(tab) : real(x);
}`;
const PIN_WORKER = PIN_RANDOM + `{ let calls = 0; performance.now = () => ++calls; }\n`;
export let pinnedWorkers = 0;
export async function newContext(opts: BrowserContextOptions) {
  const ctx = await browser.newContext(opts);
  ctx.setDefaultTimeout(STEP_MS);
  await ctx.addInitScript(PIN_PAGE);
  await ctx.route('**/assets/botWorker-*.js', async (route) => {
    const response = await route.fetch();
    pinnedWorkers++;
    await route.fulfill({ response, body: PIN_WORKER + await response.text() });
  });
  return ctx;
}

// Ein Fehlschlag nennt Abschnitt, Ursache und die zuletzt erreichte Stelle (at und ok)
let reached = '';
export const at = (what: string) => { reached = what; };
export const ok = (what: string) => { at(what); console.log('ok ' + what); };
export async function section(name: string, run: () => Promise<void>) {
  const started = Date.now();
  at('Beginn');
  try {
    await within(run());
  } catch (e) {
    const seen = errors.length ? `\nFehler in der Seite: ${errors.join('; ')}` : '';
    throw new Error(`Abschnitt „${name}“ fehlgeschlagen nach ${Math.round((Date.now() - started) / 1000)} s: ${(e as Error).message}\nZuletzt erreicht: ${reached}${seen}`, { cause: e });
  }
}

// Gäste mit leerem Speicher sehen die schlanke Startseite (Einführung); alle anderen Abläufe starten als Wiederkehrende („Ich kenne das Spiel schon“).
export const known = (opts: BrowserContextOptions) => newContext({
  ...opts, storageState: { cookies: [], origins: [{ origin: base.slice(0, -1), localStorage: [{ name: 's27:onboarding', value: '{"v":1,"skipped":true}' }] }] },
});

export function watch(page: Page, name: string) {
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  // CSP-Verstöße (Meta-Tag aus vite.config.ts) landen als Konsolenfehler
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  return page;
}
export const square = (page: Page, name: string) => page.locator(`.board [aria-label^="${name}"]`);
export const boardText = (page: Page) =>
  page.locator('.board [aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join('|'));

// Auftrittsanimationen abwarten (endlose Animationen zählen nicht, sie enden nie)
export const settled = (page: Page) => page.waitForFunction(() => document.getAnimations()
  .every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity));

const shotsDir = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
/** Screenshot nach `<Ordner>/<name>.png`, nur bei `npm run smoke -- <abschnitt> --shots=<Ordner>`; sonst ohne Wirkung. */
export async function shot(page: Page, name: string) {
  if (!shotsDir) return;
  await settled(page);
  await page.screenshot({ path: join(shotsDir, name + '.png') });
}

// Nach einem Seitenwechsel holt App.svelte den Fokus auf die neue h1 (nur einem offenen Dialog lässt es ihn);
// ein vorher geöffnetes Menü verlöre ihn dabei und schlösse sich wieder
export const headingFocused = (page: Page) =>
  page.waitForFunction(() => document.activeElement?.matches('main h1'), null, { timeout: 2500 }).catch(() => {});

/** Gastgeber spielt Weiß (Voreinstellung ist Zufall); die Farbwahl liegt unter „Weitere Optionen“. */
export async function hostWhite(host: Page) {
  const tr = t('de');
  await host.getByRole('button', { name: tr.lobbyMore }).click();
  await host.getByRole('radio', { name: tr.white, exact: true }).click();
}

export async function move(page: Page, from: string, to: string) {
  await square(page, from).click();
  await square(page, to).click();
}
