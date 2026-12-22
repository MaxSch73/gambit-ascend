// Smoke-Test im echten Browser gegen den fertigen Build: Bot-Partie und Online-Partie in zwei Tabs (`?net=local`).
// Aufruf nach `npm run build`: `npm run smoke` (anderer Build-Ordner: `npm run smoke -- .claude/dist-x`).
// Nutzt das installierte Chrome (auf GitHub-Runnern vorhanden), lädt also keinen Browser herunter.
import assert from 'node:assert/strict';
import { chromium, type BrowserContextOptions, type Page } from 'playwright';
import { preview } from 'vite';
import type { AddressInfo } from 'node:net';
import { BASICS_TASKS } from '../src/lib/basics.ts';
import { legalActions, sameAction, sqName, type Action, type Loadout } from '../src/core/chess.ts';
import { encodeReplay } from '../src/lib/replay.ts';
import { TUTORIAL_PUZZLES, buildPuzzleState } from '../src/lib/puzzles.ts';
import { dailyPuzzle } from '../src/lib/rushPuzzles.ts';
import { cardCatalog, loadoutCards } from '../src/lib/cards.ts';
import { chipWaitText, evoChargeShortText, evoProgressText, t } from '../src/lib/i18n.ts';
import { RANKED_OPEN } from '../src/lib/rankedOpen.ts';
import { smokeUpdate } from './smoke-update.ts';
import { ownStorage, smokeQueue, smokeRoom } from './smoke-wait.ts';

const outDir = process.argv[2] ?? 'dist';
// Keine Wartezeit ohne Grenze: ein Schritt endet nach STEP_MS, ein Abschnitt (auch Start von Server und Browser) nach SECTION_MS.
// STEP_MS liegt darunter, damit die Meldung die Ursache nennt.
const STEP_MS = 15_000;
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
const server = await within(preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false }, logLevel: 'warn' }));
const base = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}/`;
const browser = await within(chromium.launch({ channel: 'chrome' }));
const errors: string[] = [];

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
let pinnedWorkers = 0;
async function newContext(opts: BrowserContextOptions) {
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
const at = (what: string) => { reached = what; };
const ok = (what: string) => { at(what); console.log('ok ' + what); };
async function section(name: string, run: () => Promise<void>) {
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
const known = (opts: BrowserContextOptions) => newContext({
  ...opts, storageState: { cookies: [], origins: [{ origin: base.slice(0, -1), localStorage: [{ name: 's27:onboarding', value: '{"v":1,"skipped":true}' }] }] },
});

function watch(page: Page, name: string) {
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  // CSP-Verstöße (Meta-Tag aus vite.config.ts) landen als Konsolenfehler
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  return page;
}
const square = (page: Page, name: string) => page.locator(`.board [aria-label^="${name}"]`);
const boardText = (page: Page) =>
  page.locator('.board [aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join('|'));

// Auftrittsanimationen abwarten (endlose Animationen zählen nicht, sie enden nie)
const settled = (page: Page) => page.waitForFunction(() => document.getAnimations()
  .every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity));

// Nach einem Seitenwechsel holt App.svelte den Fokus auf die neue h1 (nur einem offenen Dialog lässt es ihn);
// ein vorher geöffnetes Menü verlöre ihn dabei und schlösse sich wieder
const headingFocused = (page: Page) =>
  page.waitForFunction(() => document.activeElement?.matches('main h1'), null, { timeout: 2500 }).catch(() => {});

async function move(page: Page, from: string, to: string) {
  await square(page, from).click();
  await square(page, to).click();
}

try {
  // Bot-Partie: e2-e4, danach muss der Bot antworten (Brett ändert sich ein zweites Mal)
  await section('Bot-Partie, Gesicherte Partie, Layout, Partie-Sheet', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
    const page = watch(await ctx.newPage(), 'bot');
    await page.goto(base);
    const resume = page.getByRole('button', { name: /^Partie fortsetzen/ });
    assert.equal(await resume.count(), 0, 'Partie fortsetzen ohne Gesicherte Partie');
    await page.getByRole('button', { name: 'Partie starten' }).click(); // Startseite: Bot vorgewählt, Karten Standardauswahl, zwei Klicks genügen
    await square(page, 'e2').waitFor();
    const before = await boardText(page);
    await square(page, 'e2').click();
    assert.equal(await square(page, 'e2').getAttribute('aria-pressed'), 'true', 'Auswahl wird nicht gemeldet');
    assert.match((await square(page, 'e4').getAttribute('aria-label')) ?? '', /Zug möglich/, 'Zielfeld wird nicht gemeldet');
    await square(page, 'e4').click();
    await page.waitForFunction(() => /^e4, (?!Zug möglich)/.test(document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label') ?? ''));
    const afterMine = await boardText(page);
    assert.notEqual(afterMine, before, 'eigener Zug kam nicht aufs Brett');
    await page.waitForFunction((prev) => [...document.querySelectorAll('.board [aria-label]')].map((e) => e.getAttribute('aria-label')).join('|') !== prev, afterMine);
    assert.ok(pinnedWorkers > 0, 'Bot-Worker nicht abgefangen, Bot-Züge wären zufällig');
    ok('Bot-Partie: Zug und Antwort, Auswahl und Zielfeld werden gemeldet');

    // Gesicherte Partie: neu laden, kein Sprung in die Partie, „Partie fortsetzen“ bringt dasselbe Brett zurück
    at('Gesicherte Partie');
    const afterBot = await boardText(page);
    await page.reload();
    await resume.click();
    await square(page, 'e2').waitFor();
    assert.equal(await boardText(page), afterBot, 'Brett nach Fortsetzen verändert');
    ok('Gesicherte Partie: neu laden und fortsetzen');

    // Desktop: drei Spalten (Karten, Brett, Zugliste), Brett samt Leisten ohne vertikales Scrollen
    at('Desktop-Layout');
    const vp = page.viewportSize();
    for (const [w, h] of [[1440, 900], [1920, 1080], [2560, 1440]]) {
      await page.setViewportSize({ width: w, height: h });
      const x = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
      const [cards, board, moves, abil] = [await x('.a-cards'), await x('.board'), await x('.a-moves'), await x('.a-abil')];
      assert.ok(cards.x + cards.width <= board.x && board.x + board.width <= moves.x, `${w}×${h}: keine drei Spalten`);
      assert.ok(abil.y + abil.height <= h, `${w}×${h}: Brett samt Leisten passt nicht in die Fensterhöhe`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), `${w}×${h}: Seite scrollt vertikal`);
    }
    // Kartenleiste: Info-Knopf an der Evolution klappt die Erklärung zu Ladung/entwickelt per Tastatur auf, die Karte verweist per aria-describedby darauf
    {
      const card = page.locator('.rail .card.evo').first();
      const whyId = await card.getAttribute('aria-describedby');
      assert.ok(whyId, 'Evolution in der Kartenleiste ohne aria-describedby');
      const why = page.locator('#' + whyId);
      assert.ok(await why.isHidden(), 'Erklärung in der Kartenleiste schon vor dem Aufklappen sichtbar');
      await card.getByRole('button', { name: 'Ladung und „entwickelt“ erklären' }).focus();
      await page.keyboard.press('Space');
      await why.waitFor({ state: 'visible' });
      assert.match((await why.textContent()) ?? '', /Ladung ist der Fortschritt/, 'Kartenleiste erklärt die Ladung nicht');
    }
    await page.setViewportSize(vp!);
    ok('Desktop-Layout: drei Spalten ohne Scrollen bei 1440×900, 1920×1080, 2560×1440');

    // Partie-Knöpfe: kein „Menü“, Fähigkeiten-Leiste direkt unter Brett und eigener Leiste, Aufgeben und Verlassen nur im Sheet mit Bestätigung
    at('Partie-Sheet');
    assert.equal(await page.getByRole('button', { name: 'Menü', exact: true }).count(), 0, 'Knopf „Menü“ verlässt die Partie');
    assert.equal(await page.getByRole('button', { name: 'Aufgeben' }).count(), 0, 'Aufgeben liegt noch außerhalb des Sheets');
    {
      const bar = page.getByRole('group', { name: /^Deine Fähigkeiten/ });
      const [barBox, meBox, boardBox] = [await bar.boundingBox(), await page.locator('.a-me').boundingBox(), await page.locator('.board').boundingBox()];
      assert.ok(barBox && meBox && boardBox, 'Fähigkeiten-Leiste fehlt');
      assert.ok(barBox.y >= meBox.y + meBox.height - 1 && barBox.y - (meBox.y + meBox.height) < 24, 'Fähigkeiten-Leiste nicht direkt unter der eigenen Spielerleiste');
      assert.ok(Math.abs(barBox.x - boardBox.x) < 2 && Math.abs(barBox.width - boardBox.width) < 2, 'Fähigkeiten-Leiste nicht so breit wie das Brett');
    }
    const more = page.getByRole('button', { name: '⋯ Partie' });
    await more.click();
    const sheet = page.getByRole('dialog', { name: 'Partie' });
    await sheet.getByRole('button', { name: 'Aufgeben' }).click();
    await sheet.getByRole('button', { name: 'Wirklich aufgeben?' }).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await sheet.count(), 0, 'Escape schließt das Sheet nicht');
    assert.ok(await more.evaluate((el) => el === document.activeElement), 'Fokus kehrt nicht zum Knopf zurück');
    await more.click();
    await sheet.getByText('Die Partie bleibt gesichert.').waitFor();
    await sheet.getByRole('button', { name: 'Partie verlassen' }).click();
    assert.equal(await square(page, 'e2').count(), 1, 'Verlassen ohne Bestätigung');
    await sheet.getByRole('button', { name: 'Wirklich verlassen?' }).click();
    await page.getByRole('button', { name: /^Partie fortsetzen/ }).waitFor();
    ok('Partie-Sheet: Aufgeben und Verlassen mit Bestätigung, Escape, Fokus');
    await ctx.close();
  });

  // Handy 375x812: Bot, Bedenkzeit und Start ohne Scrollen sichtbar (nicht von Tab-Leiste verdeckt), Bot-Partie startet von dort
  await section('Handy-Startseite', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const page = watch(await ctx.newPage(), 'mobile-home');
    await page.goto(base);
    const start = page.getByRole('button', { name: 'Partie starten' });
    await start.waitFor();
    await settled(page);
    // Ausgeliefert wird Englisch (index.html), bei deutscher Oberfläche stellt die App die Seitensprache um
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'de', 'Seitensprache bei deutscher Oberfläche');
    at('Startseite geladen, Sichtbarkeit');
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
    at('Partie starten');
    await start.click();
    await square(page, 'e2').waitFor();
    ok('Handy-Startseite: Bot, Zeit, Start ohne Scrollen, Partie startet');
    await ctx.close();
  });

  // Kleine Handys: Die Seite bleibt bei jedem Zug stehen, nur die Zugliste scrollt mit, auch beim Zurückblättern
  await section('Zugliste am Handy', async () => {
    const files = [...'abcdefgh'];
    const plies = [...files.map((f) => [f, 2, 3]), ['a', 3, 4], ['b', 3, 4]] // zehn Züge: je ein Bauernschritt pro Seite
      .flatMap(([f, from, to]) => [[`${f}${from}`, `${f}${to}`], [`${f}${9 - Number(from)}`, `${f}${9 - Number(to)}`]]);
    for (const [width, height] of [[360, 640], [375, 667], [390, 664]]) {
      const size = `${width}×${height}`;
      at(size);
      const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width, height }, hasTouch: true, isMobile: true });
      const page = watch(await ctx.newPage(), 'movelist-' + size);
      await page.goto(base + '#local');
      await page.getByRole('radio', { name: /^Spiegelpartie/ }).click();
      await page.getByRole('button', { name: 'Partie starten' }).click();
      await square(page, 'a2').waitFor();
      const currentVisible = () => page.waitForFunction(() => {
        const cur = document.querySelector('.moves .mv.cur')?.getBoundingClientRect();
        const list = document.querySelector('.moves')!.getBoundingClientRect();
        return !!cur && cur.left >= list.left - 1 && cur.right <= list.right + 1 && cur.top >= list.top - 1 && cur.bottom <= list.bottom + 1;
      });
      for (const [i, [from, to]] of plies.entries()) {
        at(`${size}, Halbzug ${i + 1}`);
        await move(page, from, to);
        await page.locator('.moves button.mv').nth(i).waitFor({ state: 'attached' });
        await currentVisible();
        assert.equal(await page.evaluate(() => window.scrollY), 0, `${size}: Seite nach Halbzug ${i + 1} gescrollt`);
      }
      assert.ok(await page.locator('.moves').evaluate((el) => el.scrollWidth > el.clientWidth), `${size}: Zugliste läuft gar nicht über`);
      at(size + ', zurückblättern');
      const prev = page.locator('.movelist .nb:not(.desk)').first();
      for (let i = 1; i < plies.length; i++) await prev.click();
      await currentVisible();
      await ctx.close();
    }
    ok('Zugliste am Handy: Seite bleibt stehen, aktueller Zug bleibt sichtbar');
  });

  // Einführung: leerer Speicher zeigt die schlanke Startseite; „Erste Partie“ startet gegen Pip ohne Uhr mit Veteran, Seher, Monarch;
  // nach Abbruch und Neuladen gilt man als wiederkehrend (volle Startseite ohne Level-Frage); „Ich kenne das Spiel schon“ zeigt die volle Startseite
  const fresh = () => newContext({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 1920, height: 1080 } });
  await section('Einführung: erste Partie mit Karten-Hinweis', async () => {
    const ctx = await fresh();
    const page = watch(await ctx.newPage(), 'einführung');
    await page.goto(base);
    await page.getByRole('button', { name: 'Erste Partie' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Partie starten' }).count(), 0, 'Neue sehen die volle Startseite');
    assert.equal(await page.getByRole('radio').count(), 0, 'Neue sehen Gegner- und Zeitwahl');
    await page.getByRole('link', { name: 'Schach neu für dich? Zum Grundkurs' }).waitFor();
    await page.getByRole('button', { name: 'Ich kenne das Spiel schon' }).waitFor();
    at('Erste Partie starten');
    await page.getByRole('button', { name: 'Erste Partie' }).click();
    await square(page, 'e2').waitFor();
    await page.getByRole('group', { name: /^Deine Fähigkeiten/ }).waitFor();
    const cards = JSON.stringify(await page.locator('.a-abil .tile').allTextContents());
    for (const name of ['Veteran', 'Seher', 'Monarch']) assert.ok(cards.includes(name), `Karte ${name} fehlt: ${cards}`);
    assert.ok(((await page.locator('.a-opp').textContent()) ?? '').includes('Pip'), 'Gegner ist nicht Pip');
    assert.equal(await page.locator('.clock, [class*="clock"]').count(), 0, 'Uhr trotz „ohne Uhr“');
    // Hinweis: sobald eine Karte einsetzbar ist, erscheint der Kasten in der Kartenspalte;
    // nach dem Einsatz von Held oder Champion verschwindet er für immer (Evolution hat keinen Knopf, dort genügt das Erscheinen)
    const hinted = page.locator('.rail .card.hinted');
    const deploy = hinted.getByRole('button', { name: 'Einsetzen' });
    // Einmal erschienen, bleibt der Hinweis stehen, auch wenn die Karte danach kein Ziel mehr hat (Pip schlägt etwa den Läufer, der den Seher
    // einsetzbar machte, „Einsetzen“ ist dann gesperrt). Darum weiterziehen, bis „Einsetzen“ greift; die Evolution hat keinen Knopf.
    const cardDeployable = async () => (await hinted.count()) > 0 && ((await deploy.count()) === 0 || (await deploy.isEnabled()));
    // Läufer früh raus (Seher wird dann einsetzbar), ab Halbzug 16 ist spätestens der Monarch bereit. Ein Zug kann scheitern (Pip steht im Weg
    // oder hat die Figur geschlagen) und kostet dann keinen Halbzug; darum Turmzüge als Füller, bis eine Karte bereit ist.
    // Vor jedem Zug auf Pips Antwort warten statt fester Pause (CI ist langsamer). Nicht auf .board.can: das gilt auch in Pips Zug (Vorziehen).
    const myTurn = page.locator('p.status', { hasText: 'Du bist am Zug' });
    const tries = [['e2', 'e4'], ['f1', 'c4'], ['d2', 'd4'], ['g1', 'f3'], ['b1', 'c3'], ['c1', 'e3'], ['a2', 'a3'], ['h2', 'h3'], ['b2', 'b3'], ['g2', 'g3'], ['c2', 'c3'], ['f2', 'f3'],
      ...Array.from({ length: 8 }, () => [['a1', 'b1'], ['h1', 'g1'], ['b1', 'a1'], ['g1', 'h1']]).flat()];
    // Gewartet wird auf den eigenen Zug oder das Partieende: bleibt Pips Antwort aus oder geht die Testpartie verloren, scheitert es hier mit Ursache
    const over = page.getByRole('dialog', { name: 'Partieergebnis' });
    const awaitTurn = async () => {
      await myTurn.or(over).first().waitFor();
      assert.equal(await over.count(), 0, 'Testpartie gegen Pip endet, bevor eine Karte bereit ist');
    };
    at('Züge bis zum Karten-Hinweis');
    for (const [from, to] of tries) {
      await awaitTurn();
      if (await cardDeployable()) break;
      await page.keyboard.press('Escape'); // Auswahl aus einem gescheiterten Zug löschen
      await move(page, from, to);
      at('Zug ' + from + '-' + to + ' vor dem Karten-Hinweis');
    }
    await awaitTurn();
    await hinted.waitFor({ timeout: 5000 });
    const slot = /\b(hero|champ)\b/.exec((await hinted.getAttribute('class')) ?? '')?.[1];
    at('Karte einsetzen');
    if (slot) {
      await myTurn.waitFor(); // erst am Zug einsetzen, sonst greift der Knopf nicht
      await deploy.click();
      await page.locator('.board [aria-label$="Zug möglich"]').first().click({ timeout: 10000 });
      await page.waitForFunction(() => document.querySelectorAll('.rail .card.hinted').length === 0);
      assert.ok(((await page.evaluate(() => localStorage.getItem('s27:hints'))) ?? '').includes(slot), 'eingesetzte Karte nicht als gesehen gemerkt');
    }
    at('Neuladen nach der ersten Partie');
    await page.reload();
    await page.getByRole('button', { name: /^Partie fortsetzen/ }).waitFor();
    await page.getByRole('button', { name: 'Partie starten' }).waitFor();
    assert.equal(await page.getByRole('group', { name: 'Wie gut kennst du Schach?' }).count(), 0, 'Level-Frage nach der ersten Partie');
    assert.equal(await page.getByRole('region', { name: 'Einführung' }).count(), 0, 'Vier-Schritte-Kasten nach der ersten Partie');
    await ctx.close();
  });

  await section('Einführung: „Ich kenne das Spiel schon“', async () => {
    const ctx2 = await fresh();
    const p2 = watch(await ctx2.newPage(), 'einführung-kenne');
    await p2.goto(base);
    await p2.getByRole('button', { name: 'Ich kenne das Spiel schon' }).click();
    await p2.getByRole('button', { name: 'Partie starten' }).waitFor();
    assert.equal(await p2.getByRole('radio', { name: /Wilma/ }).getAttribute('aria-checked'), 'true', 'Wilma ist nicht vorgewählt');
    await p2.reload();
    await p2.getByRole('button', { name: 'Partie starten' }).waitFor();
    await ctx2.close();
  });

  await section('Einführung: Bildschirm nach der ersten Partie', async () => {
    // Bildschirm nach der ersten Partie: erscheint nur einmal; „Nochmal“ vor „Kampagne, Kapitel 1“, die zweite Partie endet wie bisher
    const ctx3 = await fresh();
    const p3 = watch(await ctx3.newPage(), 'einführung-ende');
    const resign = async () => {
      await p3.getByRole('button', { name: '⋯ Partie' }).click();
      const sheet = p3.getByRole('dialog', { name: 'Partie' });
      await sheet.getByRole('button', { name: 'Aufgeben' }).click();
      await sheet.getByRole('button', { name: 'Wirklich aufgeben?' }).click();
    };
    await p3.goto(base);
    await p3.getByRole('button', { name: 'Erste Partie' }).click();
    await square(p3, 'e2').waitFor();
    await resign();
    at('erste Partie aufgegeben');
    const result = p3.getByRole('dialog', { name: 'Partieergebnis' });
    await result.getByText('Das war deine erste Partie.').waitFor();
    for (const name of ['Veteran', 'Seher', 'Monarch']) await result.getByText(name + ':', { exact: true }).waitFor();
    await result.getByRole('link', { name: 'Oder erst den Kartenkurs ansehen' }).waitFor();
    assert.equal(await result.getByRole('button', { name: /Neue Partie|Revanche/ }).count(), 0, 'Neben dem nächsten Schritt noch eine zweite Partie-Wahl');
    assert.equal(await result.getByRole('button', { name: 'Partie analysieren' }).count(), 0, '„Analyse“ ohne genug Züge');
    assert.equal(await result.locator('.elo-line span').count(), 0, 'Differenz trotz vorläufiger Wertung');
    const next = await result.locator('button.result-main, button.result-second').allTextContents();
    assert.match(next.join('|'), /^\s*Nochmal\s*Gegen Pip[^|]*\|\s*Kampagne, Kapitel 1/, 'Reihenfolge der nächsten Schritte');
    await result.getByRole('button', { name: 'Kampagne, Kapitel 1' }).click();
    await square(p3, 'e2').waitFor();
    assert.ok(await p3.evaluate(() => (JSON.parse(localStorage.getItem('s27:saved') ?? '{}').campaign) === 0), 'Kapitel 1 nicht gestartet');
    at('Kapitel 1 gestartet');
    await resign();
    await p3.getByRole('dialog', { name: 'Partieergebnis' }).waitFor();
    assert.equal(await p3.getByText('Das war deine erste Partie.').count(), 0, 'Bildschirm nach der ersten Partie erscheint erneut');
    await ctx3.close();
    ok('Einführung: schlanke Startseite, Erste Partie gegen Pip, danach und nach „kenne ich schon“ die volle Startseite');
  });

  // Am Handy gibt es keine Kartenspalte: Hinweis und gegnerischer Karteneinsatz stehen statt der Statuszeile im ersten Bildschirm.
  // Fester Stand als Gesicherte Partie, damit keine Züge erspielt werden müssen.
  await section('Kartenmeldung in der Statuszeile am Handy', async () => {
    const white = { evo: 'p', hero: 'p', champ: 'k' } as const;
    const black = { evo: 'n', hero: 'b', champ: 'q' } as const;
    const e2 = 12;
    const saved = (w: Loadout, b: Loadout, actions: Action[], bot: boolean) => JSON.stringify({
      v: 1, r: encodeReplay({ w, b, actions }), names: bot ? ['Pip', 'Gast'] : null,
      me: bot ? 'b' : null, format: 'free', tc: 'none', ...(bot ? { bot: 'pip' } : {}),
    });
    const open = async (size: { width: number; height: number }, game: string) => {
      const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: size, hasTouch: true, isMobile: true });
      await ctx.addInitScript((g) => localStorage.setItem('s27:saved', g), game);
      const page = watch(await ctx.newPage(), 'meldung-' + size.width);
      await page.goto(base);
      await page.getByRole('button', { name: /^Partie fortsetzen/ }).click();
      await square(page, 'e2').waitFor();
      return { ctx, page };
    };
    // ganz im ersten Bildschirm und in einer Live-Region, das Brett in voller Breite
    const shown = async (page: Page, text: string) => {
      const line = page.locator('[aria-live="polite"] p', { hasText: text });
      await line.waitFor();
      await settled(page);
      const { width, height } = page.viewportSize()!;
      const box = (await line.boundingBox())!;
      assert.ok(box.y >= 0 && box.y + box.height <= height, `${width}×${height}: „${text}“ nicht im ersten Bildschirm (${Math.round(box.y + box.height)} px)`);
      assert.ok((await page.locator('.board').boundingBox())!.width >= width - 5, `${width}×${height}: Brett nicht in voller Breite`);
    };
    for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
      at(`${size.width}×${size.height}: Hinweis`);
      const { ctx, page } = await open(size, saved(white, black, [], false));
      await shown(page, 'Jetzt einsetzbar: Schildträger');
      assert.ok(await page.locator('p.status').isHidden(), 'Statuszeile neben dem Hinweis');
      at(`${size.width}×${size.height}: Karteneinsatz`);
      await page.locator('.a-abil .tile.hero').click();
      await square(page, 'e2').click();
      await page.locator('.a-abil .tile.hero').click();
      await shown(page, 'Weiß hat Schildträger eingesetzt');
      await shown(page, 'Sein Bauer und seine Nachbarn');
      await ctx.close();
    }
    // Kurzes Handy: Einsatz und eigener Hinweis stehen zugleich an; nur der Einsatz erscheint, sonst rutscht das Brett
    at('360×640: Einsatz und Hinweis zugleich');
    const both = await open({ width: 360, height: 640 }, saved(white, white, [{ t: 'hero', from: e2 }], false));
    await shown(both.page, 'Weiß hat Schildträger eingesetzt');
    await both.page.locator('.a-abil .tile.hero.ready').waitFor();
    await settled(both.page);
    assert.equal(await both.page.locator('.news p').count(), 1, 'zwei Kartenmeldungen am kurzen Handy');
    await both.ctx.close();
    at('gegen Bot');
    const bot = await open({ width: 390, height: 844 }, saved(white, black, [{ t: 'hero', from: e2 }], true));
    await shown(bot.page, 'Pip hat Schildträger eingesetzt');
    await bot.ctx.close();
    at('Spiegelpartie');
    const mirror = await open({ width: 390, height: 844 }, saved(white, white, [], false));
    await shown(mirror.page, 'Jetzt einsetzbar: Schildträger');
    await mirror.ctx.close();
    ok('Kartenmeldung am Handy: Hinweis und gegnerischer Einsatz statt der Statuszeile, auch gegen Bot und in der Spiegelpartie');
  });

  // Kleinstes Handy 360x640: Startknopf ohne Scrollen sichtbar, kein horizontaler Überlauf, keine „Elo“-Beschriftung bei Bots
  await section('Kleinstes Handy', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    const page = watch(await ctx.newPage(), 'small-home');
    await page.goto(base);
    const start = page.getByRole('button', { name: 'Partie starten' });
    await start.waitFor();
    await settled(page);
    const box = await start.boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 640, 'Startknopf bei 360x640 nicht sichtbar');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, 'horizontaler Überlauf bei 360x640');
    assert.equal(await page.getByRole('radio', { name: /Elo/ }).count(), 0, 'Bot-Kachel nennt noch „Elo“');
    ok('Kleinstes Handy: Start sichtbar, kein Überlauf');

    at('Partie bei 360 px');
    // Partie bei 360 px: Brett randlos, Fähigkeiten-Leiste flach und sichtbar, Gegnerkarten als Icon-Zeile, kein Überlauf
    await start.click();
    await square(page, 'e2').waitFor();
    assert.ok(((await page.locator('.board').boundingBox())?.width ?? 0) >= 355, 'Brett bei 360 px nicht in voller Breite');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, 'horizontaler Überlauf in der Partie bei 360 px');
    const tiles = await page.locator('.a-abil .tile').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    assert.ok(tiles.length === 3 && tiles.every((r) => r.height <= 56 && r.bottom <= 640), 'Fähigkeiten-Leiste bei 360x640 nicht flach im ersten Bildschirm: ' + JSON.stringify(tiles));
    // Erklärung zu Ladung/entwickelt: Evolution-Kachel per Tastatur (Fokus + Enter) und per Tippen aufklappbar, Screenreader liest sie per aria-describedby
    const evo = page.locator('.a-abil .tile.evo');
    const whyId = await evo.getAttribute('aria-describedby');
    assert.ok(whyId, 'Evolution-Kachel ohne aria-describedby');
    const why = page.locator('#' + whyId);
    assert.match((await why.textContent()) ?? '', /Ladung ist der Fortschritt/, 'Evolution-Kachel ohne beschriebene Ladungsregel');
    assert.ok(await why.isHidden(), 'Erklärung schon vor dem Aufklappen sichtbar');
    await evo.focus();
    await page.keyboard.press('Enter');
    await why.waitFor({ state: 'visible' });
    assert.equal(await evo.getAttribute('aria-expanded'), 'true');
    await evo.tap();
    await why.waitFor({ state: 'hidden' });
    await page.locator('.a-opp .icons').click();
    await page.getByRole('dialog').waitFor();
    ok('Partie bei 360 px: Brett randlos, Fähigkeiten-Leiste sichtbar, Gegnerkarten als Icon-Zeile');
    await ctx.close();
  });

  // Ganze Partie nur mit der Tastatur: Pfeile bewegen auf dem Brett nur den Fokus, außerhalb blättern sie im Zugverlauf
  await section('Partie per Tastatur', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
    const page = watch(await ctx.newPage(), 'keyboard');
    await page.goto(base + '#local');
    await page.locator('.page-actions .btn-primary').click(); // Spiegelpartie mit den gewürfelten, durch PIN_PAGE festen Karten
    await square(page, 'e2').waitFor();
    const history = page.locator('.hist-bar');
    const onBoard = () => page.evaluate(() => !!document.activeElement?.matches('.board .sq'));
    const tabToBoard = async (key: 'Tab' | 'Shift+Tab') => {
      for (let i = 0; i < 30 && !(await onBoard()); i++) await page.keyboard.press(key);
      assert.ok(await onBoard(), 'Brett per Tab nicht erreichbar');
    };
    // Vom fokussierten Feld mit den Pfeiltasten zum Zielfeld (Weiß unten)
    const goTo = async (to: string) => {
      const from = await page.evaluate(() => document.activeElement!.getAttribute('aria-label')!.slice(0, 2));
      const dx = to.charCodeAt(0) - from.charCodeAt(0), dy = Number(to[1]) - Number(from[1]);
      for (let i = 0; i < Math.abs(dy); i++) await page.keyboard.press(dy > 0 ? 'ArrowUp' : 'ArrowDown');
      for (let i = 0; i < Math.abs(dx); i++) await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
      assert.equal(await history.count(), 0, `Pfeiltasten auf dem Weg nach ${to} blättern im Zugverlauf`);
      assert.match((await page.evaluate(() => document.activeElement!.getAttribute('aria-label'))) ?? '', new RegExp('^' + to), `Fokus nicht auf ${to}`);
    };
    const play = async (from: string, to: string) => {
      await goTo(from);
      await page.keyboard.press('Enter');
      await goTo(to);
      await page.keyboard.press('Enter');
      await page.waitForFunction((sq) => /^.., (?!Zug möglich)/.test(document.querySelector(`.board [aria-label^="${sq}"]`)?.getAttribute('aria-label') ?? ''), to);
    };

    await tabToBoard('Tab');
    await play('e2', 'e4');
    await play('e7', 'e5');
    await play('f1', 'c4');
    await play('b8', 'c6');
    ok('Tastatur: vier Züge, der Zugverlauf bleibt stehen');

    // Karteneinsatz: Bollwerk (die festgelegten Karten) auf den Turm h1, „Einsetzen“ und Figurenwahl nur per Tastatur
    at('Karteneinsatz per Tastatur');
    const use = page.getByRole('button', { name: /Bollwerk einsetzen/ });
    const tabToUse = async () => {
      for (let i = 0; i < 30 && !(await use.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
    };
    await tabToUse(); // mehrere Türme: erst werden sie markiert
    await tabToBoard('Shift+Tab');
    await goTo('h1');
    await page.keyboard.press('Enter');
    await tabToUse(); // ohne Ziel: der zweite Druck spielt die Fähigkeit
    await page.locator('.a-moves').getByText(/Bollwerk/).first().waitFor();
    await tabToBoard('Shift+Tab');
    await play('g8', 'f6');
    await play('g1', 'f3');
    assert.equal(await history.count(), 0, 'Zugverlauf steht nicht mehr am Ende');
    ok('Tastatur: Karteneinsatz und weitere Züge');

    // Außerhalb des Bretts blättern die Pfeile weiter durch den Verlauf
    at('Verlauf außerhalb des Bretts');
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press('ArrowLeft');
    await history.waitFor();
    await page.keyboard.press('ArrowRight');
    await history.waitFor({ state: 'detached' });
    ok('Tastatur: außerhalb des Bretts blättern die Pfeile im Verlauf');
    await ctx.close();
  });

  // Fähigkeiten-Leiste am Handy: jeder Kartenname (auch als „… einsetzen“) und jeder Status steht vollständig in seiner Kachel, ohne Wortbruch.
  // Die Texte aller Karten und Zustände werden in die Kacheln einer laufenden Partie gesetzt, statt jeden Zustand zu erspielen.
  await section('Fähigkeiten-Leiste am Handy', async () => {
    for (const lang of ['de', 'en'] as const) {
      const tr = t(lang);
      const ctx = await known({ locale: lang === 'de' ? 'de-DE' : 'en-US', serviceWorkers: 'block', viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
      const page = watch(await ctx.newPage(), 'kacheln');
      await page.goto(base);
      await page.getByRole('button', { name: tr.startMatch }).click();
      await page.locator('.a-abil .tile.champ').waitFor();
      const statuses = [tr.abilArmed, tr.abilHere, tr.abilNotYourTurn, tr.abilInsteadMove, tr.abilNoTarget, tr.chipUsed, chipWaitText(8, lang)];
      const cases = cardCatalog(lang).flatMap((slot) => slot.opts.map((card) => ({
        slot: slot.id,
        names: slot.id === 'evo' ? [card.name] : [card.name, tr.abilUse.replace('{name}', card.name)],
        statuses: slot.id === 'evo' ? [evoChargeShortText(0, 4, lang), evoProgressText(8, 8, 4, lang), tr.evoNoneLeft] : statuses,
      })));
      const whole = async (view: Page, where: string) => {
        const bad = await view.evaluate((cases) => cases.flatMap(({ slot, names, statuses }) => {
          const tile = document.querySelector<HTMLElement>('.bar .tile.' + slot)!;
          const name = tile.querySelector<HTMLElement>('b')!;
          const status = tile.querySelector<HTMLElement>('.sb')!;
          const statusText = [...status.childNodes].reverse().find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!;
          const inside = (el: HTMLElement) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const box = tile.getBoundingClientRect();
            return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1 // gerundete Zeilenhöhe
              && [...range.getClientRects()].every((r) => r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom);
          };
          const wordsWhole = (node: Node) => [...node.textContent!.matchAll(/\S+/g)].every((m) => {
            const range = document.createRange();
            range.setStart(node, m.index);
            range.setEnd(node, m.index + m[0].length);
            return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size === 1;
          });
          return names.flatMap((n) => statuses.flatMap((s) => {
            name.textContent = n;
            statusText.textContent = s;
            return inside(name) && inside(status) && wordsWhole(name.firstChild!) && wordsWhole(statusText) ? [] : [`${n} / ${s}`];
          }));
        }), cases);
        assert.deepEqual(bad.slice(0, 5), [], `${where}: ${bad.length} Kacheltexte abgeschnitten oder mitten im Wort umbrochen`);
      };
      for (const width of [360, 390, 414]) {
        at(`${lang} bei ${width} px`);
        await page.setViewportSize({ width, height: 640 });
        await whole(page, `${lang} bei ${width} px`);
      }
      at(`${lang} bei 1280×800`); // unter dem Brett ist die Leiste auch am Desktop schmal
      await page.setViewportSize({ width: 1280, height: 800 });
      await whole(page, `${lang} bei 1280×800`);
      // Rätsel quer: Die Leiste steht in der Seitenspalte und ist viel schmaler als das Fenster.
      // Ein Tag, dessen Rätsel alle drei Kacheln zeigt
      at(`${lang}: Rätsel bei 844×390`);
      const day = new Date(2026, 0, 1, 12);
      while (Object.values(dailyPuzzle(day).setup.loadout[dailyPuzzle(day).setup.turn]).filter(Boolean).length < 3) day.setDate(day.getDate() + 1);
      const puzzle = watch(await ctx.newPage(), 'kacheln-raetsel'); // eigener Tab: die laufende Partie behielte den Bildschirm
      await puzzle.clock.setFixedTime(day);
      await puzzle.setViewportSize({ width: 844, height: 390 });
      await puzzle.goto(base + '#puzzles/daily');
      await puzzle.locator('.abar .tile.champ').waitFor();
      await whole(puzzle, `${lang}: Rätsel bei 844×390`);
      await ctx.close();
    }
    ok('Fähigkeiten-Leiste am Handy: Namen und Status aller Karten vollständig (360, 390, 414 px und Rätsel quer, DE und EN)');
  });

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
    await host.getByRole('radio', { name: 'Weiß' }).click(); // Voreinstellung ist Zufall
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
    const before = await boardText(watcher);
    await move(watcher, 'g1', 'f3'); // Zuschauer kann nicht ziehen
    await watcher.waitForTimeout(300); // Dass nichts passiert, hat keinen Zustand zum Warten; die Pause gibt einem fälschlichen Zug Zeit anzukommen
    assert.equal(await boardText(watcher), before, 'Zuschauer darf nicht ziehen');
    ok('Zuschauer: sieht Züge, kann nicht ziehen, Spieler sehen die Zahl');
    await ctx.close();
  });

  // Eingeladener Neuling: Einführungssatz, Weg zu den Regeln, eigene Karten in der Lobby und vor dem ersten Zug; Wiederkehrende ohne Satz
  await section('Gastlobby für Neue', async () => {
    const ctx = await newContext({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const host = watch(await ctx.newPage(), 'gastlobby-host');
    await host.goto(base + '?net=local#online');
    await host.getByRole('button', { name: 'Raum erstellen' }).click();
    await host.waitForURL(/#room=/);
    const link = await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
    const guest = watch(await ctx.newPage(), 'gastlobby-guest');
    await ownStorage(guest, 'guest');
    await guest.goto(link);
    const lead = guest.getByText(t('de').firstLead);
    await lead.waitFor();
    at('Regeln aus der Gastlobby');
    await guest.locator('.guest-intro').getByRole('button', { name: 'Regeln' }).click();
    await guest.getByRole('dialog').waitFor();
    await guest.keyboard.press('Escape');
    await guest.getByRole('dialog').waitFor({ state: 'detached' });
    at('eigene Karten in der Lobby');
    await host.getByRole('radio', { name: t('de').formatFree }).click();
    const lobbyCards = guest.locator('.guest-intro .card-gists li');
    const texts = async (items: typeof lobbyCards) => (await items.allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
    const expected = (lo: Parameters<typeof loadoutCards>[0]) => loadoutCards(lo, 'de').map((c) => `${c.label} · ${c.name}: ${c.gist}`);
    await lobbyCards.first().waitFor();
    assert.deepEqual(await texts(lobbyCards), expected({ evo: 'n', hero: 'b', champ: 'k' }), 'Kurzsätze der eigenen Karten');
    // Spiegelpartie: die Karten stehen erst beim Start fest
    await host.getByRole('radio', { name: 'Spiegelpartie' }).click();
    await lobbyCards.first().waitFor({ state: 'detached' });
    await host.getByRole('radio', { name: 'Weiß' }).click();
    const start = host.getByRole('button', { name: 'Partie starten' });
    await start.click();
    at('Karten vor dem ersten Zug');
    const sheet = guest.getByRole('dialog', { name: 'Deine Karten' });
    await sheet.waitFor();
    const shown = await texts(sheet.locator('.card-gists li'));
    const mine = await guest.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.startsWith('guest:s27:match:'))?.[1] ?? 'null'));
    assert.deepEqual(shown, expected(mine.start.b.loadout), 'gezeigte Karten sind nicht die eigenen');
    assert.equal(shown.length, 3);
    await sheet.getByRole('button', { name: 'Schließen' }).click();
    await move(host, 'e2', 'e4');
    await move(guest, 'e7', 'e5');
    await host.waitForFunction(() => document.querySelector('.board [aria-label^="e5"]')?.getAttribute('aria-label')?.includes(','));
    assert.equal(await sheet.count(), 0, 'Karten-Blatt kehrt wieder');
    at('Wiederkehrende');
    const back = watch(await (await known({ locale: 'de-DE', serviceWorkers: 'block' })).newPage(), 'gastlobby-wieder');
    await back.goto(base + '?net=local#room=abcdef');
    await back.getByRole('button', { name: 'Verlassen' }).waitFor();
    assert.equal(await back.getByText(t('de').firstLead).count(), 0, 'Wiederkehrende sehen den Einführungssatz');
    await back.context().close();
    ok('Gastlobby: Satz, Regeln und Karten für Neue, nichts davon für Wiederkehrende');
    await ctx.close();
  });

  await section('Wartezustände im Raum', () => smokeRoom(base, known, watch, at));
  ok('Leerer Raum erklärt sich mit Bot-Ausweg, dritte Person liest „Raum ist voll“ und schaut zu');
  await section('Warteschlange am Handy', () => smokeQueue(browser, watch, STEP_MS, at));
  ok('Warteschlange: Fehler, Suchstatus und Ausweg nach 30 s bei 375×740 sichtbar');

  // Übergabe-Link: Partie in Tab A (Weiß) gegen Tab B, Übergabe von A nach Tab C, Zug von C kommt bei B an, A schweigt
  await section('Übergabe-Link', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
    const a = watch(await ctx.newPage(), 'ho-a');
    await a.goto(base + '?net=local#online');
    await a.getByRole('button', { name: 'Raum erstellen' }).click();
    await a.waitForURL(/#room=/);
    const link = await a.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
    const b = watch(await ctx.newPage(), 'ho-b');
    await b.goto(link);
    await a.getByRole('radio', { name: 'Weiß' }).click();
    const start = a.getByRole('button', { name: 'Partie starten' });
    await a.waitForFunction(() => {
      const x = [...document.querySelectorAll('button')].find((y) => y.textContent?.trim() === 'Partie starten');
      return x && !(x as HTMLButtonElement).disabled;
    });
    at('Raum offen, Partie starten');
    await start.click();
    await square(a, 'e2').waitFor();
    await square(b, 'e7').waitFor();
    await move(a, 'e2', 'e4');
    await b.waitForFunction(() => document.querySelector('.board [aria-label^="e4"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 10_000 });
    await move(b, 'e7', 'e5');
    await a.waitForFunction(() => document.querySelector('.board [aria-label^="e5"]')?.getAttribute('aria-label')?.includes(','), null, { timeout: 10_000 });

    at('Züge vor der Übergabe');
    await a.getByRole('button', { name: '⋯ Partie' }).click();
    await a.getByRole('button', { name: 'Auf anderem Gerät fortsetzen' }).click();
    await a.getByRole('alert').filter({ hasText: 'Jeder, der ihn öffnet' }).waitFor();
    const handover = await a.getByRole('textbox', { name: 'Übergabe-Link kopieren' }).inputValue();
    assert.match(handover, /#handover=/);
    await a.getByRole('button', { name: 'Schließen' }).click();

    at('Übergabe-Link erzeugt');
    const c = watch(await ctx.newPage(), 'ho-c');
    await c.goto(handover);
    await c.waitForURL(/#room=/);
    await square(c, 'e4').waitFor();
    await a.getByText('Partie auf anderem Gerät fortgesetzt').waitFor();
    const frozen = await boardText(a);
    await move(a, 'g1', 'f3'); // altes Gerät sendet nichts mehr
    await a.waitForTimeout(300); // wie beim Zuschauer: auf „nichts passiert“ lässt sich nicht warten
    assert.equal(await boardText(a), frozen, 'altes Gerät darf nicht mehr ziehen');
    // Neues Gerät ist verbunden und am Zug (Weiß): Zug erscheint bei B
    await c.waitForFunction(() => !document.querySelector('.warn'));
    await move(c, 'g1', 'f3');
    await b.waitForFunction(() => document.querySelector('.board [aria-label^="f3"]')?.getAttribute('aria-label')?.includes(','));
    ok('Übergabe-Link: Tab C übernimmt den Sitz von Tab A, Zug kommt bei B an, A schweigt');

    // Manipulierter Link wird mit klarer Meldung abgewiesen
    const bad = watch(await ctx.newPage(), 'ho-bad');
    await bad.goto(base + '?net=local#handover=' + handover.split('#handover=')[1].slice(0, -7));
    await bad.getByRole('alert').filter({ hasText: 'Übergabe-Link ist ungültig' }).waitFor({ timeout: 10_000 });
    ok('Übergabe-Link: manipulierter Link wird abgewiesen');
    await ctx.close();
  });

  // Grundkurs: Lernen-Seite verlinkt ihn, erste Aufgabe lösen (e2-e4), Fortschritt wird gespeichert
  await section('Grundkurs, Kartenkurs, Kampagne', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
    const page = watch(await ctx.newPage(), 'basics');
    await page.goto(base + '#learn');
    await page.waitForFunction(() => document.title === 'Lernen – Gambit Ascend');
    await page.getByRole('link', { name: /Grundkurs/ }).first().click();
    await page.waitForURL(/#puzzles\/basics/);
    await page.waitForFunction(() => document.title === 'Grundkurs – Gambit Ascend' && document.activeElement?.tagName === 'H1');
    ok('Dokumenttitel folgt der Route, Fokus auf der Überschrift');
    assert.equal(await page.getByRole('button', { name: 'Ausprobieren' }).count(), 0, 'Grundkurs: kein Ausprobieren-Knopf');
    await square(page, 'e2').waitFor();
    await move(page, 'e2', 'e4');
    await page.waitForFunction(() => (localStorage.getItem('s27:basics') ?? '').includes('basics-pieces-pawn'), null, { timeout: 10_000 });
    ok('Grundkurs: Aufgabe gelöst und gespeichert');
    at('Kartenkurs');
    // Kartenkurs: Aufgabe startet sofort, Brett ist bedienbar
    await page.goto(base + '#puzzles/tutorial');
    await page.locator('.board.can').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Ausprobieren' }).count(), 0, 'Kartenkurs: kein Ausprobieren-Knopf');
    ok('Kartenkurs: Aufgabe sofort bedienbar, kein Ausprobieren');
    // Aufgabe groß über dem Brett, Figur und Zielfeld markiert; Vorführung (Geisterzug) läuft beim Laden, danach „Jetzt du“, „Nochmal zeigen“ wiederholt sie
    await page.locator('.task-big').waitFor();
    await page.locator('.sq.task-piece').waitFor();
    await page.locator('.sq.task-to').waitFor();
    await page.locator('.demo-msg').filter({ hasText: 'Jetzt du' }).waitFor();
    await page.getByRole('button', { name: 'Nochmal zeigen' }).click();
    await page.locator('.demo-msg').filter({ hasText: 'Schau zu' }).waitFor();
    assert.equal(await page.locator('.board.can').count(), 0, 'Vorführung: Brett gesperrt');
    await page.locator('.demo-msg').filter({ hasText: 'Jetzt du' }).waitFor();
    await page.locator('.board.can').waitFor();
    ok('Kartenkurs: Aufgabe groß, Markierung, Vorführung und Nochmal zeigen');
    at('Grundkurs-Abschluss');
    // Fertiger Grundkurs öffnet auf dem Abschluss; „Nochmal von vorn“ startet bei Aufgabe 1 und lässt den Fortschritt stehen
    const all = JSON.stringify(BASICS_TASKS.map((t) => t.id));
    await page.evaluate((v) => localStorage.setItem('s27:basics', v), all);
    await page.goto(base + '#puzzles/basics');
    await page.reload();
    await page.getByRole('heading', { name: 'Grundkurs geschafft' }).waitFor();
    assert.equal(await page.locator('.board').count(), 0, 'Abschluss zeigt kein Brett');
    assert.equal(await page.locator('.done-box a.btn-primary').count(), 1, 'genau ein nächster Schritt');
    await page.getByRole('button', { name: 'Nochmal von vorn' }).click();
    await page.locator('.board.can').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('s27:basics')), all, 'Fortschritt bleibt erhalten');
    ok('Grundkurs: Abschluss statt Aufgabe 1, Nochmal von vorn behält den Fortschritt');
    at('Kampagnen-Abschluss');
    // Fertige Kampagne öffnet auf demselben Abschluss, startet keine Partie; „Nochmal von vorn“ zeigt die Kapitel
    await page.evaluate(() => localStorage.setItem('s27:campaign', '8'));
    await page.goto(base + '#campaign');
    await page.reload();
    await page.getByRole('heading', { name: 'Kampagne geschafft' }).waitFor();
    assert.equal(await page.locator('.board').count(), 0, 'Kampagnen-Abschluss startet keine Partie');
    assert.equal(await page.locator('.done-box a.btn-primary').count(), 1, 'Kampagne: genau ein nächster Schritt');
    await page.getByRole('button', { name: 'Nochmal von vorn' }).click();
    await page.locator('.chapters').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('s27:campaign')), '8', 'Kampagnenstand bleibt erhalten');
    ok('Kampagne: Abschluss statt Partie, Nochmal von vorn zeigt die Kapitel');
    await ctx.close();
  });

  // Falscher Zug: Feld blinkt rot; Grundkurs nennt den Grund, Tägliches Rätsel den allgemeinen Satz, Rush nur das Aufblinken
  await section('Falscher Zug', async () => {
    const ctx = await newContext({ locale: 'de-DE', serviceWorkers: 'block' });
    // Der rote Rand steht nur kurz (700 ms, in Rush nur bis zum nächsten Rätsel); ein Beobachter in der Seite merkt ihn sich, damit eine langsame CI ihn nicht verpasst
    await ctx.addInitScript(() => {
      new MutationObserver(() => { if (document.querySelector('.sq.flash')) (window as unknown as { flashSeen: boolean }).flashSeen = true; })
        .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    });
    const page = watch(await ctx.newPage(), 'wrong');
    const flashSeen = (timeout: number) => page.waitForFunction(() => (window as unknown as { flashSeen?: boolean }).flashSeen === true, null, { timeout });
    const resetFlash = async () => {
      await page.locator('.sq.flash').waitFor({ state: 'detached' }); // ein noch stehender Rand vom letzten Teil setzte den Merker sonst gleich wieder
      await page.evaluate(() => { (window as unknown as { flashSeen?: boolean }).flashSeen = false; });
    };
    await page.goto(base);
    const kingId = 'basics-pieces-king';
    await page.evaluate((v) => localStorage.setItem('s27:basics', v), JSON.stringify(BASICS_TASKS.filter((t) => t.id !== kingId).map((t) => t.id)));
    await page.goto(base + '#puzzles/basics');
    await page.reload();
    await move(page, 'e4', 'd4');
    await page.waitForFunction(() => document.getAnimations().some((a) => (a.effect as KeyframeEffect | null)?.target?.classList.contains('pc')), null, { timeout: 2000 });
    await flashSeen(2000);
    await page.locator('.fb.wrong').filter({ hasText: 'd4' }).waitFor();
    ok('Grundkurs: König d4 statt d5 blinkt rot und nennt den Grund');

    at('Tägliches Rätsel');
    const daily = dailyPuzzle(new Date());
    const st = buildPuzzleState(daily.setup);
    const bad = legalActions(st).find((a) => a.t === 'move' && !a.promo && !daily.steps[0].accept.some((ok) => sameAction(ok, a)));
    assert.ok(bad && bad.t === 'move');
    await page.goto(base + '#puzzles/daily');
    await resetFlash();
    await move(page, sqName(bad.from), sqName(bad.to));
    await flashSeen(2000);
    await page.locator('.fb.wrong').filter({ hasText: 'zurückgenommen' }).waitFor();
    ok('Tägliches Rätsel: falscher Zug blinkt rot, allgemeiner Satz');

    at('Puzzle Rush');
    await page.goto(base + '#puzzles/rush');
    await page.getByRole('button', { name: 'Start' }).click();
    await resetFlash();
    let flashed = false;
    for (let i = 0; i < 24 && !flashed; i++) {
      await page.locator('.board.can .sq.own').first().waitFor(); // erst wenn das Brett Züge annimmt (Gegenzug/Animation vorbei)
      const owns = page.locator('.board .sq.own');
      await owns.nth(i % (await owns.count())).click(); // reihum andere Figuren, falls eine keinen Zug hat
      await page.locator('.board [aria-pressed="true"]').waitFor({ timeout: 2000 }).catch(() => {}); // Ziele erst zählen, wenn die Auswahl angekommen ist
      const tgt = page.locator('.board .sq.move, .board .sq.cap').last(); // letzter Zielzug: seltener die Lösung als der erste
      if (await tgt.count()) await tgt.click();
      flashed = await flashSeen(700).then(() => true, () => false);
      if (!flashed) await page.keyboard.press('Escape');
    }
    assert.ok(flashed, 'Rush: kein Aufblinken');
    assert.equal(await page.locator('.fb.wrong').count(), 0, 'Rush: kein Erklärkasten');
    ok('Rush: falscher Zug blinkt rot, kein Erklärkasten');
    await ctx.close();
  });

  // Rätsel, Kurse und Rush am Handy: Rückmeldung, Start, Uhr und Brett stehen ohne Scrollen im Bild (hoch und quer)
  await section('Rätsel am Handy', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
    const page = watch(await ctx.newPage(), 'raetsel-handy');
    // Ganz im Bild und in der Mitte nicht verdeckt (auch nicht von der Tab-Leiste)
    const inView = async (sel: string, what: string) => {
      await page.locator(sel).first().waitFor();
      await settled(page);
      assert.ok(await page.locator(sel).first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        // auch knapp über der Unterkante: dort liegt am Handy die Tab-Leiste
        return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
          && [r.y + r.height / 2, r.bottom - 3].every((y) => el.contains(document.elementFromPoint(r.x + r.width / 2, y)));
      }), `${what} nicht ohne Scrollen sichtbar`);
    };
    const task = TUTORIAL_PUZZLES.find((p) => p.steps.length === 1 && p.steps[0].accept[0].t === 'move')!;
    const right = task.steps[0].accept[0];
    const wrong = legalActions(buildPuzzleState(task.setup)).find((a) => a.t === 'move' && !task.steps[0].accept.some((x) => sameAction(x, a)));
    assert.ok(right.t === 'move' && wrong?.t === 'move');
    await page.goto(base);
    await page.evaluate((v) => localStorage.setItem('s27:solved', v), JSON.stringify(TUTORIAL_PUZZLES.filter((p) => p !== task).map((p) => p.id)));
    await page.goto(base + '#puzzles/tutorial');
    await page.locator('.board.can').waitFor();
    const margin = await page.locator('.task-big').evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return Math.min(...[...range.getClientRects()].flatMap((r) => [r.left, innerWidth - r.right]));
    });
    assert.ok(margin >= 12, `Aufgabentext nur ${margin} px vom Rand`);
    await move(page, sqName(wrong.from), sqName(wrong.to));
    await inView('.fb.wrong', 'Rückmeldung nach falschem Zug');
    await inView('.board', 'Brett für den nächsten Versuch');
    await move(page, sqName(right.from), sqName(right.to));
    await inView('.fb.ok', 'Rückmeldung nach richtigem Zug');
    await inView('.fb.ok .next-btn', 'Weiter-Knopf');
    ok('Rätsel bei 390×664: Rückmeldung und Weiter ohne Scrollen, Aufgabentext mit Rand');

    at('Rush hochkant und quer');
    for (const [width, height] of [[390, 664], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.goto(base + '#puzzles/rush');
      await page.reload();
      await inView('.mode-box .next-btn', `Rush-Start bei ${width}×${height}`);
      await page.getByRole('button', { name: 'Start' }).click();
      await page.locator('.board.can').waitFor();
      for (const sel of ['.rush-time', '.rush-lives', '.board']) await inView(sel, `${sel} im Rush bei ${width}×${height}`);
    }
    ok('Rush: Start sichtbar, danach Uhr, Leben und Brett im Bild');

    at('Querformat');
    for (const route of ['tutorial', 'basics', 'daily', 'rush', '']) {
      await page.goto(base + '#puzzles' + (route && '/' + route));
      await page.reload();
      await page.locator('.board').waitFor();
      await settled(page);
      const bad = await page.evaluate(() => {
        const boxes = ['.pz-top', '.task-big', '.mode-box', '.board', '.abar', '.side'].flatMap((sel) => {
          const r = document.querySelector('.pz-page ' + sel)?.getBoundingClientRect();
          return r && r.width && r.height ? [{ sel, r }] : [];
        });
        const hit = boxes.flatMap((a, i) => boxes.slice(i + 1)
          .filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1)
          .map((b) => a.sel + ' über ' + b.sel));
        const width = document.querySelector('.board')!.getBoundingClientRect().width;
        return [...hit, ...(width >= 260 ? [] : [`Brett ${width} px`]), ...(document.documentElement.scrollWidth > innerWidth ? ['Überlauf'] : [])];
      });
      assert.deepEqual(bad, [], `844×390 #puzzles/${route}`);
    }
    ok('Querformat 844×390: Brett mindestens 260 px, nichts überlappt');
    await ctx.close();
  });

  // Kopfmenü: genau Spielen, Lernen, Rangliste; Lernen führt zu allen fünf Übungen, alte Rätsel-Routen bleiben gültig
  await section('Kopfmenü und Tab-Leiste', async () => {
    const ctx = await newContext({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
    const page = watch(await ctx.newPage(), 'nav');
    await page.goto(base);
    const nav = page.locator('header.top nav.grps');
    await nav.getByRole('button', { name: 'Spielen' }).waitFor();
    const items = await nav.locator(':scope > .lk, :scope > .nm > .nm-btn').allInnerTexts();
    assert.deepEqual(items.map((x) => x.trim()).slice(0, 2), ['Spielen', 'Lernen'], 'Kopfmenü: Spielen, Lernen, dann (mit Konto-Dienst) Rangliste');
    assert.equal(await nav.getByText('Rätsel', { exact: true }).count(), 0, 'eigenes Rätsel-Menü ist noch da');
    const learn = nav.getByRole('button', { name: 'Lernen' });
    const targets: [string, RegExp, string][] = [
      ['Grundkurs', /#puzzles\/basics/, 'Grundkurs – Gambit Ascend'], ['Kartenkurs', /#puzzles\/tutorial/, 'Kartenkurs – Gambit Ascend'],
      ['Kampagne', /#campaign/, 'Kampagne – Gambit Ascend'], ['Tagesrätsel', /#puzzles\/daily/, 'Tagesrätsel – Gambit Ascend'], ['Puzzle Rush', /#puzzles\/rush/, 'Puzzle Rush – Gambit Ascend'],
    ];
    await learn.focus();
    await page.keyboard.press('ArrowDown'); // Pfeiltaste öffnet das Menü und fokussiert den ersten Eintrag
    assert.equal(await page.locator('.menu a').count(), 5, 'Lernen-Menü hat nicht genau fünf Einträge');
    for (const [name, url, title] of targets) {
      at('Lernen-Menü: ' + name);
      if ((await page.locator('.menu a').count()) === 0) await learn.click();
      await page.locator('.menu a', { hasText: name }).first().click();
      await page.waitForURL(url);
      await page.waitForFunction((tt) => document.title === tt, title);
      assert.equal(await learn.evaluate((el) => el.closest('.nm')?.classList.contains('cur')), true, name + ': Lernen nicht markiert');
      await headingFocused(page);
      await learn.click();
      await page.locator('.menu a').first().waitFor();
      assert.equal(await page.locator('.menu a[aria-current="page"]').count(), 1, name + ': aria-current am aktiven Punkt');
      await page.keyboard.press('Escape');
    }
    // Alte Rätsel-Liste bleibt per Adresse erreichbar
    await page.goto(base + '#puzzles');
    await page.waitForFunction(() => document.title === 'Rätsel – Gambit Ascend');
    ok('Kopfmenü: Spielen, Lernen mit fünf Einträgen, alte Routen gültig');
    at('Tab-Leiste');
    // Handy: Tab-Leiste Spielen, Lernen, Mehr; Lernen öffnet dieselben fünf Einträge
    await page.setViewportSize({ width: 390, height: 844 });
    const tabs = page.locator('nav.tabs');
    assert.deepEqual((await tabs.locator(':scope > a, :scope > .nm > .nm-btn').allInnerTexts()).map((x) => x.trim()), ['Spielen', 'Lernen', 'Mehr']);
    await headingFocused(page);
    await tabs.getByRole('button', { name: 'Lernen' }).click();
    await page.locator('.tabs .menu a').first().waitFor();
    assert.equal(await page.locator('.tabs .menu a').count(), 5, 'Tab-Leiste: Lernen-Menü');
    ok('Tab-Leiste: Spielen, Lernen, Mehr');
    await ctx.close();
  });

  // Desktop-Kopfzeile: wenige Elemente, Einstellungen mit Kacheln (Pfeiltasten), Regeln-Drawer unter der Kopfzeile
  await section('Desktop-Kopfzeile', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
    const page = watch(await ctx.newPage(), 'header');
    await page.goto(base);
    const head = page.locator('header.top');
    await head.getByRole('button', { name: 'Einstellungen' }).waitFor();
    const n = await head.locator('button, a').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).length);
    assert.ok(n - 1 <= 7, `Kopfzeile hat ${n - 1} Elemente neben dem Logo`); // das Logo zählt nicht mit
    assert.equal(await head.getByRole('button', { name: 'Regeln' }).count(), 0, 'Regeln gehören nur in Partie und Kartenwahl');
    await head.getByRole('button', { name: 'Einstellungen' }).click();
    assert.equal(await page.getByRole('link', { name: 'Alle Einstellungen' }).count(), 1);
    assert.equal(await page.getByRole('link', { name: 'Feedback geben' }).count(), 1);
    const board = page.getByRole('radiogroup', { name: 'Brett' });
    const radios = board.getByRole('radio');
    const on = () => radios.evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-checked') === 'true'));
    const first = await on();
    await radios.nth(first).focus();
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await on(), first, 'Pfeiltaste wählt keine andere Brett-Kachel');
    assert.equal(await board.isVisible(), true, 'Menü schließt nach der Wahl');
    await page.keyboard.press('Escape');
    at('Regeln-Drawer');
    await page.goto(base + '#learn');
    await page.getByRole('button', { name: /^Regeln/ }).first().click();
    const sheet = page.getByRole('dialog', { name: 'Regeln' });
    await sheet.waitFor();
    const [hb, sb] = [await head.boundingBox(), await sheet.boundingBox()];
    assert.ok(hb && sb && sb.y >= hb.y + hb.height - 1, 'Drawer überdeckt die Kopfzeile');
    assert.equal(await head.evaluate((el) => (el as HTMLElement).inert), true, 'Kopfzeile nicht inert');
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });
    assert.equal(await head.evaluate((el) => (el as HTMLElement).inert), false, 'Kopfzeile bleibt inert');
    ok('Kopfzeile: wenige Elemente, Kacheln per Pfeiltasten, Regeln-Drawer unter der Kopfzeile');
    await ctx.close();
  });

  // Reduzierte Bewegung (System-Einstellung und Klasse no-motion): auf der Startseite und in einer Partie läuft keine Animation und kein Übergang länger als 1 ms
  for (const mode of ['system', 'no-motion'] as const) await section('Reduzierte Bewegung (' + mode + ')', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block', reducedMotion: mode === 'system' ? 'reduce' : 'no-preference' });
    const page = watch(await ctx.newPage(), 'motion-' + mode);
    if (mode === 'no-motion') await page.addInitScript(() => localStorage.setItem('s27:motion', 'off')); // Einstellung „ohne Animationen“
    await page.goto(base);
    await page.getByRole('button', { name: 'Partie starten' }).waitFor();
    if (mode === 'no-motion') await page.waitForFunction(() => document.documentElement.classList.contains('no-motion'));
    const slow = () => page.evaluate(() => {
      const ms = (v: string) => v.split(',').map((s) => (s.trim().endsWith('ms') ? parseFloat(s) : parseFloat(s) * 1000));
      return [...document.querySelectorAll('*'), ...[...document.querySelectorAll('*')].flatMap((e) => ['::before', '::after'].map((p) => [e, p] as const))]
        .map((x) => (Array.isArray(x) ? [x[0], getComputedStyle(x[0], x[1])] as const : [x, getComputedStyle(x as Element)] as const))
        .filter(([, cs]) => (cs.animationName !== 'none' && Math.max(...ms(cs.animationDuration)) > 1) || Math.max(...ms(cs.transitionDuration)) > 1)
        .map(([e]) => (e as Element).tagName + '.' + (e as Element).className).slice(0, 5);
    });
    assert.deepEqual(await slow(), [], 'Animation oder Übergang trotz reduzierter Bewegung (Startseite, ' + mode + ')');
    await page.getByRole('button', { name: 'Partie starten' }).click();
    await square(page, 'e2').waitFor();
    assert.deepEqual(await slow(), [], 'Animation oder Übergang trotz reduzierter Bewegung (Partie, ' + mode + ')');
    await ctx.close();
  });
  ok('Reduzierte Bewegung: keine Animation über 1 ms auf Startseite und in der Partie');

  // Rangliste. Offen: Scheitert die Abfrage, erscheinen Fehlertext und „Erneut versuchen“ (auch ohne VITE_SUPABASE_* im Build:
  // dann scheitert schon der Client). Pausiert (src/lib/rankedOpen.ts): Beide Adressen führen mit Erklärung zur Startseite.
  await section('Rangliste', async () => {
    const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
    const page = watch(await ctx.newPage(), 'leaderboard');
    if (RANKED_OPEN) {
      await page.route('**/rest/v1/rpc/leaderboard*', (r) => r.abort());
      await page.goto(base + '#leaderboard');
      await page.getByRole('alert').filter({ hasText: 'konnte nicht geladen werden' }).waitFor({ timeout: 10_000 });
      await page.getByRole('button', { name: 'Erneut versuchen' }).click();
      await page.getByRole('alert').filter({ hasText: 'konnte nicht geladen werden' }).waitFor({ timeout: 10_000 });
      ok('Rangliste: Fehlerfall zeigt Hinweis und Erneut versuchen');
    } else {
      const notice = page.getByRole('alert').filter({ hasText: 'überarbeitet' });
      const redirected = async (how: string) => {
        await notice.waitFor();
        await page.getByRole('button', { name: 'Partie starten' }).waitFor();
        await page.waitForFunction(() => location.hash === '' && document.title === 'Gambit Ascend');
        assert.equal(await page.locator('a[href="#ranked"], a[href="#leaderboard"]').count(), 0, how + ': Einstieg noch sichtbar');
      };
      await page.goto(base + '#leaderboard');
      await redirected('#leaderboard beim Öffnen');
      await notice.getByRole('button', { name: 'Schließen' }).click();
      await notice.waitFor({ state: 'detached' });
      await page.evaluate(() => { location.hash = '#ranked'; });
      await redirected('#ranked in der offenen App');
      await page.locator('header.top nav.grps').getByRole('button', { name: 'Spielen' }).click();
      assert.equal(await page.locator('a[href="#ranked"], a[href="#leaderboard"]').count(), 0, 'Kopfmenü: Einstieg noch sichtbar');
      await page.keyboard.press('Escape');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('nav.tabs').getByRole('button', { name: 'Mehr' }).click();
      await page.locator('.tabs .menu a').first().waitFor();
      assert.equal(await page.locator('a[href="#ranked"], a[href="#leaderboard"]').count(), 0, 'Tab-Leiste: Einstieg noch sichtbar');
      ok('Rangliste pausiert: Adressen führen mit Erklärung zur Startseite, kein Einstieg');
    }
    await ctx.close();
  });

  await section('Update nach Deploy (Service Worker)', () => smokeUpdate(browser, outDir, watch, STEP_MS, at));

  assert.deepEqual(errors, [], 'Fehler in der Seite');
  console.log('\nSmoke-Test ok');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  // Ein hängender Browser darf das Ende nicht aufhalten
  await Promise.race([browser.close().then(() => server.close()), new Promise((done) => setTimeout(done, 5000))]);
  process.exit();
}