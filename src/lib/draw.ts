// Remis-Angebot (`drawOffer`): anbieten, beantworten, empfangen, speichern. Ohne Svelte, Port auf `app` (ADR 0002); App und
// Raum-Tests rufen dieselben Funktionen. Ein Zug, ein Partieende oder eine neue Partie verwerfen das Angebot (match.ts).
import type { GameResult } from '../core/chess.ts';
import { mayOfferDraw, type MatchView } from './matchRules.ts';
import type { MatchRecord } from './protocol.ts';
import type { RankedLog } from './rankedLog.ts';
import type { Room } from './room.ts';
import type { App } from './session.svelte.ts';

type Game = NonNullable<App['game']>;

/** Was für ein empfangenes Angebot oder eine Antwort nötig ist. */
export interface DrawPeerPort {
  view: Pick<App, 'game' | 'drawOffer'>;
  /** Zugprotokoll der Partie: signiert und prüft die Zustimmung (ungewertet ohne Signatur). */
  log(g: Game): RankedLog;
  finish(result: GameResult): void;
}

export interface DrawPort extends DrawPeerPort {
  matchView(g: Game): MatchView;
  send: Pick<Room['send'], 'drawOffer' | 'drawReply'>;
}

const AGREED: GameResult = { winner: null, reason: 'agreement' };

export function createDraw(o: DrawPort) {
  const v = o.view;
  return {
    offer() {
      const g = v.game;
      if (!g || !mayOfferDraw(o.matchView(g))) return;
      if (g.id) {
        v.drawOffer = 'outgoing';
        // Gewertet: Zustimmung signieren, damit der Server das Remis werten kann
        void o.log(g).ownDraw(g.s).then((sig) => o.send.drawOffer(sig ? { match: g.id, sig } : { match: g.id }));
      } else {
        // Lokal: Banner für den Gegner zur Bestätigung
        v.drawOffer = 'incoming';
      }
    },
    reply(accept: boolean) {
      const g = v.game;
      if (!g || g.s.result || v.drawOffer !== 'incoming') return;
      v.drawOffer = 'none';
      if (g.id) {
        void (accept ? o.log(g).ownDraw(g.s) : Promise.resolve('')).then((sig) => {
          o.send.drawReply(sig ? { match: g.id, accept, sig } : { match: g.id, accept });
        });
      }
      if (accept) o.finish(AGREED);
    },
  };
}

/** Laufende Online-Partie, auf die sich die Nachricht bezieht, sonst null. */
function addressed(o: DrawPeerPort, d: any): Game | null {
  const g = o.view.game;
  return g?.id && !g.s.result && d && d.match === g.id ? g : null;
}

/** Remis-Zustimmung des Gegners für den aktuellen Halbzug (gewertet: nur mit gültiger Signatur). */
async function agreed(o: DrawPeerPort, g: Game, sig: unknown): Promise<boolean> {
  return (await o.log(g).foreignDraw(g.s, sig)) && o.view.game === g;
}

/** Nachricht `draw-offer` des verbundenen Gegners (fremde Eingabe). */
export async function peerDrawOffer(o: DrawPeerPort, d: any) {
  const g = addressed(o, d);
  if (!g || !(await agreed(o, g, d.sig))) return;
  if (o.view.drawOffer === 'none') o.view.drawOffer = 'incoming';
}

/** Nachricht `draw-reply` des verbundenen Gegners (fremde Eingabe). */
export async function peerDrawReply(o: DrawPeerPort, d: any) {
  const g = addressed(o, d);
  if (!g || o.view.drawOffer !== 'outgoing') return;
  if (d.accept === true && !(await agreed(o, g, d.sig))) return;
  o.view.drawOffer = 'none';
  if (d.accept === true) o.finish(AGREED);
}

/** Anteil des offenen Angebots am gespeicherten Partiestand (`ply`: Halbzug, für den es gilt). */
export const savedDraw = (v: Pick<App, 'drawOffer'>, ply: number): Pick<MatchRecord, 'offer'> =>
  v.drawOffer === 'outgoing' ? { offer: ply } : {};

/** Eigenes Angebot aus dem gespeicherten Stand: Die Zusage kann noch kommen, ohne offenes Angebot würde sie abgelehnt. */
export function restoreDraw(v: Pick<App, 'drawOffer'>, rec: Pick<MatchRecord, 'offer'>) {
  if (rec.offer !== undefined) v.drawOffer = 'outgoing';
}
