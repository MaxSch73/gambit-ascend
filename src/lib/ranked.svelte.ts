// Gewertete Partien: Warteschlange (Regeln in queue.ts), Gerätewechsel, Rangliste; die signierten Züge führt das Zugprotokoll (rankedLog.ts).
import { account, joinQueue, leaderboard, leaveQueue, leaveQueueOnExit, loadMatch, matchActs, matchKeys, matchResult, pollQueue, commitSetup, registerKey, reportLoadout, runningMatch, submitRanked, switchKey } from './account.svelte';
import { keyForPly, newKeyPair, ratingChange, signText, verifyText } from '../core/ranked';
import { createRankedLog, NO_LOG, type RankedLog, type RankedServer } from './rankedLog';
import type { Reply } from '../core/rankedFlow';
import { sanitizeLoadout, type Color } from '../core/chess';
import { isToken, makeNonce } from './protocol';
import type { GameFormat } from './modes';
import { clockRemaining, type TimeControlId } from './clock';
import { writeSession } from './storage';
import { app } from './session.svelte';
import { openRoom } from './online.svelte';
import { singleFlight } from './singleFlight';
import { createQueue } from './queue';
// ---------- Gewertete Partie: Zugprotokoll (src/lib/rankedLog.ts) ----------
export const rankedOn = (g: typeof app.game) => !!app.ranked?.key && !app.ranked.done && !!g?.id && g.id === app.ranked.gameId;

const server: RankedServer = {
  submit: submitRanked, keys: matchKeys, acts: matchActs, register: registerKey, commit: commitSetup, report: reportLoadout,
  sleep: (ms) => new Promise((res) => setTimeout(res, ms)), now: () => Date.now(),
};
let inst: { id: string; pub: string; log: RankedLog } | null = null;

/** Nachgeliefertes spielt der Raum ein (online.svelte.ts meldet sich hier an). */
let receive: (match: string, reply: Reply) => Promise<void> | undefined = () => undefined;
export const onServerReply = (fn: typeof receive) => { receive = fn; };
/** Wartet dieses Gerät auf den Server: Gegner nicht direkt verbunden oder eine Uhr abgelaufen. */
const awaitingServer = () => !!app.game && !app.game.s.result
  && (!app.peerConnected || (!!app.clock?.running && clockRemaining(app.clock, app.clock.active, Date.now()) <= 0));

/** Zugprotokoll der gewerteten Partie dieses Geräts (auch ohne laufendes Brett, etwa beim Gerätewechsel), sonst null.
 *  Entsteht aus app.ranked (auch nach Neuladen) und spiegelt seinen Stand dorthin zurück. */
export function rankedLog(): RankedLog | null {
  const r = app.ranked;
  if (!r?.key) return null;
  if (inst?.id !== r.id || inst.pub !== r.key.pub) {
    const id = r.id, pub = r.key.pub;
    inst = {
      id, pub,
      log: createRankedLog({
        match: id, color: r.color, priv: r.key.priv, pub, setup: r.setup, server, saved: r,
        actions: () => (app.game && app.game.id === app.ranked?.gameId ? app.game.actions : []),
        have: () => (app.game && app.game.id === app.ranked?.gameId ? app.game.s.ply : -1),
        urgent: () => !app.ranked?.gameId || awaitingServer(),
        deliver: (reply) => receive(id, reply),
        // Nur die aktuelle Instanz schreibt: nach einem Gerätewechsel (gleiche Partie, neuer Schlüssel) nicht mehr die alte
        onChange: (st) => { if (app.ranked?.id === id && app.ranked.key?.pub === pub) app.ranked = { ...app.ranked, ...st }; },
      }),
    };
  }
  return inst.log;
}

/** Protokoll für diese Partie: das gewertete, sonst eines, das nichts signiert und alles annimmt. */
export const log = (g: typeof app.game): RankedLog => (rankedOn(g) && rankedLog()) || NO_LOG;

let watching: string | null = null;
/** Nach Partieende die verbuchte Wertungsänderung holen (der Server wertet, sobald beide Seiten eingereicht haben); Ergebnis in `app.ratingChange`. */
export async function watchRatingChange() {
  const r = app.ranked;
  const uid = account.userId;
  if (!r || !uid || watching === r.id || app.ratingChange?.match === r.id) return;
  watching = r.id;
  for (let i = 0; i < 10 && app.ranked?.id === r.id; i++) {
    const c = ratingChange(await matchResult(r.id).catch(() => null), uid);
    if (c) { app.ratingChange = { match: r.id, ...c }; break; }
    await new Promise((res) => setTimeout(res, i < 2 ? 1000 : 3000));
  }
  if (watching === r.id) watching = null;
}

/** Karten zur Prüfsumme; bei Spiegelpartie und Abwechselnd wählen zählt nur die Nonce. */
const makeSetup = (format: string) => ({ lo: sanitizeLoadout(format === 'free' ? app.loadout : {}), nonce: makeNonce() });

/** Warteschlange (queue.ts) mit `app`. */
const queue = createQueue({
  view: app,
  server: { join: joinQueue, poll: pollQueue, leave: leaveQueue, leaveOnExit: leaveQueueOnExit, load: loadMatch },
  enter: async (m) => {
    // Schlüssel und Prüfsumme gehen mit dem Protokoll an den Server (rankedLog.ts), bei Fehlschlag erneut. Ohne
    // Schlüssel (keine Signaturen im Browser) kann die Partie nicht beginnen.
    const key = await newKeyPair().catch(() => undefined);
    app.ranked = { ...m, key, setup: makeSetup(m.format) };
    app.onlineFormat = m.format as GameFormat;
    app.onlineTc = m.tc as TimeControlId;
    app.c960 = false; // gewertet nur mit normaler Aufstellung (Server spielt mit newGame ohne 960 nach)
    // Weiß eröffnet den Raum; die Partie beginnt über den Server, auch ohne Direktverbindung
    await openRoom(m.room, m.color === 'w');
  },
});
export const startQueue = () => queue.start();
export const cancelQueue = () => queue.cancel();

// ---------- Gerätewechsel (#34) ----------
// Neues Gerät: neuen Schlüssel registrieren (gilt ab dem nächsten Halbzug), im Raum per `rtake` beweisen, dass man ihn
// besitzt, und den Spielstand per `rrec` von Gegner oder altem Gerät holen. Das alte Gerät erkennt am Server-Schlüssel,
// dass es abgelöst ist. Nachrichten und Handler: room.ts.
const rtakeText = (match: string, nonce: string, at: number) => `take|${match}|${nonce}|${at}`;

/** Laufende gewertete Partie dieses Kontos suchen; null, wenn dieses Gerät sie gerade selbst spielt. */
export async function refreshOngoing() {
  const id = await runningMatch().catch(() => null);
  const r = app.ranked;
  app.ongoing = id && !(r?.id === id && r.key && !r.done) ? id : null;
}

/** Laufende Partie auf diesem Gerät fortsetzen. Ein Doppelklick darf nicht zweimal den Schlüssel wechseln. */
export const continueRanked = singleFlight(() => 'continue', async () => {
  const id = app.ongoing;
  if (!id) return;
  const m = await loadMatch(id);
  if (!m) return;
  const key = await newKeyPair();
  await switchKey(m.id, key.pub);
  app.ongoing = null;
  // Neue Prüfsumme: Die Nonce des alten Geräts kennt dieses nicht. Stehen die Karten schon fest, bleibt sie wirkungslos.
  app.ranked = { ...m, key, recs: [], sent: 0, resuming: true, setup: makeSetup(m.format) };
  app.onlineFormat = m.format as GameFormat;
  app.onlineTc = m.tc as TimeControlId;
  app.c960 = false;
  await openRoom(m.room, m.color === 'w');
});

/** Nachricht `rtake`: beweist mit dem neuen Schlüssel den Sitz (`game`: Partie-ID, sobald dieses Gerät sie hat). */
export async function makeRTake() {
  const r = app.ranked;
  if (!r?.key) return null;
  const nonce = makeNonce(), at = Date.now();
  return { match: r.id, seat: r.color, nonce, at, sig: await signText(r.key.priv, rtakeText(r.id, nonce, at)), game: app.game?.id ?? null };
}

/** Sitz und Schlüssel des Absenders, wenn die Signatur zum aktuell gültigen Schlüssel dieser Seite beim Server passt. */
export async function checkRTake(d: any): Promise<{ seat: Color; key: string } | null> {
  const r = app.ranked;
  if (!r || !d || d.match !== r.id || (d.seat !== 'w' && d.seat !== 'b') || !isToken(d.nonce, 32) || typeof d.at !== 'number' || typeof d.sig !== 'string' || d.sig.length > 200) return null;
  const keys = await rankedLog()?.seatKeys(true);
  const key = keys && keyForPly(keys[d.seat as Color], Infinity);
  return key && (await verifyText(key, rtakeText(r.id, d.nonce, d.at), d.sig)) ? { seat: d.seat, key } : null;
}

export async function openLeaderboard() {
  app.screen = 'leaderboard';
  app.board = null;
  app.boardError = false;
  try { app.board = await leaderboard(); } catch { app.boardError = true; }
}

/** Effekte der gewerteten Partie. Einmal aus App.svelte aufrufen. */
export function initRankedEffects() {
  $effect(() => {
    if (app.ranked) writeSession('s27:ranked', JSON.stringify(app.ranked));
    else writeSession('s27:ranked', 'null');
  });

  // Warteschlange: alle 2 s nachsehen, ob ein Gegner gefunden wurde
  $effect(() => {
    if (app.queueSince === null || app.screen !== 'queue') return;
    const iv = setInterval(() => void queue.poll(), 2000);
    return () => clearInterval(iv);
  });

  $effect(() => {
    if (app.queueSince === null) return;
    const iv = setInterval(() => queue.tick(), 1000);
    return () => clearInterval(iv);
  });

  // Lebenszeichen und Abruf, auch nach Partieende, bis der Server entschieden hat; der Abstand steht in rankedLog.ts
  $effect(() => {
    if (!app.rankedLive) return;
    const iv = setInterval(() => rankedLog()?.beat(), 1000);
    return () => clearInterval(iv);
  });

  // Laufende Partie auf anderem Gerät anbieten: nach Anmeldung und bei jedem Wechsel des Bildschirms
  $effect(() => {
    void app.screen;
    if (account.userId) void refreshOngoing();
  });

  // Tab zu während der Suche: sofort aus der Warteschlange
  $effect(() => {
    addEventListener('pagehide', queue.exit);
    return () => removeEventListener('pagehide', queue.exit);
  });
}
