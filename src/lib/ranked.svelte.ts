// Gewertete Partien: Warteschlange und signierte Züge an den Server (src/core/ranked.ts, Edge Function „ranked“).
import { account, joinQueue, leaderboard, leaveQueue, leaveQueueOnExit, loadMatch, matchActs, matchKeys, matchResult, pollQueue, registerKey, reportSetup, runningMatch, submitRanked, switchKey } from './account.svelte';
import { actionKey, keyForPly, newKeyPair, ratingChange, recordText, signText, verifyRecord, verifyText, type RankedRecord, type SeatKeys } from '../core/ranked';
import { newGame, other, play, type Action, type Color } from '../core/chess';
import { isToken, makeNonce, type MatchRecord, type MatchStart } from './protocol';
import type { GameFormat } from './modes';
import type { TimeControlId } from './clock';
import { writeSession } from './storage';
import { app } from './session.svelte';
import { openRoom, hostStart } from './online.svelte';
/** Karten müssen beim Server sein, bevor der erste eigene Zug ankommt (report_setup nimmt sie nur bis Halbzug 2). */
let setupSent: Promise<void> = Promise.resolve();

// ---------- Gewertete Partie: signierte Züge an den Server (src/core/ranked.ts, Edge Function „ranked“) ----------
// Jeder eigene Zug wird signiert und mit Signatur an den Gegner geschickt; Züge des Gegners gelten nur mit gültiger
// Signatur. Beide reichen alles beim Server ein, der nachspielt und wertet. Ein Ergebnis melden muss niemand.
export const rankedOn = (g: typeof app.game) => !!app.ranked?.key && !app.ranked.done && !!g?.id && g.id === app.ranked.gameId;

let freshAt = 0;
/** Schlüssel beider Seiten laut Server. Cache, bis `fresh` verlangt wird (Gegner kann das Gerät gewechselt haben);
 *  wartet, bis der Gegner seinen ersten registriert hat. */
export async function seatKeys(fresh = false): Promise<Record<Color, SeatKeys> | null> {
  for (let i = 0; i < 10; i++) {
    const r = app.ranked;
    if (!r) return null;
    const cached = r.keys?.[other(r.color)].first && r.keys;
    if (cached && (!fresh || Date.now() - freshAt < 500)) return cached;
    const k = await matchKeys(r.id).catch(() => null);
    if (k?.[other(r.color)].first) {
      freshAt = Date.now();
      if (app.ranked?.id === r.id) app.ranked = { ...app.ranked, keys: k };
      return k;
    }
    await new Promise((res) => setTimeout(res, 1000));
  }
  return null;
}

export async function signRec(rec: Omit<RankedRecord, 'sig'>): Promise<RankedRecord> {
  const r = app.ranked!;
  return { ...rec, sig: await signText(r.key!.priv, recordText(r.id, rec)) };
}

export async function checkRec(rec: RankedRecord): Promise<boolean> {
  const id = app.ranked?.id;
  const keys = await seatKeys();
  if (!id || !keys) return false;
  if (await verifyRecord(keys, id, rec)) return true;
  // Der Gegner kann auf ein anderes Gerät gewechselt haben: einmal frisch laden
  const fresh = await seatKeys(true);
  return !!fresh && verifyRecord(fresh, id, rec);
}

export function addRecs(recs: RankedRecord[]) {
  if (!app.ranked || !recs.length) return;
  app.ranked = { ...app.ranked, recs: [...(app.ranked.recs ?? []), ...recs] };
  void flushRanked();
}

/** Signatur zu Aktion Nr. i (Index = Halbzug, die Aufgabe ist immer die letzte Aktion). */
export function sigFor(i: number, a: Action): string {
  return app.ranked?.recs?.find((r) => r.kind === 'act' && r.ply === i && r.action && actionKey(r.action) === actionKey(a))?.sig ?? '';
}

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

let flushing = false;
export async function flushRanked() {
  const r = app.ranked;
  if (!r?.key || r.done || flushing) return;
  const batch = (r.recs ?? []).slice(r.sent ?? 0, (r.sent ?? 0) + 60);
  flushing = true;
  try {
    await setupSent;
    const status = await submitRanked(r.id, batch);
    if (app.ranked?.id === r.id) app.ranked = { ...app.ranked, sent: (app.ranked.sent ?? 0) + batch.length, done: status !== 'active' };
  } catch {
    // nächster Versuch beim nächsten Zug oder Lebenszeichen
  } finally {
    flushing = false;
  }
  if (app.ranked?.id === r.id && !app.ranked.done && (app.ranked.recs?.length ?? 0) > (app.ranked.sent ?? 0)) void flushRanked();
}

export async function startQueue() {
  app.queueErr = null;
  try {
    app.queueSince = Date.now();
    const id = await joinQueue(app.rankTc, app.rankFormat);
    if (id) await enterRanked(id);
  } catch (e) {
    app.queueSince = null;
    app.queueErr = e instanceof Error ? e.message : String(e);
  }
}

export async function cancelQueue() {
  app.queueSince = null;
  await leaveQueue().catch(() => {});
}

export async function enterRanked(id: string) {
  const m = await loadMatch(id);
  if (!m) return;
  app.queueSince = null;
  // Signaturschlüssel an die eigene Seite binden. Klappt das nicht, läuft die Partie, wird aber nicht gewertet.
  const key = await newKeyPair().then(async (k) => (await registerKey(m.id, k.pub), k)).catch(() => undefined);
  app.ranked = { ...m, key };
  app.onlineFormat = m.format as GameFormat;
  app.onlineTc = m.tc as TimeControlId;
  app.c960 = false; // gewertet nur mit normaler Aufstellung (Server spielt mit newGame ohne 960 nach)
  // Weiß eröffnet den Raum und startet die Partie automatisch
  await openRoom(m.room, m.color === 'w');
}

// ---------- Gerätewechsel (#34) ----------
// Neues Gerät: neuen Schlüssel registrieren (gilt ab dem nächsten Halbzug), im Raum per `rtake` beweisen, dass man ihn
// besitzt, und den Spielstand per `rrec` von Gegner oder altem Gerät holen. Das alte Gerät erkennt am Server-Schlüssel,
// dass es abgelöst ist. Nachrichten und Handler: online.svelte.ts.
const rtakeText = (match: string, nonce: string, at: number) => `take|${match}|${nonce}|${at}`;

/** Laufende gewertete Partie dieses Kontos suchen; null, wenn dieses Gerät sie gerade selbst spielt. */
export async function refreshOngoing() {
  const id = await runningMatch().catch(() => null);
  const r = app.ranked;
  app.ongoing = id && !(r?.id === id && r.key && !r.done) ? id : null;
}

/** Laufende Partie auf diesem Gerät fortsetzen. */
export async function continueRanked() {
  const id = app.ongoing;
  if (!id) return;
  const m = await loadMatch(id);
  if (!m) return;
  const key = await newKeyPair();
  await switchKey(m.id, key.pub);
  app.ongoing = null;
  app.ranked = { ...m, key, recs: [], sent: 0, resuming: true };
  app.onlineFormat = m.format as GameFormat;
  app.onlineTc = m.tc as TimeControlId;
  app.c960 = false;
  await openRoom(m.room, m.color === 'w');
}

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
  const keys = await seatKeys(true);
  const key = keys && keyForPly(keys[d.seat as Color], Infinity);
  return key && (await verifyText(key, rtakeText(r.id, d.nonce, d.at), d.sig)) ? { seat: d.seat, key } : null;
}

/** Spielstand für ein neues Gerät: nur annehmen, wenn er zu den signierten Zügen beim Server passt; Züge, die der Server
 *  noch nicht hat, brauchen gültige Signaturen. So kann niemand dem neuen Gerät eine falsche Stellung unterschieben. */
export async function recordTrusted(rec: MatchRecord, sigs: unknown): Promise<boolean> {
  const r = app.ranked;
  if (!r) return false;
  const [server, keys] = [await matchActs(r.id).catch(() => null), await seatKeys(true)];
  if (!server || !keys || rec.actions.length < server.length) return false;
  const st: MatchStart = rec.start;
  let s = newGame(st.w.loadout, st.b.loadout, st.p960);
  for (const [i, a] of rec.actions.entries()) {
    const by: Color = a.t === 'resign' ? a.c : s.turn;
    const known = server[i];
    const ok = known
      ? known.ply === s.ply && actionKey(known.action) === actionKey(a)
      : await verifyRecord(keys, r.id, { ply: s.ply, kind: 'act', by, action: a, sig: String(Array.isArray(sigs) ? sigs[i] ?? '' : '') });
    const n = ok ? play(s, a) : null;
    if (!n) return false;
    s = n;
  }
  return true;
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
    const iv = setInterval(async () => {
      try {
        const id = await pollQueue();
        if (id && app.queueSince !== null) await enterRanked(id);
      } catch {
        // nächster Versuch in 2 s
      }
    }, 2000);
    return () => clearInterval(iv);
  });

  $effect(() => {
    if (app.queueSince === null) return;
    const iv = setInterval(() => (app.queueNow = Date.now()), 1000);
    return () => clearInterval(iv);
  });

  // Erste Partie im Raum ist die gewertete: Karten melden, sobald sie aufgedeckt sind
  $effect(() => {
    const g = app.game;
    const r = app.ranked;
    if (!r || r.gameId || !g?.id || !g.me) return;
    app.ranked = { ...r, gameId: g.id };
    if (r.key) setupSent = reportSetup(r.id, g.s.loadout).catch(() => {});
  });

  // Lebenszeichen alle 20 s, auch nach Partieende, bis der Server entschieden hat (Zeit, Abwesenheit)
  $effect(() => {
    if (!app.rankedLive) return;
    const iv = setInterval(() => void flushRanked(), 20_000);
    return () => clearInterval(iv);
  });

  // Laufende Partie auf anderem Gerät anbieten: nach Anmeldung und bei jedem Wechsel des Bildschirms
  $effect(() => {
    void app.screen;
    if (account.userId) void refreshOngoing();
  });

  // Tab zu während der Suche: sofort aus der Warteschlange
  $effect(() => {
    const exit = () => { if (app.queueSince !== null) leaveQueueOnExit(); };
    addEventListener('pagehide', exit);
    return () => removeEventListener('pagehide', exit);
  });

  // Gewertete Partie: Gastgeber (Weiß) startet automatisch, sobald der Gegner da ist
  $effect(() => {
    if (!app.ranked || app.ranked.gameId || app.screen !== 'lobby' || !app.isHost || !app.peerConnected || app.starting || app.game) return;
    if (app.onlineFormat !== 'draft' && !app.peerCommit) return;
    hostStart('w');
  });

}
