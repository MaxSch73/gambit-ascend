import assert from 'node:assert/strict';
import { t } from '../../src/lib/i18n.ts';
import { encodeReplay, REPLAY_HASH_PREFIX } from '../../src/lib/replay.ts';
import { base, known, ok, section, shot, square, watch, move } from '../smoke-lib.ts';

const tr = t('de');
const desktop = { locale: 'de-DE', serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } } as const;

/** Gastgeber im Warteraum, Gast auf Wunsch über den Einladungslink. */
async function lobby() {
  const ctx = await known(desktop);
  const host = watch(await ctx.newPage(), 'gastgeber');
  await host.goto(base + '?net=local#online');
  await host.locator('main .btn-primary').click();
  await host.waitForURL(/#room=/);
  const invite = await host.locator('input[readonly]').first().inputValue();
  return { ctx, host, async join() {
    const guest = watch(await ctx.newPage(), 'gast');
    await guest.goto(invite);
    return guest;
  } };
}

await section('Remis-Zusage ohne Antwort', async () => {
  const { ctx, host, join } = await lobby();
  const guest = await join();
  await host.getByRole('button', { name: tr.lobbyMore }).click();
  await host.getByRole('radio', { name: tr.white, exact: true }).click();
  await host.getByRole('button', { name: tr.startMatch, exact: true }).click();
  await square(guest, 'e2').waitFor();
  await move(host, 'e2', 'e4');
  await host.getByRole('button', { name: tr.offerDraw }).click();
  const accept = guest.getByRole('button', { name: tr.accept, exact: true });
  await accept.waitFor();
  await host.close(); // der Anbieter schweigt
  await accept.click();
  await guest.getByText(tr.drawAccepted).first().waitFor();
  const resign = guest.getByRole('button', { name: tr.resign, exact: true });
  if (!(await resign.isVisible())) await guest.getByRole('button', { name: tr.gameMenu }).click();
  assert.equal(await resign.isDisabled(), true, 'Aufgeben ginge ins Leere');
  await shot(guest, 'remis-zugesagt');
  await ctx.close();
});

await section('Replay-Link in der Lobby', async () => {
  const { ctx, host } = await lobby();
  const none = { evo: null, hero: null, champ: null };
  const token = encodeReplay({ w: none, b: none, actions: [{ t: 'move', from: 12, to: 28 }] });
  await host.evaluate((hash) => { location.hash = hash; }, REPLAY_HASH_PREFIX + token);
  await host.getByText(tr.replayMode, { exact: true }).first().waitFor();
  assert.ok(host.url().includes(REPLAY_HASH_PREFIX + token), 'Adresse zeigt das Replay');
  // Zurück in die Lobby: der Raum wird neu betreten, mit Verbindung
  await host.goBack();
  await host.waitForURL(/#room=/);
  await host.locator('.lobbystate .conn.waiting').waitFor();
  await ctx.close();
});
ok('Remis-Zusage sperrt Aufgeben, ein Replay-Link verlässt den Raum sauber');
