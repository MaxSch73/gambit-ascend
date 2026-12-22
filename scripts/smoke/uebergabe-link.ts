import assert from 'node:assert/strict';
import { base, at, ok, section, known, watch, square, boardText, move } from '../smoke-lib.ts';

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
  await a.getByRole('button', { name: 'Weitere Optionen' }).click();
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
  assert.equal(await boardText(a), frozen, 'altes Gerät darf nicht mehr ziehen');
  // Neues Gerät ist verbunden und am Zug (Weiß): Zug erscheint bei B
  await c.waitForFunction(() => !document.querySelector('.warn'));
  await move(c, 'd2', 'd4');
  await b.waitForFunction(() => document.querySelector('.board [aria-label^="d4"]')?.getAttribute('aria-label')?.includes(','));
  // Hätte A noch gesendet, wäre g1-f3 vor diesem Zug bei B angekommen
  assert.equal((await square(b, 'f3').getAttribute('aria-label'))!.includes(','), false, 'Zug des alten Geräts kommt nicht an');
  ok('Übergabe-Link: Tab C übernimmt den Sitz von Tab A, Zug kommt bei B an, A schweigt');

  // Manipulierter Link wird mit klarer Meldung abgewiesen
  const bad = watch(await ctx.newPage(), 'ho-bad');
  await bad.goto(base + '?net=local#handover=' + handover.split('#handover=')[1].slice(0, -7));
  await bad.getByRole('alert').filter({ hasText: 'Übergabe-Link ist ungültig' }).waitFor({ timeout: 10_000 });
  ok('Übergabe-Link: manipulierter Link wird abgewiesen');
  await ctx.close();
});
