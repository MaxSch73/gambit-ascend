// Eigener Schritt beim Abwechselnd-Wählen online. Ohne Svelte (ADR 0002): App und Raum-Tests rufen dieselbe Funktion.
import type { Kind } from '../core/chess.ts';
import { applyDraftMove, draftSeat, type DraftMove, type DraftSlot } from './modes.ts';
import type { Room } from './room.ts';
import type { App, DraftSession } from './session.svelte.ts';

export interface OnlineDraftPort {
  view: Pick<App, 'draftSession' | 'isHost' | 'peerConnected' | 'peerGone'>;
  send: Pick<Room['send'], 'draftBan' | 'draftPick'>;
  /** Nach dem letzten Schritt: Partie beginnen (Room.finishDraft). */
  finish(ds: DraftSession): void;
  /** Gewertet: Schritt signieren und beim Server einreichen; die Signatur geht mit an den Gegner. Geht auch ohne
   *  Direktverbindung. */
  signed?: (step: number, move: DraftMove) => Promise<string>;
}

/** Sperren oder wählen und dem Gegner melden; wer am Zug ist, prüft `applyDraftMove`. */
export function onlineDraftStep(o: OnlineDraftPort, phase: 'ban' | 'pick', slot: DraftSlot, kind: Kind | null) {
  const v = o.view;
  const ds = v.draftSession;
  if (ds?.mode !== 'online' || (!o.signed && (!v.peerConnected || v.peerGone))) return;
  const by = draftSeat(ds, v.isHost);
  if (!by) return;
  const next = applyDraftMove(ds.state, by, { phase, slot, kind });
  if (!next) return;
  const updated = { ...ds, state: next };
  v.draftSession = updated;
  const payload = { matchId: ds.matchId, step: ds.state.step, slot, kind };
  const send = (p: typeof payload & { sig?: string }) => (phase === 'ban' ? o.send.draftBan(p) : o.send.draftPick(p));
  if (o.signed) return void o.signed(ds.state.step, { phase, slot, kind }).then((sig) => send({ ...payload, sig }));
  send(payload);
  o.finish(updated);
}
