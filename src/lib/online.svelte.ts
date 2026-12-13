// Online-Ablauf aus Sicht der App: Raum öffnen und verlassen, Übergabe-Link, Effekte. Die Verbindung selbst und alle
// Netz-Nachrichten stehen im Raum (room.ts); diese Datei verdrahtet ihn mit `app`, play.svelte.ts und ranked.svelte.ts.
import type { Color } from '../core/chess';
import { decodeHandover, encodeHandover, HANDOVER_HASH_PREFIX } from './handover';
import { compatTag, parseMatchRecord } from './protocol';
import { readJson, readSession, readText, recKey, writeJson, writeSession } from './storage';
import { app, type DraftSession } from './session.svelte';
import { applyStart, cancelBot, finishGame, matchView, resetMatchExtras, showReaction } from './play.svelte';
import { mayHandover } from './matchRules';
import { log, rankedLog, rankedOn, makeRTake, checkRTake } from './ranked.svelte';
import { clearPeer, createRoom, currentRecord, type Room, type TakeoverClaim } from './room';

const COMPAT = compatTag(__RULES_HASH__);
const TAKEOVER_MS = 30_000;
let room: Room | null = null;
let lastLoKey = '';
// Auf diesem Gerät per Übergabe-Link geöffnet: beweist den Sitz per `takeover`, bis der Gegner uns übernommen hat.
let takeover: TakeoverClaim | null = null;

/** Darf in die laufende Partie gesendet werden: Gegner verbunden und kennt unseren Sitz. */
export const canSend = () => !!room?.canSend();

/** Alles, was Partie, Draft und Zuschauer an den Gegner senden (Bedingungen im Raum). */
export const send: Room['send'] = {
  act: (gameId, payload) => room?.send.act(gameId, payload),
  flag: (match, c) => room?.send.flag(match, c),
  emote: (match, id) => room?.send.emote(match, id),
  drawOffer: (payload) => room?.send.drawOffer(payload),
  drawReply: (payload) => room?.send.drawReply(payload),
  draftBan: (payload) => room?.send.draftBan(payload),
  draftPick: (payload) => room?.send.draftPick(payload),
  watchers: (n) => room?.send.watchers(n),
};

/** Verbindung trennen, ohne den Raum zu verlassen (Wiederholung oder Übergabe-Link öffnen). */
export function closeNet() {
  room?.close();
}

/** Abwechselnd wählen (online) fertig: Partie im Raum beginnen. */
export function finishOnlineDraft(ds: DraftSession) {
  room?.finishDraft(ds);
}

export function hostStart(hostColor: Color) {
  room?.hostStart(hostColor);
}

/** Raum per Link oder Code betreten. Ohne Tab-Merker zählt als Gastgeber, wer hier nur die Gastgeber-Partie gespeichert hat
 *  (Tab geschlossen und Link neu geöffnet). */
export function joinRoom(code: string) {
  const hostTab = readSession('s27:host:' + code) === '1';
  const hostRec = readText(recKey(code, true), '') !== '' && readText(recKey(code, false), '') === '';
  void openRoom(code, hostTab || hostRec);
}

export async function openRoom(code: string, host: boolean, o: { rtakeUntil?: number } = {}) {
  room?.close();
  lastLoKey = JSON.stringify(app.loadout);
  const r = createRoom({
    code, host, compat: COMPAT, view: app, rtakeUntil: o.rtakeUntil,
    game: { applyStart, finishGame, resetMatchExtras, showReaction },
    ranked: { log, rankedLog, rankedOn, makeRTake, checkRTake },
    setHash: (c) => { if (location.hash !== '#room=' + c) history.pushState(null, '', '#room=' + c); },
    reopen: (x) => void openRoom(app.room, app.isHost, x),
    takeover, takeoverDone: () => (takeover = null),
  });
  room = r;
  await r.ready;
}

/** Übergabe-Link der laufenden Online-Partie; nur ohne Konto (nicht gewertet) und solange die Partie läuft. */
export function createHandoverLink(): string | null {
  const g = app.game;
  const rec = currentRecord(app);
  if (!rec || !g || !mayHandover(matchView(g))) return null;
  return location.origin + location.pathname + location.search + HANDOVER_HASH_PREFIX + encodeHandover(rec, app.room, app.isHost, Date.now());
}

/** Übergabe-Link öffnen: Stand komplett über play() prüfen, lokal speichern, dann mit dem Sitznachweis dem Raum beitreten. */
export function acceptHandover(hash: string): boolean {
  const res = decodeHandover(hash, Date.now());
  if (!res.ok) {
    app.handoverError = ({ invalid: 'handoverInvalid', version: 'handoverVersion', stale: 'handoverStale', ended: 'handoverEnded' } as const)[res.error];
    history.replaceState(null, '', location.pathname + location.search);
    return false;
  }
  app.handoverError = null;
  const { room: code, host, rec } = res;
  // Ein längerer eigener Stand auf diesem Gerät geht vor (Link geöffnet, obwohl hier schon weitergespielt wurde)
  const own = readJson(recKey(code, host), null, parseMatchRecord);
  if (!(own && own.id === rec.id && own.actions.length >= rec.actions.length)) {
    const { state: _state, ...plain } = rec;
    writeJson(recKey(code, host), plain);
  }
  if (host) writeSession('s27:host:' + code, '1');
  takeover = { key: rec.key, id: rec.id, seat: host ? 'h' : 'g', until: Date.now() + TAKEOVER_MS };
  history.replaceState(null, '', location.pathname + location.search + '#room=' + code);
  joinRoom(code);
  return true;
}

export function leave() {
  room?.close();
  room = null;
  takeover = null;
  app.handedOver = false;
  cancelBot();
  clearTimeout(app.botDraftTimer);
  app.netKind = null;
  app.game = null;
  app.draftSession = null;
  clearPeer(app);
  resetMatchExtras('none');
  app.peerGone = false;
  app.starting = false;
  app.netErrorKey = null;
  app.room = '';
  app.watchers = 0;
  app.ranked = null;
  history.replaceState(null, '', location.pathname + location.search);
  app.screen = 'home';
}

export async function copy() {
  clearTimeout(app.copyTimer);
  try {
    await navigator.clipboard.writeText(app.link);
    app.copyState = 'copied';
  } catch {
    app.linkEl?.focus();
    app.linkEl?.select();
    app.copyState = 'selected';
  }
  app.copyTimer = setTimeout(() => (app.copyState = null), 1800);
}

export function share() {
  navigator.share?.({ title: app.tr.title, text: app.tr.shareText, url: app.link }).catch(() => {});
}

/** Effekte des Online-Ablaufs: Partie speichern, Lobby-Abgleich. Einmal aus App.svelte aufrufen. */
export function initOnlineEffects() {
  // Online-Partie nach jeder Aktion speichern, damit Neuladen oder Tab-Schließen sie nicht beendet.
  $effect(() => {
    const rec = currentRecord(app);
    // Abgelöst: der Stand gehört jetzt dem anderen Gerät
    if (!rec || app.handedOver) return;
    writeJson(recKey(app.room, app.isHost), rec);
  });

  // Gegner bekommt Commitment-Updates in der Lobby (nie das Klartext-Loadout!)
  $effect(() => {
    const loKey = JSON.stringify(app.loadout);
    const nm = app.name;
    if (app.screen === 'lobby' && room && !room.closed) {
      if (loKey !== lastLoKey) {
        lastLoKey = loKey;
        room.renewNonce();
      }
      void nm;
      void room.hello();
    }
  });


  // Gastgeber synchronisiert Format & Bedenkzeit in der Lobby
  $effect(() => {
    void app.onlineFormat;
    void app.onlineTc;
    void app.c960;
    room?.lobbyCfg();
  });
}
