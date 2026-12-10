// Gewertete Partien: Warteschlange und signierte Züge an den Server (src/core/ranked.ts, Edge Function „ranked“).
import { joinQueue, leaderboard, leaveQueue, leaveQueueOnExit, loadMatch, matchKeys, pollQueue, registerKey, reportSetup, submitRanked } from './account.svelte';
import { actionKey, newKeyPair, recordText, signText, verifyText, type RankedRecord } from '../core/ranked';
import { other, type Action } from '../core/chess';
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

export async function oppKey(): Promise<string | null> {
  for (let i = 0; i < 10; i++) {
    const r = app.ranked;
    if (!r) return null;
    if (r.oppKey) return r.oppKey;
    const k = (await matchKeys(r.id).catch(() => null))?.[other(r.color)];
    if (k) {
      if (app.ranked?.id === r.id) app.ranked = { ...app.ranked, oppKey: k };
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
  const id = app.ranked?.id, k = await oppKey();
  return !!id && !!k && verifyText(k, recordText(id, rec), rec.sig);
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
