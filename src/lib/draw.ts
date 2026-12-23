// Remis-Angebot (`drawOffer`): anbieten, beantworten, empfangen, speichern. Ohne Svelte, Port auf `app` (ADR 0002); App und
// Raum-Tests rufen dieselben Funktionen. Ein Zug, ein Partieende oder eine neue Partie verwerfen das Angebot (match.ts).
//
// Online entscheidet allein, wer angeboten hat: Die Zusage (`accepted`, die eigene Seite zieht solange nicht) wird erst zum
// Remis, wenn er sie vor seinem nächsten Zug erhält und sein Ergebnis (`end`) zurückschickt, sonst zählt der Zug. Nach dem
// Wiederverbinden schickt er sein offenes Angebot erneut, eine gemerkte Zusage wird darauf wiederholt. Bieten beide an,
// sagt der Gast zu. Jede Nachricht gilt nur für ihren Halbzug.
import type { GameResult } from '../core/chess.ts';
import { mayOfferDraw, type MatchView } from './matchRules.ts';
import type { MatchRecord } from './protocol.ts';
import type { RankedLog } from './rankedLog.ts';
import type { Room } from './room.ts';
import type { App } from './session.svelte.ts';

type Game = NonNullable<App['game']>;

/** Was zum Signieren und Senden nötig ist. */
export interface DrawSendPort {
  view: Pick<App, 'game' | 'drawOffer'>;
  /** Zugprotokoll der Partie: signiert und prüft die Zustimmung (ungewertet ohne Signatur). */
  log(g: Game): RankedLog;
  send: Pick<Room['send'], 'drawOffer' | 'drawReply'>;
}

/** Was für ein empfangenes Angebot oder eine Antwort nötig ist. */
export interface DrawPeerPort extends DrawSendPort {
  view: Pick<App, 'game' | 'drawOffer' | 'isHost'>;
  finish(result: GameResult): void;
  /** Eigenes Ergebnis an den Gegner (Nachricht `end`): bestätigt seine Zusage. */
  confirm(): void;
}

export interface DrawPort extends DrawSendPort {
  matchView(g: Game): MatchView;
  finish(result: GameResult): void;
}

const AGREED: GameResult = { winner: null, reason: 'agreement' };

/** Zustimmung zum Halbzug der Partie `g` signieren und senden (gewertet: damit der Server das Remis werten kann). */
function sign(o: DrawSendPort, g: Game, send: (payload: object) => void) {
  const at = { match: g.id, ply: g.s.ply };
  void o.log(g).ownDraw(g.s).then((sig) => send(sig ? { ...at, sig } : at));
}

const sendOffer = (o: DrawSendPort, g: Game) => sign(o, g, o.send.drawOffer);
const sendAccept = (o: DrawSendPort, g: Game) => sign(o, g, (p) => o.send.drawReply({ ...p, accept: true }));

/** Ablehnen, gewertet mit Signatur: nur damit gilt das Angebot beim Server als erledigt. */
function refuse(o: DrawSendPort, g: Game) {
  const at = { match: g.id, ply: g.s.ply, accept: false };
  void o.log(g).refuseDraw(g.s).then((sig) => o.send.drawReply(sig ? { ...at, sig } : at));
}

/** Nach dem Wiederverbinden: offenes eigenes Angebot oder unbeantwortete Zusage erneut senden. */
export function resendDraw(o: DrawSendPort) {
  const g = o.view.game;
  if (!g?.id || g.s.result) return;
  if (o.view.drawOffer === 'outgoing') sendOffer(o, g);
  if (o.view.drawOffer === 'accepted') sendAccept(o, g);
}

/** Dem Angebot zustimmen: Das Ergebnis legt der Anbietende fest. */
function accept(o: DrawSendPort, g: Game) {
  o.view.drawOffer = 'accepted';
  sendAccept(o, g);
}

export function createDraw(o: DrawPort) {
  const v = o.view;
  return {
    offer() {
      const g = v.game;
      if (!g || !mayOfferDraw(o.matchView(g))) return;
      if (g.id) {
        v.drawOffer = 'outgoing';
        sendOffer(o, g);
      } else {
        // Lokal: Banner für den Gegner zur Bestätigung
        v.drawOffer = 'incoming';
      }
    },
    reply(yes: boolean) {
      const g = v.game;
      if (!g || g.s.result || v.drawOffer !== 'incoming') return;
      if (g.id && yes) return accept(o, g);
      v.drawOffer = 'none';
      if (g.id) refuse(o, g);
      else if (yes) o.finish(AGREED);
    },
  };
}

/** Laufende Online-Partie, auf deren aktuellen Halbzug sich die Nachricht bezieht, sonst null. */
function addressed(o: DrawPeerPort, d: any): Game | null {
  const g = o.view.game;
  return g?.id && !g.s.result && d && d.match === g.id && d.ply === g.s.ply ? g : null;
}

/** Remis-Zustimmung des Gegners für den aktuellen Halbzug (gewertet: nur mit gültiger Signatur). */
async function agreed(o: DrawPeerPort, g: Game, sig: unknown): Promise<boolean> {
  return (await o.log(g).foreignDraw(g.s, sig)) && o.view.game === g;
}

/** Nachricht `draw-offer` des verbundenen Gegners (fremde Eingabe). */
export async function peerDrawOffer(o: DrawPeerPort, d: any) {
  const g = addressed(o, d);
  if (!g) return;
  if (o.log(g).drawClosed(g.s.ply)) return refuse(o, g); // schon abgelehnt, die Antwort ging verloren
  if (!(await agreed(o, g, d.sig))) return;
  const mine = o.view.drawOffer;
  if (mine === 'none') o.view.drawOffer = 'incoming';
  else if (mine === 'accepted' || (mine === 'outgoing' && !o.view.isHost)) accept(o, g);
}

/** Nachricht `draw-reply` des verbundenen Gegners (fremde Eingabe). */
export async function peerDrawReply(o: DrawPeerPort, d: any) {
  const g = addressed(o, d);
  if (!g || o.view.drawOffer !== 'outgoing') return;
  if (d.accept === true && !(await agreed(o, g, d.sig))) return;
  // Gewertet: ohne gültige Signatur könnte er das Angebot später doch noch einlösen, darum bleibt es offen
  if (d.accept !== true && !((await o.log(g).foreignRefusal(g.s, d.sig)) && addressed(o, d))) return;
  o.view.drawOffer = 'none';
  if (d.accept !== true) return;
  o.finish(AGREED);
  o.confirm();
}

/** Anteil des offenen Angebots oder der Zusage am gespeicherten Partiestand (`ply`: Halbzug, für den sie gelten). */
export const savedDraw = (v: Pick<App, 'drawOffer'>, ply: number): Pick<MatchRecord, 'offer' | 'accepted'> =>
  v.drawOffer === 'outgoing' ? { offer: ply } : v.drawOffer === 'accepted' ? { accepted: ply } : {};

/** Aus dem gespeicherten Stand: ohne offenes Angebot ginge die Zusage ins Leere, ohne Zusage ihre Bestätigung. */
export function restoreDraw(v: Pick<App, 'drawOffer'>, rec: Pick<MatchRecord, 'offer' | 'accepted'>) {
  if (rec.offer !== undefined) v.drawOffer = 'outgoing';
  else if (rec.accepted !== undefined) v.drawOffer = 'accepted';
}
