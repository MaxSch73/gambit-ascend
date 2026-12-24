import assert from 'node:assert/strict';
import { t } from '../../src/lib/i18n.ts';
import { at, base, known, ok, section, settled, shot, watch } from '../smoke-lib.ts';

// Lernseite auf kleinem Handy (360 px) mit 200 % Browser-Schrift: nichts ragt hinaus, der Fortschritt bleibt in einer Zeile.
await section('Lernseite bei 360 px und 200 % Schrift', async () => {
  for (const lang of ['de', 'en'] as const) {
    at(lang);
    const ctx = await known({ locale: lang === 'de' ? 'de-DE' : 'en-US', viewport: { width: 360, height: 740 }, serviceWorkers: 'block', hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const page = watch(await ctx.newPage(), 'lernen-' + lang);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    await page.goto(base + '#learn');
    await page.getByRole('heading', { level: 1, name: t(lang).navLearn }).waitFor();
    await settled(page);
    const bad = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main *')].flatMap((e) => {
      if (e.closest('svg, .sr') || !e.checkVisibility()) return [];
      const r = e.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(e);
      const out = r.right > document.documentElement.clientWidth + 0.5 || r.left < -0.5;
      const cut = e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1;
      const wrapped = e.matches('.stat, .st, .cnt') && new Set([...range.getClientRects()].map((c) => Math.round(c.top))).size > 1;
      return out || cut || wrapped ? [`${out ? 'ragt hinaus' : cut ? 'abgeschnitten' : 'umgebrochen'}: ${e.tagName.toLowerCase()} „${e.textContent!.trim().slice(0, 30)}“`] : [];
    }).slice(0, 8));
    assert.deepEqual(bad, [], lang);
    await shot(page, 'lernen-gross-' + lang);
    await ctx.close();
  }
});
ok('Lernseite bei großer Schrift vollständig');
