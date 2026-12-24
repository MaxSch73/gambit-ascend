import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Action } from '../../src/core/chess.ts';
import { encodeReplay } from '../../src/lib/replay.ts';
import { base, at, ok, section, known, watch, square, settled, shot } from '../smoke-lib.ts';

// Gesicherte Partie zu zweit am Gerät, ein Zug vor der Verwandlung: Schwarz liest danach mit.
// Farbwechsler mit Schach: längster Kurzsatz samt „Schach!“, mit langem Namen der höchste Fall.
await section('Evolutionsmeldung in der Statuszeile am Handy', async () => {
  const lo = { evo: 'b', hero: 'p', champ: 'k' } as const;
  const sq = (n: string) => (Number(n[1]) - 1) * 8 + n.charCodeAt(0) - 97;
  const actions: Action[] = ['e2e4', 'h7h6', 'f1b5', 'h6h5'].map((m) => ({ t: 'move', from: sq(m), to: sq(m.slice(2)) }));
  const game = JSON.stringify({ v: 1, r: encodeReplay({ w: lo, b: lo, actions }), names: ['Maximiliane-Theresia', 'Gast'], me: null, format: 'free', tc: 'none' });
  const texts = {
    de: { resume: /^Partie fortsetzen/, news: 'hat Farbwechsler freigeschaltet. Sein Läufer darf' },
    en: { resume: /^Resume game/, news: 'unlocked Colorchanger. Their bishop may' },
  };
  const boardBox = async (page: Page) => { await settled(page); return (await page.locator('.board').boundingBox())!; };
  for (const [lang, width, height] of [['de', 360, 640], ['en', 360, 640], ['de', 360, 780], ['en', 390, 844]] as const) {
    at(`${lang} ${width}×${height}`);
    const ctx = await known({ locale: lang === 'de' ? 'de-DE' : 'en-US', serviceWorkers: 'block', viewport: { width, height }, hasTouch: true, isMobile: true });
    // nur beim ersten Laden: danach gilt, was die App selbst gesichert hat
    await ctx.addInitScript((g) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('s27:saved', g); } }, game);
    const page = watch(await ctx.newPage(), `evolution-${lang}-${width}`);
    const resume = async () => {
      await page.getByRole('button', { name: texts[lang].resume }).click();
      await square(page, 'b5').or(square(page, 'd7')).first().waitFor();
    };
    await page.goto(base);
    await resume();
    const before = await boardBox(page);
    await square(page, 'b5').click();
    await square(page, 'd7').click();
    const line = page.locator('[aria-live="polite"] p', { hasText: texts[lang].news });
    await line.waitFor();
    const after = await boardBox(page);
    assert.deepEqual([after.width, after.height], [before.width, before.height], 'Brett hat die Größe geändert');
    const box = (await line.boundingBox())!;
    assert.ok(box.y >= 0 && box.y + box.height <= height, `Meldung nicht im ersten Bildschirm (${Math.round(box.y + box.height)} px)`);
    console.log(`    ${lang} ${width}×${height}: Brett ${before.width}×${before.height} bei y=${Math.round(before.y)}, mit Meldung ${after.width}×${after.height} bei y=${Math.round(after.y)}, Meldung ${Math.round(box.height)} px hoch`);
    await shot(page, `evolution-${lang}-${width}x${height}`);

    at(`${lang} ${width}×${height}: Neuladen`);
    await page.reload();
    await resume();
    await settled(page);
    assert.equal(await line.count(), 0, 'Meldung nach dem Neuladen erneut');
    await ctx.close();
  }
  ok('Evolutionsmeldung am Handy: einmal je Verwandlung, Brett behält seine Größe');
});
