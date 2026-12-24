import assert from 'node:assert/strict';
import { base, newContext, at, ok, section, watch, square, move, shot } from '../smoke-lib.ts';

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
  const picked = (name: RegExp) => p2.getByRole('radio', { name }).getAttribute('aria-checked');
  assert.equal(await picked(/Wilma/), 'true', 'Wilma ist nicht vorgewählt');
  await p2.reload();
  await p2.getByRole('button', { name: 'Partie starten' }).waitFor();
  assert.equal(await picked(/Wilma/), 'true', 'Wilma ist nach dem Neuladen nicht vorgewählt');
  await shot(p2, 't187-wilma-nach-neuladen');
  // Eigene Wahl geht vor, auch ohne gestartete Partie
  await p2.getByRole('radio', { name: /Ludo/ }).click();
  await p2.reload();
  await p2.getByRole('button', { name: 'Partie starten' }).waitFor();
  assert.equal(await picked(/Ludo/), 'true', 'eigene Wahl nach dem Neuladen verloren');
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
  // Vorwahl folgt derselben Regel wie „Nochmal“: nach der Niederlage Pip, auch nach dem Neuladen
  const menu = watch(await ctx3.newPage(), 'einführung-vorwahl');
  await menu.goto(base);
  await menu.getByRole('button', { name: 'Partie starten' }).waitFor();
  assert.equal(await menu.getByRole('radio', { name: /Pip/ }).getAttribute('aria-checked'), 'true', 'Pip ist nach der Niederlage nicht vorgewählt');
  await shot(menu, 't187-pip-nach-niederlage');
  await menu.close();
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
