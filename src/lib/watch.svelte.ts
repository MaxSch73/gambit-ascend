// Zuschauermodus: Gastgeber veröffentlicht den Partiestand im Zuschauer-Kanal (`<raum>-watch`), Zuschauer lesen nur mit.
// Zuschauer senden nichts außer `w-hi` (Beitreten). Was sie empfangen, prüft readWatchPayload komplett über play().
// ponytail: Zuschauer können nicht prüfen, wer den Stand sendet; ein anderer Zuschauer könnte eine erfundene, aber regelkonforme
// Partie schicken. Die Spieler betrifft das nie (getrennter Raum). Abhilfe wäre eine Signatur mit einem Schlüssel aus dem Link.
import { untrack } from 'svelte';
import { connectCast, type Cast } from '../net';
import { clockRemaining } from './clock';
import { BEAT_MS, makeWatchPayload, mergeView, readWatchPayload, type WatchClock, type WatchView } from './watch';
import { app } from './session.svelte';
import { send } from './online.svelte';

export const watch = $state({ room: '', view: null as WatchView | null, at: 0 });

let viewerCast: Cast | null = null;
let helloTimer: ReturnType<typeof setInterval> | undefined;

/** Als Zuschauer einem Raum folgen (Adresse `#watch=<raum>`). */
export async function watchRoom(code: string) {
  leaveWatch(false);
  watch.room = code;
  watch.view = null;
  app.screen = 'watch';
  const c = await connectCast(code);
  if (watch.room !== code) return c.leave();
  viewerCast = c;
  c.on('w-state', (d) => {
    const v = readWatchPayload(d);
    if (!v || watch.room !== code) return;
    watch.view = mergeView(watch.view, v);
    watch.at = Date.now();
  });
  const hi = () => c.send('w-hi', {});
  hi();
  // Bis der erste Stand da ist, alle paar Sekunden erneut melden (der Gastgeber kann später kommen)
  helloTimer = setInterval(() => { if (!watch.view) hi(); }, 3000);
}

export function leaveWatch(toHome = true) {
  clearInterval(helloTimer);
  viewerCast?.leave();
  viewerCast = null;
  watch.room = '';
  watch.view = null;
  if (toHome) {
    history.replaceState(null, '', location.pathname + location.search);
    app.screen = 'home';
  }
}

export const watchLink = (room: string) => location.origin + location.pathname + location.search + '#watch=' + room;

// ---------- Gastgeber ----------
let hostCast: Cast | null = null;
let hostRoom = '';
let beatTimer: ReturnType<typeof setInterval> | undefined;

function clockSnap(): WatchClock | null {
  const c = app.clock;
  if (!c || c.tc === 'none') return null;
  const now = Date.now();
  return { ms: { w: clockRemaining(c, 'w', now), b: clockRemaining(c, 'b', now) }, active: c.active, running: c.running };
}

function publish() {
  const g = app.game;
  if (!hostCast || !g?.id) return;
  hostCast.send('w-state', makeWatchPayload(g, clockSnap()));
}

async function syncHostCast(room: string) {
  if (room === hostRoom) return;
  clearInterval(beatTimer);
  hostCast?.leave();
  hostCast = null;
  hostRoom = room;
  app.watchers = 0;
  if (!room) return;
  const c = await connectCast(room);
  if (hostRoom !== room) return c.leave();
  hostCast = c;
  c.onCount = (n) => { app.watchers = n; };
  c.on('w-hi', () => untrack(publish));
  beatTimer = setInterval(publish, BEAT_MS);
}

/** Effekte: Zuschauer-Kanal des Gastgebers öffnen/schließen, Stand nach jeder Änderung senden, Zahl an den Gast. */
export function initWatchEffects() {
  $effect(() => {
    void syncHostCast(app.isHost && app.room ? app.room : '');
  });
  $effect(() => {
    void app.game; void app.clock;
    if (app.isHost) untrack(publish);
  });
  $effect(() => {
    const n = app.watchers;
    send.watchers(n);
  });
}
