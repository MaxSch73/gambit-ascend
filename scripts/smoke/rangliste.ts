import assert from 'node:assert/strict';
import { RANKED_OPEN } from '../../src/lib/rankedOpen.ts';
import { base, ok, section, known, watch } from '../smoke-lib.ts';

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
