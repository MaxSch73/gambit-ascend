import assert from 'node:assert/strict';
import { base, ok, section, known, watch, square } from '../smoke-lib.ts';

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
