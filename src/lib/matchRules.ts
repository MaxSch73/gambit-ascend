// Regeln einer laufenden Partie, die Anzeige (Play.svelte) und Durchsetzung (match.ts, play.svelte.ts, online.svelte.ts) gleich beantworten müssen.
// Rein und ohne Svelte; den Ausschnitt `MatchView` baut `view()` der Partie-Sitzung (match.ts) aus `app`.

import { ABANDON_TIMEOUT_MS } from './clock.ts';

export interface MatchView {
  /** Partie entschieden */
  over: boolean;
  /** Online über einen Raum (gewertet oder nicht) */
  online: boolean;
  bot: boolean;
  /** Gewertete Partie mit gültigem Schlüssel */
  ranked: boolean;
  /** Eigener Sitz ist am Zug */
  myTurn: boolean;
  /** Gegner hat die Verbindung verloren */
  peerGone: boolean;
  /** Seit wann (ms) der Gegner fehlt, sonst null */
  disconnectedAt: number | null;
  /** Rückkehr aus eigener langer Abwesenheit (`App['game'].returnedAt`). */
  returnedAt?: number;
  /** Raum darf gerade senden */
  canSend: boolean;
  /** Diesem Gerät fehlt die eigene Verbindung */
  offline: boolean;
  /** Partie wurde schon auf ein anderes Gerät übergeben */
  handedOver: boolean;
  /** Ein Remis-Angebot ist offen (eigenes oder fremdes) */
  drawPending: boolean;
  /** Gewertet: Bei diesem Halbzug wurde Remis schon abgelehnt, erst nach dem nächsten Zug ist es wieder möglich */
  drawClosed?: boolean;
}

/** Läuft die Frist gegen uns selbst? Wer lange weg war und danach niemanden mehr antrifft, verliert durch Abbruch. Nur
 *  eine Trennung kurz nach der Rückkehr zählt: Hielt die Verbindung, geht der Gegner erst später selbst. */
export function forfeitAgainstMe(m: MatchView): boolean {
  return m.returnedAt !== undefined && m.disconnectedAt !== null && m.disconnectedAt <= m.returnedAt + ABANDON_TIMEOUT_MS;
}

/**
 * Läuft die Frist, nach der die Partie durch den Abgang des Gegners gewonnen ist (gegen uns selbst: `forfeitAgainstMe`)?
 * Gewertet: nie; über Abwesenheit entscheidet allein der Server. Ohne eigene Verbindung: nie; dann lässt sich nicht
 * feststellen, wer weg ist.
 */
export function forfeitPending(m: MatchView): boolean {
  return m.online && !m.over && m.peerGone && m.disconnectedAt !== null && !m.ranked && !m.offline;
}

/** Übergabe-Link nur ohne Konto (nicht gewertet), einmal, und solange die Partie läuft. */
export function mayHandover(m: MatchView): boolean {
  return m.online && !m.over && !m.ranked && !m.handedOver;
}

/** Remis anbieten: nicht gegen den Bot, nicht bei offenem Angebot; online nur mit Verbindung zum Gegner. */
export function mayOfferDraw(m: MatchView): boolean {
  return !m.over && !m.bot && !m.drawPending && !m.drawClosed && (!m.online || (m.canSend && !m.peerGone));
}

/** Farbe des Gastgebers beim Start einer Online-Partie; „Zufall“ würfelt der Gastgeber (rnd in [0, 1)), der Gast bekommt die andere. */
export function resolveHostColor(pref: 'w' | 'b' | 'random', rnd: number): 'w' | 'b' {
  return pref === 'random' ? (rnd < 0.5 ? 'w' : 'b') : pref;
}
