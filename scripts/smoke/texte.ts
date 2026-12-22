import assert from 'node:assert/strict';
import { legalActions, newGame, play, type Action, type Loadout } from '../../src/core/chess.ts';
import { encodeReplay } from '../../src/lib/replay.ts';
import { base, at, ok, section, known, newContext, watch, square, move, shot } from '../smoke-lib.ts';

const phone = { locale: 'de-DE', serviceWorkers: 'block' as const, viewport: { width: 390, height: 844 } };

await section('Texte: erste Partie ohne Format bei „Partie fortsetzen“', async () => {
  const ctx = await newContext(phone);
  const page = watch(await ctx.newPage(), 'texte-erste');
  await page.goto(base);
  await page.getByRole('button', { name: 'Erste Partie' }).click();
  await square(page, 'e2').waitFor();
  await move(page, 'e2', 'e4');
  await page.getByRole('button', { name: 'e4', exact: true }).waitFor();
  await page.reload();
  const resume = page.getByRole('button', { name: /^Partie fortsetzen/ });
  await resume.waitFor();
  assert.ok(!(await resume.textContent())!.includes('Freie Wahl'), 'nennt ein Format: ' + await resume.textContent());
  await shot(page, '147-fortsetzen');
  await ctx.close();
});

await section('Texte: Replay mit versteinerter Figur', async () => {
  const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
  const w: Loadout = { evo: 'p', hero: 'b', champ: 'k' }, none: Loadout = { evo: null, hero: null, champ: null };
  const actions: Action[] = [];
  let s = newGame(w, none);
  for (const [from, to, t] of [['e2', 'e4'], ['e7', 'e5'], ['f1', 'c4'], ['b8', 'c6'], ['c4', 'f7', 'hero']]) {
    const a = legalActions(s).find((x) => x.t === (t ?? 'move') && x.t !== 'resign' && x.from === sq(from) && (x.t === 'hero' ? x.target : x.t === 'move' ? x.to : -1) === sq(to))!;
    assert.ok(a, 'Zug fehlt ' + from + to);
    actions.push(a);
    s = play(s, a)!;
  }
  const ctx = await known(phone);
  const page = watch(await ctx.newPage(), 'texte-replay');
  await page.goto(base + '#replay=' + encodeReplay({ w, b: none, actions }));
  // Figuren liegen als eigene Ebene über den Feldern; versteinert ist hier genau eine
  const frozen = page.locator('.board .pv.frozen');
  await frozen.waitFor();
  assert.equal(await frozen.locator('.n').count(), 1, 'mehr als ein Zähler an der versteinerten Figur');
  assert.equal(await page.getByRole('group', { name: /^Deine Fähigkeiten/ }).count(), 0, 'Replay spricht den Zuschauer an');
  await shot(page, '147-replay-versteinert');
  await ctx.close();
});

await section('Texte: Abwechselnd wählen ohne Namen, Zuschauer und Sieg', async () => {
  const ctx = await known({ locale: 'de-DE', serviceWorkers: 'block' });
  const host = watch(await ctx.newPage(), 'texte-host');
  await host.goto(base + '?net=local#online');
  await host.getByRole('button', { name: 'Raum erstellen' }).click();
  await host.waitForURL(/#room=/);
  const link = await host.getByRole('textbox', { name: 'Einladungslink', exact: true }).inputValue();
  const guest = watch(await ctx.newPage(), 'texte-gast');
  await guest.goto(link);
  await host.getByRole('radio', { name: 'Abwechselnd wählen' }).click();
  await host.getByRole('button', { name: 'Weitere Optionen' }).click();
  await host.getByRole('radio', { name: 'Weiß' }).click();
  await host.getByRole('button', { name: 'Partie starten' }).click();
  at('Wahl offen');
  await guest.getByText(/^Weiß sperrt eine Karte/).waitFor();
  assert.deepEqual(await guest.locator('.side-name').allTextContents(), ['Weiß', 'Schwarz']);
  await shot(guest, '147-wahl-ohne-namen');

  // Freie Wahl für die Partie selbst: neuer Raum ist kürzer als die ganze Wahl durchzuklicken
  await host.getByRole('button', { name: 'Zurück' }).click();
  await host.getByRole('radio', { name: 'Freie Wahl' }).click();
  await host.getByRole('button', { name: 'Partie starten' }).click();
  await square(host, 'e2').waitFor();
  await square(guest, 'e7').waitFor();
  at('Zuschauer');
  const watcher = watch(await ctx.newPage(), 'texte-zuschauer');
  await watcher.goto(base + '?net=local#watch=' + new URL(link).hash.match(/room=([a-z0-9]+)/)![1]);
  await square(watcher, 'e2').waitFor();
  const bar = watcher.locator('.a-abil');
  assert.ok(!(await bar.textContent())!.includes('am Zug bist'), 'Zuschauer wird angesprochen: ' + await bar.textContent());
  assert.equal(await watcher.getByRole('group', { name: /^Deine Fähigkeiten/ }).count(), 0);
  assert.equal(await watcher.getByRole('button', { name: 'Einsetzen' }).count(), 0, '„Einsetzen“ beim Zuschauer');
  await shot(watcher, '147-zuschauer');

  at('Sieg');
  await guest.getByRole('button', { name: '⋯ Partie' }).click();
  const sheet = guest.getByRole('dialog', { name: 'Partie' });
  await sheet.getByRole('button', { name: 'Aufgeben' }).click();
  await sheet.getByRole('button', { name: 'Wirklich aufgeben?' }).click();
  await host.getByRole('dialog', { name: 'Partieergebnis' }).getByRole('heading', { name: 'Du gewinnst' }).waitFor();
  await shot(host, '147-du-gewinnst');
  ok('Texte: ohne Format, ein Zähler, Farben beim Wählen, neutrale Zuschauerkarten, „Du gewinnst“');
  await ctx.close();
});
