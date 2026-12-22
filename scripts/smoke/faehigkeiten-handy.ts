import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { dailyPuzzle } from '../../src/lib/rushPuzzles.ts';
import { cardCatalog } from '../../src/lib/cards.ts';
import { chipWaitText, evoChargeShortText, evoProgressText, t } from '../../src/lib/i18n.ts';
import { base, at, ok, section, known, watch } from '../smoke-lib.ts';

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
